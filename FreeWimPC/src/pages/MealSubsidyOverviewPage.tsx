import { useState, useEffect, useMemo, useRef } from 'react'
import { motion } from 'framer-motion'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { MonthPicker } from '@/components/ui/month-picker'
import { Loader2, ChevronLeft, ChevronRight } from 'lucide-react'
import { getOvertimePunchCardStats, type OvertimePunchCardItem } from '@/api/attendance'

function formatPeriodLabel(periodStart: Date, periodEnd: Date) {
  const startMonth = periodStart.getMonth() + 1
  const endMonth = periodEnd.getMonth() + 1
  return `${startMonth}月26日-${endMonth}月25日`
}

export function MealSubsidyOverviewPage() {
  const currentDate = useMemo(() => new Date(), [])
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1))
  const [showPicker, setShowPicker] = useState(false)

  // 根据选中的日期计算周期
  const periodStart = useMemo(() => {
    if (!selectedDate) return new Date()
    const year = selectedDate.getFullYear()
    const month = selectedDate.getMonth()
    return new Date(year, month - 1, 26)
  }, [selectedDate])

  const periodEnd = useMemo(() => {
    if (!selectedDate) return new Date()
    const year = selectedDate.getFullYear()
    const month = selectedDate.getMonth()
    return new Date(year, month, 25)
  }, [selectedDate])

  const displayMonth = selectedDate ? selectedDate.getMonth() + 1 : 1
  const displayYear = selectedDate?.getFullYear() || 0
  const periodLabel = formatPeriodLabel(periodStart, periodEnd)

  const fetchedRef = useRef('')
  const [data, setData] = useState<OvertimePunchCardItem[]>([])
  const [dates, setDates] = useState<string[]>([])
  const [loading, setLoading] = useState(false)

  const loadingRef = useRef(false)
  loadingRef.current = loading

  const handleMonthChange = (date: Date | undefined) => {
    setSelectedDate(date)
    setShowPicker(false)
    fetchedRef.current = ''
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
    <div className="space-y-4 px-24 py-4">
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => {
              if (selectedDate) {
                const newDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth() - 1, 1)
                setSelectedDate(newDate)
                fetchedRef.current = ''
              }
            }}><ChevronLeft className="w-4 h-4" /></Button>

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
                  <MonthPicker value={selectedDate} onChange={handleMonthChange} />
                </div>
              )}
            </div>

            <Button variant="outline" size="icon" onClick={() => {
              if (selectedDate) {
                const newDate = new Date(selectedDate.getFullYear(), selectedDate.getMonth() + 1, 1)
                setSelectedDate(newDate)
                fetchedRef.current = ''
              }
            }}><ChevronRight className="w-4 h-4" /></Button>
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