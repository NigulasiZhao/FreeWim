import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { getOaWorkoverTime, exportOaWorkoverTime, type MealSubsidyItem } from '@/api/report'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

interface CalendarDay {
  date: Date
  isCurrentMonth: boolean
  isToday: boolean
  realtime: number | null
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
      realtime: null
    })
  }
  return days
}

export function MealSubsidyPage() {
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [currentDate, setCurrentDate] = useState(() => new Date())
  const [days, setDays] = useState<CalendarDay[]>([])
  const [periodLabel, setPeriodLabel] = useState('')
  const [totalOvertimeFee, setTotalOvertimeFee] = useState(0)
  const [totalMealSubsidy, setTotalMealSubsidy] = useState(0)
  const fetchedRef = useRef<string>('')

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
      if (item.realtime >= 2) {
        totalFee += item.realtime * 15
        totalSubsidy += item.amount
      }
    })
    setTotalOvertimeFee(totalFee)
    setTotalMealSubsidy(totalSubsidy)
    setDays(prev => prev.map(day => {
      const item = items.find(i => i.attendancedate?.split('T')[0] === toDateStr(day.date))
      return item && item.realtime >= 2 ? { ...day, realtime: item.realtime } : day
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
    setCurrentDate(new Date(year, month - 1, 1))
  }
  const nextMonth = () => {
    fetchedRef.current = ''
    setCurrentDate(new Date(year, month + 1, 1))
  }

  return (
    <div className="space-y-4 px-24 py-4">
      <Card className="p-4 dark:bg-gray-800/50">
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
            <Button variant="outline" onClick={handleExport} disabled={exporting}>{exporting ? '导出中...' : '导出'}</Button>
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          </div>
        </div>
      </Card>

      <div className="flex gap-4">
        <div className="flex-1 bg-gradient-to-br from-green-100 via-emerald-50 to-teal-100 dark:from-gray-800 dark:via-green-900/20 dark:to-teal-900/20 border border-green-200/50 dark:border-green-700/50 rounded-xl p-4">
          <div className="text-xs text-green-600 dark:text-green-400">周期加班费总额</div>
          <div className="text-3xl font-bold text-green-600 dark:text-green-400">+{totalOvertimeFee}元</div>
        </div>
        <div className="flex-1 bg-gradient-to-br from-amber-100 via-orange-50 to-yellow-100 dark:from-gray-800 dark:via-amber-900/20 dark:to-orange-900/20 border border-amber-200/50 dark:border-amber-700/50 rounded-xl p-4">
          <div className="text-xs text-amber-600 dark:text-amber-400">周期餐补总额</div>
          <div className="text-3xl font-bold text-amber-600 dark:text-amber-400">+{totalMealSubsidy}元</div>
        </div>
      </div>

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
                      <span className="text-xs text-green-700 dark:text-green-300">餐补:+15</span>
                      <span className="text-xs text-green-700 dark:text-green-300 font-bold">加班费:+{day.realtime * 15}</span>
                    </div>
                  )}
                </motion.div>
              )
            })}
          </div>
        </div>
      </Card>
    </div>
  )
}
