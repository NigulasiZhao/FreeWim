import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { MonthPicker } from '@/components/ui/month-picker'
import { getOaWorkoverTime, exportOaWorkoverTime, type MealSubsidyItem } from '@/api/report'
import { getOvertimePunchCardStats, type OvertimePunchCardItem } from '@/api/attendance'
import { cn } from '@/lib/utils'
import * as echarts from 'echarts'

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

interface CalendarDay {
  date: Date
  isCurrentMonth: boolean
  isToday: boolean
  realtime: number | null
  amount: number | null
}

// 格式化日期为 YYYY-MM-DD
const toDateStr = (d: Date) => {
  const m = d.getMonth() + 1, day = d.getDate()
  return `${d.getFullYear()}-${m > 9 ? m : '0' + m}-${day > 9 ? day : '0' + day}`
}

// 构建日历网格
const buildCalendarDays = (periodStart: Date, periodEnd: Date): CalendarDay[] => {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const calStart = new Date(periodStart); calStart.setDate(calStart.getDate() - calStart.getDay())
  const calEnd = new Date(periodEnd); calEnd.setDate(calEnd.getDate() + (6 - calEnd.getDay()))
  const displayMonth = periodEnd.getMonth()

  const days: CalendarDay[] = []
  for (let d = new Date(calStart); d <= calEnd; d.setDate(d.getDate() + 1)) {
    const current = new Date(d)
    days.push({
      date: current,
      isCurrentMonth: current.getMonth() === displayMonth || (displayMonth === 0 && current.getMonth() === 11),
      isToday: current.getTime() === today.getTime(),
      realtime: null,
      amount: null
    })
  }
  return days
}

function formatPeriodLabel(periodStart: Date, periodEnd: Date) {
  const startMonth = periodStart.getMonth() + 1
  const endMonth = periodEnd.getMonth() + 1
  return `${startMonth}月26日-${endMonth}月25日`
}

// 两个视图共享的月份状态
interface MealSubsidyViewProps {
  currentDate: Date
  onMonthChange: (date: Date) => void
}

// ─── 餐补查询视图：日历 + 近一年图表 + 导出 ───
function QueryView({ currentDate, onMonthChange }: MealSubsidyViewProps) {
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [days, setDays] = useState<CalendarDay[]>([])
  const [periodLabel, setPeriodLabel] = useState('')
  const [totalOvertimeFee, setTotalOvertimeFee] = useState(0)
  const [totalMealSubsidy, setTotalMealSubsidy] = useState(0)
  const fetchedRef = useRef<string>('')
  const yearlyChartRef = useRef<HTMLDivElement>(null)
  const yearlyChartInst = useRef<echarts.ECharts>()

  const year = currentDate.getFullYear()
  const month = currentDate.getMonth()

  // 周期: 26日至次月25日
  const periodStart = useMemo(() => new Date(year, month - 1, 26), [year, month])
  const periodEnd = useMemo(() => new Date(year, month, 25), [year, month])
  const displayMonth = periodEnd.getMonth() + 1
  const today = useMemo(() => { const t = new Date(); t.setHours(0, 0, 0, 0); return t }, [])

  // 处理API数据
  const processItems = useCallback((items: MealSubsidyItem[]) => {
    let totalFee = 0, totalSubsidy = 0
    items.forEach(item => {
      if (item.realtime >= 1) {
        totalFee += item.realtime * 15
        totalSubsidy += item.amount
      }
    })
    setTotalOvertimeFee(totalFee)
    setTotalMealSubsidy(totalSubsidy)
    setDays(prev => prev.map(day => {
      const item = items.find(i => i.attendancedate?.split('T')[0] === toDateStr(day.date))
      return item && item.realtime >= 1 ? { ...day, realtime: item.realtime, amount: item.amount } : day
    }))
  }, [])

  // 加载数据
  useEffect(() => {
    const monthKey = `${year}-${month}`
    if (fetchedRef.current === monthKey) return
    fetchedRef.current = monthKey

    const startStr = toDateStr(periodStart) + ' 00:00:00'
    const endStr = toDateStr(periodEnd) + ' 23:59:59'

    setPeriodLabel(`${displayMonth}月餐补 (${periodStart.getMonth() + 1}/26 - ${periodEnd.getMonth() + 1}/25)`)
    setDays(buildCalendarDays(periodStart, periodEnd))
    setLoading(true)

    getOaWorkoverTime({ startTime: startStr, endTime: endStr })
      .then(res => processItems((res as unknown as MealSubsidyItem[]) || []))
      .catch((e: any) => processItems(e?.response ?? []))
      .finally(() => setLoading(false))
  }, [year, month, periodStart, periodEnd, displayMonth, processItems])

  // 近一年数据
  const [yearlyData, setYearlyData] = useState<{ month: string; displayMonth: string; overtimeFee: number; subsidy: number }[]>([])

  useEffect(() => {
    // 计算近一年的日期范围: 去年次月26日至本月25日
    const now = new Date()
    const currentYear = now.getFullYear()
    const currentMonth = now.getMonth() // 0-indexed

    // 周期结束: 本月25日
    const periodEnd = new Date(currentYear, currentMonth, 25)
    // 周期开始: 去年次月26日 (当前月-1，日期26)
    const periodStart = new Date(currentYear, currentMonth - 1, 26)
    periodStart.setFullYear(periodStart.getFullYear() - 1)

    const startStr = `${periodStart.getFullYear()}-${String(periodStart.getMonth() + 1).padStart(2, '0')}-${String(periodStart.getDate()).padStart(2, '0')} 00:00:00`
    const endStr = `${periodEnd.getFullYear()}-${String(periodEnd.getMonth() + 1).padStart(2, '0')}-${String(periodEnd.getDate()).padStart(2, '0')} 23:59:59`

    getOaWorkoverTime({ startTime: startStr, endTime: endStr })
      .then((res: unknown) => {
        const items = (res as MealSubsidyItem[]) || []
        // 按月汇总加班费和餐补 (26日至次月25日为一个月)
        const monthlyMap = new Map<string, { overtimeFee: number; subsidy: number }>()
        items.forEach(item => {
          const dateStr = item.attendancedate?.split('T')[0]
          if (dateStr) {
            const [year, month, day] = dateStr.split('-').map(Number)
            let periodYear = year
            let periodMonth = month
            // 26日及以后算下个月，处理跨年情况
            if (day >= 26) {
              periodMonth = month + 1
              if (periodMonth > 12) {
                periodMonth = 1
                periodYear = year + 1
              }
            }
            const key = `${periodYear}-${String(periodMonth).padStart(2, '0')}`
            // 只有 realtime >= 1 才计入加班费和餐补
            const overtimeFee = (item.realtime || 0) >= 1 ? (item.realtime || 0) * 15 : 0
            const subsidy = (item.realtime || 0) >= 1 ? (item.amount || 0) : 0
            const existing = monthlyMap.get(key) || { overtimeFee: 0, subsidy: 0 }
            monthlyMap.set(key, {
              overtimeFee: existing.overtimeFee + overtimeFee,
              subsidy: existing.subsidy + subsidy
            })
          }
        })
        // 转换为数组并排序，转换为显示格式
        const sorted = Array.from(monthlyMap.entries())
          .map(([month, values]) => {
            const [year, m] = month.split('-')
            const displayMonth = `${year}年${parseInt(m)}月`
            return { month, displayMonth, ...values }
          })
          .sort((a, b) => a.month.localeCompare(b.month))
        setYearlyData(sorted)
      })
      .catch(() => setYearlyData([]))
  }, [])

  // 初始化年度图表
  useEffect(() => {
    if (!yearlyChartRef.current) return

    if (!yearlyChartInst.current) {
      yearlyChartInst.current = echarts.init(yearlyChartRef.current)
    }

    if (yearlyData.length === 0) {
      yearlyChartInst.current.clear()
      return
    }

    const months = yearlyData.map(d => d.displayMonth)
    const overtimeFees = yearlyData.map(d => d.overtimeFee)
    const subsidies = yearlyData.map(d => d.subsidy)

    yearlyChartInst.current.setOption({
      tooltip: {
        trigger: 'axis',
        position: (pt: number[]) => [pt[0], '10%']
      },
      legend: {
        data: ['加班费', '餐补'],
        top: 40
      },
      title: {
        left: 'center',
        top: 5,
        text: '近一年加班费与餐补月统计'
      },
      toolbox: {
        feature: {
          saveAsImage: {}
        }
      },
      xAxis: {
        type: 'category',
        boundaryGap: true,
        data: months
      },
      yAxis: {
        type: 'value',
        boundaryGap: [0, '100%'],
        name: '金额(元)',
        min: 0,
        max: 1200
      },
      series: [
        {
          name: '加班费',
          type: 'bar',
          barWidth: '35%',
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgb(167, 139, 250)' },
              { offset: 1, color: 'rgb(139, 92, 246)' }
            ])
          },
          data: overtimeFees
        },
        {
          name: '餐补',
          type: 'bar',
          barWidth: '35%',
          itemStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgb(147, 197, 253)' },
              { offset: 1, color: 'rgb(96, 165, 250)' }
            ])
          },
          data: subsidies
        }
      ]
    })
  }, [yearlyData])

  // 图表resize
  useEffect(() => {
    const handleResize = () => yearlyChartInst.current?.resize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const handleExport = () => {
    if (exporting) return
    setExporting(true)
    const startStr = toDateStr(periodStart) + ' 00:00:00'
    const endStr = toDateStr(periodEnd) + ' 23:59:59'
    exportOaWorkoverTime(startStr, endStr).then(blob => {
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `餐补记录_${startStr}_${endStr}.xlsx`
      a.click()
      URL.revokeObjectURL(url)
    }).finally(() => setExporting(false))
  }

  const prevMonth = () => {
    fetchedRef.current = ''
    onMonthChange(new Date(year, month - 1, 1))
  }
  const nextMonth = () => {
    fetchedRef.current = ''
    onMonthChange(new Date(year, month + 1, 1))
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={prevMonth}><ChevronLeft className="w-4 h-4" /></Button>
            <Button variant="outline" size="icon" onClick={nextMonth}><ChevronRight className="w-4 h-4" /></Button>
          </div>
          <div className="flex flex-col">
            <h2 className="text-lg font-semibold">{displayMonth}月餐补日历</h2>
            <p className="text-sm text-muted-foreground">{periodLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">周期加班费</span>
            <span className="text-xl font-bold text-purple-600 dark:text-purple-400">+{totalOvertimeFee}元</span>
          </div>
          <div className="w-px h-6 bg-gray-200 dark:bg-gray-700" />
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground">周期餐补</span>
            <span className="text-xl font-bold text-blue-600 dark:text-blue-400">+{totalMealSubsidy}元</span>
          </div>
          <div className="w-px h-6 bg-gray-200 dark:bg-gray-700" />
          <Button variant="outline" onClick={handleExport} disabled={exporting}>{exporting ? '导出中...' : '导出'}</Button>
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        </div>
      </div>

      <motion.div
        key={displayMonth}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
          <div className="bg-white/40 dark:bg-gray-800/40">
            <div className="grid grid-cols-7 border-b">
              {WEEKDAYS.map((day, i) => (
                <div key={day} className={cn("py-3 text-center text-sm font-medium", i === 0 || i === 6 ? "text-red-500" : "text-gray-600 dark:text-gray-300")}>
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7">
              {days.map((day, idx) => {
                const isWeekend = day.date.getDay() === 0 || day.date.getDay() === 6
                const isInPeriod = day.date >= periodStart && day.date <= periodEnd

                return (
                  <motion.div
                    key={idx}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: idx * 0.005 }}
                    className={cn(
                      "min-h-[80px] p-2 border-b border-r relative",
                      day.date.getDay() === 6 && "border-r-0",
                      day.realtime !== null ? "bg-green-100 dark:bg-green-900/50" :
                        !isInPeriod ? "bg-gray-100 dark:bg-gray-900/70" :
                          day.date < today ? "bg-red-50 dark:bg-red-900/30" : "bg-white/80 dark:bg-gray-700/50",
                      day.isToday && "ring-2 ring-primary ring-inset"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className={cn(
                        "inline-flex items-center justify-center w-7 h-7 rounded-full text-sm",
                        day.isToday && "bg-primary text-primary-foreground font-bold",
                        !day.isToday && !isInPeriod && "text-gray-300 dark:text-gray-600",
                        !day.isToday && isInPeriod && isWeekend && "text-red-500",
                        !day.isToday && isInPeriod && !isWeekend && "text-gray-700 dark:text-gray-200"
                      )}>
                        {day.date.getDate()}
                      </span>
                      {!isInPeriod && (
                        <span className="text-[10px] text-gray-400">{day.date.getMonth() + 1}/{day.date.getDate()}</span>
                      )}
                    </div>

                    {day.realtime !== null && (
                      <div className="absolute right-1 bottom-1 flex flex-col items-end">
                        <span className="text-xs text-green-700 dark:text-green-300">{day.amount != null && day.amount !== 0 ? `餐补:+${day.amount}` : '无餐补'}</span>
                        <span className="text-xs text-green-700 dark:text-green-300 font-bold">加班费:+{day.realtime * 15}</span>
                      </div>
                    )}
                  </motion.div>
                )
              })}
            </div>
          </div>
        </Card>
      </motion.div>

      {/* 近12个月餐补统计图表 */}
      <Card className="p-6 dark:bg-gray-800/50">
        <div ref={yearlyChartRef} className="h-[450px]" />
      </Card>
    </div>
  )
}

// ─── 餐补总览视图：全员 × 日期矩阵表格 ───
function OverviewView({ currentDate, onMonthChange }: MealSubsidyViewProps) {
  const [showPicker, setShowPicker] = useState(false)

  // 根据选中的日期计算周期
  const periodStart = useMemo(
    () => new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 26),
    [currentDate]
  )

  const periodEnd = useMemo(
    () => new Date(currentDate.getFullYear(), currentDate.getMonth(), 25),
    [currentDate]
  )

  const displayMonth = currentDate.getMonth() + 1
  const displayYear = currentDate.getFullYear()
  const periodLabel = formatPeriodLabel(periodStart, periodEnd)

  const fetchedRef = useRef('')
  const [data, setData] = useState<OvertimePunchCardItem[]>([])
  const [dates, setDates] = useState<string[]>([])
  const [loading, setLoading] = useState(false)

  const loadingRef = useRef(false)
  loadingRef.current = loading

  const handleMonthChange = (date: Date | undefined) => {
    setShowPicker(false)
    if (date) {
      fetchedRef.current = ''
      onMonthChange(date)
    }
  }

  const changeMonth = (delta: number) => {
    fetchedRef.current = ''
    onMonthChange(new Date(currentDate.getFullYear(), currentDate.getMonth() + delta, 1))
  }

  useEffect(() => {
    const monthKey = `${periodStart.getFullYear()}-${periodStart.getMonth() + 1}`
    if (fetchedRef.current === monthKey) return
    fetchedRef.current = monthKey
    if (loadingRef.current) return

    setLoading(true)
    const startStr = `${periodStart.getFullYear()}-${String(periodStart.getMonth() + 1).padStart(2, '0')}-${String(periodStart.getDate()).padStart(2, '0')}`
    const endStr = `${periodEnd.getFullYear()}-${String(periodEnd.getMonth() + 1).padStart(2, '0')}-${String(periodEnd.getDate()).padStart(2, '0')}`

    getOvertimePunchCardStats({ startDate: startStr, endDate: endStr })
      .then((res) => {
        if (res?.dates) {
          setDates(res.dates)
          setData(res.items)
        }
      })
      .catch(() => {
        setDates([])
        setData([])
      })
      .finally(() => setLoading(false))
  }, [periodStart, periodEnd])

  // 计算每人的合计
  const getRowTotal = (item: OvertimePunchCardItem, dateKeys: string[]) => {
    return dateKeys.reduce((sum, d) => {
      const val = item[d] as number
      return sum + (val === 15 ? val : 0)
    }, 0)
  }

  // 按合计金额倒序排列
  const sortedData = useMemo(() => {
    return [...data].sort((a, b) => getRowTotal(b, dates) - getRowTotal(a, dates))
  }, [data, dates])

  // 计算总合计
  const totalAmount = data.reduce((sum, item) => sum + getRowTotal(item, dates), 0)

  return (
    <div className="space-y-4">
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => changeMonth(-1)}>
              <ChevronLeft className="w-4 h-4" />
            </Button>

            <div className="relative">
              <Button
                variant="outline"
                className="min-w-[100px]"
                onClick={() => setShowPicker(!showPicker)}
              >
                {displayYear}年{displayMonth}月
              </Button>
              {showPicker && (
                <div className="absolute top-full left-0 mt-1 z-50">
                  <MonthPicker value={currentDate} onChange={handleMonthChange} />
                </div>
              )}
            </div>

            <Button variant="outline" size="icon" onClick={() => changeMonth(1)}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <div className="flex flex-col">
            <h2 className="text-lg font-semibold">{displayMonth}月餐补总览</h2>
            <p className="text-sm text-muted-foreground">{periodLabel}</p>
          </div>
          <div className="flex items-center gap-3 ml-auto">
            <span className="text-sm text-muted-foreground">周期餐补</span>
            <div className="w-[100px]">
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              ) : (
                <span className="text-xl font-bold text-blue-600 dark:text-blue-400">+{totalAmount}元</span>
              )}
            </div>
          </div>
        </div>
      </Card>

      {loading ? (
        <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        </Card>
      ) : (
        <motion.div
          key={displayMonth}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
            <div className="overflow-x-auto bg-white/40 dark:bg-gray-800/40">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gradient-to-r from-blue-100 to-purple-100/50 dark:from-gray-700/50 dark:to-purple-900/50 border-b border-blue-200/30 dark:border-purple-800/30">
                    <th className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase bg-transparent">姓名</th>
                    {dates.map(date => (
                      <th key={date} className="px-2 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase bg-transparent">
                        {date.slice(5)}
                      </th>
                    ))}
                    <th className="px-4 py-3.5 text-right text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase bg-transparent">合计</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedData.map((item, i) => {
                    const rowTotal = getRowTotal(item, dates)
                    return (
                      <motion.tr key={`${item.pin}-${i}`}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: Math.min(i * 0.015, 0.4) }}
                        className="group bg-transparent hover:bg-white/50 dark:hover:bg-gray-700/50 transition-all duration-200 border-b border-gray-100/30 dark:border-gray-700/20"
                      >
                        <td className="px-4 py-3.5 text-center">
                          <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-white text-xs font-medium shadow-sm">
                            {item.userName?.charAt(0) || '-'}
                          </span>
                          <span className="ml-2 font-medium text-gray-900 dark:text-white">{item.userName}</span>
                        </td>
                        {dates.map(date => {
                          const value = item[date] as number
                          return (
                            <td key={date} className="px-2 py-3.5 text-center">
                              {value === 15 ? (
                                <span className="inline-block min-w-[2rem] px-2 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 font-medium text-sm">
                                  15
                                </span>
                              ) : (
                                <span className="text-muted-foreground">-</span>
                              )}
                            </td>
                          )
                        })}
                        <td className="px-4 py-3.5 text-right">
                          <span className="font-medium text-gray-900 dark:text-white">{rowTotal}元</span>
                        </td>
                      </motion.tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {data.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16">
                <p className="text-sm font-light text-gray-400 dark:text-gray-500">暂无数据</p>
              </div>
            )}
          </Card>
        </motion.div>
      )}
    </div>
  )
}

// ─── 合并页面：顶部 Tab 切换查询 / 总览 ───
type MealSubsidyTab = 'query' | 'overview'

export function MealSubsidyPage() {
  const [activeTab, setActiveTab] = useState<MealSubsidyTab>('query')
  const [currentDate, setCurrentDate] = useState(() => new Date())

  return (
    <div className="space-y-4 px-24 py-4">
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant={activeTab === 'query' ? 'default' : 'outline'}
          onClick={() => setActiveTab('query')}
        >
          查询
        </Button>
        <Button
          size="sm"
          variant={activeTab === 'overview' ? 'default' : 'outline'}
          onClick={() => setActiveTab('overview')}
        >
          总览
        </Button>
      </div>

      {activeTab === 'query' ? (
        <QueryView currentDate={currentDate} onMonthChange={setCurrentDate} />
      ) : (
        <OverviewView currentDate={currentDate} onMonthChange={setCurrentDate} />
      )}
    </div>
  )
}
