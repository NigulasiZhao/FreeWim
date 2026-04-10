import { useEffect, useState, useCallback, useMemo } from 'react'
import { motion } from 'framer-motion'
import { Search, ChevronDown, Loader2, FileText } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { cn } from '@/lib/utils'
import { getJobUserWorkSum, getUserWorkSumDetail, getJobUserWorkWeekSum, getUserWorkWeekSumDetail } from '@/api/report'
import type { WorkReport } from '@/types'

// 聚合数据项
interface AggregatedItem {
  date: string
  detailDate: string
  systemName: string
  groupName: string
  className: string
  alreadyReport: number
  shouldReport: number
  absent: number
  rate: string
}

// 明细数据
interface DetailItem extends WorkReport {
  status: number
}

export function WorkReportPage() {
  const [reportType, setReportType] = useState<'daily' | 'weekly'>('daily')
  const [loading, setLoading] = useState(false)
  const [items, setItems] = useState<AggregatedItem[]>([])
  const [expandedDate, setExpandedDate] = useState<string | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailData, setDetailData] = useState<DetailItem[]>([])
  const [sortField, setSortField] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')

  const [dateRange, setDateRange] = useState<RangeValue | null>(null)

  const getYearStart = () => {
    const d = new Date()
    d.setMonth(0, 1)
    d.setHours(0, 0, 0, 0)
    return d
  }

  const getYesterday = () => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    d.setHours(23, 59, 59, 999)
    return d
  }

  const initDates = () => {
    const now = new Date()
    if (reportType === 'daily') {
      const s = new Date(now)
      s.setDate(now.getDate() - 9)
      setDateRange({ start: s, end: now })
    } else {
      const s = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
      setDateRange({ start: s, end: now })
    }
  }

  const fetchData = useCallback(async () => {
    if (loading) return
    if (!dateRange?.start || !dateRange?.end) return

    setLoading(true)
    const formatDate = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

    try {
      const params = {
        StartDate: formatDate(dateRange.start),
        EndDate: formatDate(dateRange.end)
      }

      const res = reportType === 'daily'
        ? await getJobUserWorkSum(params)
        : await getJobUserWorkWeekSum(params)

      const data = res as unknown as {
        columns: string[]
        rows: {
          rows: Record<string, unknown>[]
        }
      }

      const rawColumns = data.columns || []
      const rawRows = data.rows?.rows || []

      if (rawColumns.length > 0 && rawRows.length > 0) {
        const flattened: AggregatedItem[] = []
        for (const dateCol of rawColumns) {
          for (const deptRow of rawRows) {
            const dayData = (deptRow as Record<string, unknown>)[dateCol] as Record<string, unknown> | undefined
            if (dayData) {
              flattened.push({
                date: dateCol,
                detailDate: (dayData.weekStart as string) || (dayData.createDate as string) || dateCol,
                systemName: (deptRow.systemName as string) || '',
                groupName: (deptRow.groupName as string) || '',
                className: (deptRow.className as string) || '',
                alreadyReport: parseInt(dayData.alreadyNumberReport as string) || 0,
                shouldReport: parseInt(dayData.shouldNumberReport as string) || 0,
                absent: parseInt(dayData.numberAbsences as string) || 0,
                rate: dayData.escalationRate ? parseFloat(dayData.escalationRate as string).toFixed(1) : '0.0'
              })
            }
          }
        }

        flattened.sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date)
          return (a.groupName || '').localeCompare(b.groupName || '')
        })
        setItems(flattened)

        // 默认展开第一行
        if (flattened.length > 0 && !expandedDate) {
          setExpandedDate(flattened[0].date)
        }
      } else {
        setItems([])
      }
    } catch (error) {
      console.error('Failed to fetch:', error)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [dateRange, reportType, expandedDate])

  useEffect(() => {
    initDates()
    setExpandedDate(null)
    setDetailData([])
  }, [reportType])

  useEffect(() => {
    if (dateRange?.start && dateRange?.end) {
      fetchData()
    }
  }, [dateRange, reportType])

  // 监听 expandedDate 变化，自动获取明细数据
  useEffect(() => {
    if (!expandedDate || items.length === 0) return
    const item = items.find(i => i.date === expandedDate)
    if (!item) return

    const fetchDetail = async () => {
      setDetailLoading(true)
      try {
        let res
        if (reportType === 'daily') {
          res = await fetch('/api/PmisAndZentao/QueryUserWorkSumDetail', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ CreateDate: item.detailDate })
          })
        } else {
          res = await fetch('/api/PmisAndZentao/QueryUserWorkWeekSumDetail', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ WeekStart: item.detailDate })
          })
        }
        const data = await res.json()
        console.log('Detail response:', data)
        const rows = data.Response?.rows ?? []
        console.log('Detail rows:', rows)
        setDetailData(rows)
      } catch (error) {
        console.error('Failed to fetch detail:', error)
      } finally {
        setDetailLoading(false)
      }
    }
    fetchDetail()
  }, [expandedDate, items, reportType])

  const handleSearch = () => {
    fetchData()
  }

  const toggleExpand = (item: AggregatedItem) => {
    if (expandedDate === item.date) {
      setExpandedDate(null)
      setDetailData([])
    } else {
      setExpandedDate(item.date)
    }
  }

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  const sortedDetailData = useMemo(() => {
    if (!sortField) return detailData
    return [...detailData].sort((a, b) => {
      let aVal: any = a[sortField as keyof DetailItem]
      let bVal: any = b[sortField as keyof DetailItem]
      // 处理数组字段（如 goWorks, offWorks）
      if (Array.isArray(aVal)) aVal = aVal[0]?.time || ''
      if (Array.isArray(bVal)) bVal = bVal[0]?.time || ''
      // 处理嵌套对象（如 overtime.overTime）
      if (sortField === 'overtime') {
        aVal = typeof aVal === 'object' ? aVal?.overTime : aVal
        bVal = typeof bVal === 'object' ? bVal?.overTime : bVal
      }
      if (aVal == null) return 1
      if (bVal == null) return -1
      if (aVal < bVal) return sortDirection === 'asc' ? -1 : 1
      if (aVal > bVal) return sortDirection === 'asc' ? 1 : -1
      return 0
    })
  }, [detailData, sortField, sortDirection])

  const getRateClass = (rate: string) => {
    const r = parseFloat(rate)
    if (r >= 100) return 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
    if (r >= 80) return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
    if (r >= 50) return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400'
    return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
  }

  // 按日期分组
  const groupedByDate = items.reduce((acc, item) => {
    if (!acc[item.date]) {
      acc[item.date] = []
    }
    acc[item.date].push(item)
    return acc
  }, {} as Record<string, AggregatedItem[]>)

  const sortedDates = Object.keys(groupedByDate).sort((a, b) => b.localeCompare(a))

  return (
    <div className="space-y-4 px-24 py-4">
      {/* 筛选条件 */}
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          {/* 日报/周报切换 */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setReportType('daily')}
              className={cn(
                'px-4 py-2 text-sm font-medium rounded-lg transition-colors',
                reportType === 'daily'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
              )}
            >
              日报
            </button>
            <button
              onClick={() => setReportType('weekly')}
              className={cn(
                'px-4 py-2 text-sm font-medium rounded-lg transition-colors',
                reportType === 'weekly'
                  ? 'bg-blue-500 text-white'
                  : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
              )}
            >
              周报
            </button>
          </div>

          {/* 日期选择 */}
          <Calendar
            value={dateRange}
            onChange={setDateRange}
          />

          {/* 搜索按钮 */}
          <Button onClick={handleSearch} size="sm" disabled={loading}>
            <Search className="w-3 h-3 mr-1" />
            搜索
          </Button>
        </div>
      </Card>

      {/* 数据列表 - 可展开卡片 */}
      <Card className="overflow-hidden dark:bg-gray-800/50">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-10 h-10 animate-spin text-primary" />
          </div>
        ) : sortedDates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground dark:text-gray-400">
            <FileText className="w-12 h-12 mb-4 opacity-50" />
            <p>暂无数据</p>
          </div>
        ) : (
          <div className="divide-y divide-border/20 dark:divide-gray-700">
            {sortedDates.map(date => {
              const dayItems = groupedByDate[date]
              const totalShould = dayItems.reduce((s, i) => s + i.shouldReport, 0)
              const totalAlready = dayItems.reduce((s, i) => s + i.alreadyReport, 0)
              const totalRate = totalShould > 0 ? ((totalAlready / totalShould) * 100).toFixed(1) : '0.0'
              const isExpanded = expandedDate === date

              return (
                <div key={date} className="border-b border-border/10 last:border-b-0 dark:border-gray-700/50">
                  {/* 头部 - 可点击展开 */}
                  <button
                    onClick={() => toggleExpand(dayItems[0])}
                    className="w-full p-4 text-left transition-colors hover:bg-muted/30 dark:hover:bg-gray-700/30"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <motion.div
                          animate={{ rotate: isExpanded ? 180 : 0 }}
                          transition={{ duration: 0.2 }}
                        >
                          <ChevronDown className="w-4 h-4 text-muted-foreground" />
                        </motion.div>
                        <span className="text-lg font-bold dark:text-white">{date}</span>
                        <span className="text-sm text-muted-foreground dark:text-gray-400">
                          {dayItems.length}个部门
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm dark:text-gray-300">
                          {totalAlready}/{totalShould}
                        </span>
                        <span className={cn(
                          'px-2 py-1 rounded-full text-xs font-bold',
                          getRateClass(totalRate)
                        )}>
                          {totalRate}%
                        </span>
                      </div>
                    </div>
                  </button>

                  {/* 展开详情 */}
                  {isExpanded && (
                    <div className="border-t border-border/20 dark:border-gray-700/50">
                      <div className="bg-muted/30 dark:bg-gray-900/30 overflow-auto">
                        {detailLoading ? (
                          <div className="flex items-center justify-center py-8">
                            <Loader2 className="w-6 h-6 animate-spin text-primary" />
                          </div>
                        ) : sortedDetailData.length === 0 ? (
                          <div className="text-center py-8 text-muted-foreground dark:text-gray-400 text-sm">
                            暂无明细数据
                          </div>
                        ) : (
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-xs text-muted-foreground dark:text-gray-400 border-b border-border/20 dark:border-gray-700">
                                <th
                                  className="text-left py-2 px-3 font-medium cursor-pointer hover:text-foreground"
                                  onClick={() => handleSort('userName')}
                                >
                                  姓名 {sortField === 'userName' && (sortDirection === 'asc' ? '↑' : '↓')}
                                </th>
                                <th className="text-left py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('systemName')}>
                                  部门 {sortField === 'systemName' && (sortDirection === 'asc' ? '↑' : '↓')}
                                </th>
                                {reportType === 'daily' && (
                                  <>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('goWorks')}>
                                      上班 {sortField === 'goWorks' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('offWorks')}>
                                      下班 {sortField === 'offWorks' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('overtime')}>
                                      加班 {sortField === 'overtime' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('leaderStatus')}>
                                      查看 {sortField === 'leaderStatus' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('submitTime')}>
                                      提交时间 {sortField === 'submitTime' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('status')}>
                                      状态 {sortField === 'status' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                  </>
                                )}
                                {reportType === 'weekly' && (
                                  <>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('goWorkDays')}>
                                      上班 {sortField === 'goWorkDays' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('outDays')}>
                                      出差 {sortField === 'outDays' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('leaveDays')}>
                                      请假 {sortField === 'leaveDays' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('overtime')}>
                                      加班 {sortField === 'overtime' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('leaderStatus')}>
                                      查看 {sortField === 'leaderStatus' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('submitTime')}>
                                      提交时间 {sortField === 'submitTime' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                    <th className="text-center py-2 px-3 font-medium cursor-pointer hover:text-foreground" onClick={() => handleSort('status')}>
                                      状态 {sortField === 'status' && (sortDirection === 'asc' ? '↑' : '↓')}
                                    </th>
                                  </>
                                )}
                              </tr>
                            </thead>
                            <tbody>
                              {sortedDetailData.map((row, index) => (
                                <tr
                                  key={index}
                                  className="border-b border-border/10 dark:border-gray-700/50 hover:bg-muted/50 dark:hover:bg-gray-700/50"
                                >
                                  <td className="py-2 px-3">
                                    <span className="font-medium dark:text-white">{row.userName || '-'}</span>
                                  </td>
                                  <td className="py-2 px-3 text-muted-foreground dark:text-gray-400">
                                    {row.systemName} · {row.groupName} · {row.className}
                                  </td>
                                  {reportType === 'daily' && (
                                    <>
                                      <td className="py-2 px-3 text-center font-mono text-muted-foreground dark:text-gray-400">
                                        {row.goWorks?.[0]?.time || '--:--'}
                                      </td>
                                      <td className="py-2 px-3 text-center font-mono text-muted-foreground dark:text-gray-400">
                                        {row.offWorks?.[0]?.time || '--:--'}
                                      </td>
                                      <td className="py-2 px-3 text-center font-mono text-muted-foreground dark:text-gray-400">
                                        {row.overtime?.overTime > 0 ? row.overtime.overTime : ''}
                                      </td>
                                      <td className="py-2 px-3 text-center">
                                        <span className={cn(
                                          'px-2 py-0.5 rounded text-xs font-medium',
                                          row.leaderStatus == '1'
                                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                            : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                                        )}>
                                          {row.leaderStatus == '1' ? '已读' : '未读'}
                                        </span>
                                      </td>
                                      <td className="py-2 px-3 text-center font-mono text-muted-foreground dark:text-gray-400">
                                        {row.submitTime ? new Date(row.submitTime * 1000).toLocaleTimeString('zh-CN', { hour12: false }) : '-'}
                                      </td>
                                      <td className="py-2 px-3 text-center">
                                        <span className={cn(
                                          'px-2 py-0.5 rounded text-xs font-medium',
                                          row.status == '1'
                                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                            : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                        )}>
                                          {row.status == '1' ? '已上报' : '未上报'}
                                        </span>
                                      </td>
                                    </>
                                  )}
                                  {reportType === 'weekly' && (
                                    <>
                                      <td className="py-2 px-3 text-center font-mono text-muted-foreground dark:text-gray-400">
                                        {row.goWorkDays || 0}天
                                      </td>
                                      <td className="py-2 px-3 text-center font-mono text-muted-foreground dark:text-gray-400">
                                        {row.outDays || 0}天
                                      </td>
                                      <td className="py-2 px-3 text-center font-mono text-muted-foreground dark:text-gray-400">
                                        {row.leaveDays || 0}天
                                      </td>
                                      <td className="py-2 px-3 text-center font-mono text-muted-foreground dark:text-gray-400">
                                        {row.overtime || 0}小时
                                      </td>
                                      <td className="py-2 px-3 text-center">
                                        <span className={cn(
                                          'px-2 py-0.5 rounded text-xs font-medium',
                                          row.leaderStatus == '1'
                                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                            : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                                        )}>
                                          {row.leaderStatus == '1' ? '已读' : '未读'}
                                        </span>
                                      </td>
                                      <td className="py-2 px-3 text-center font-mono text-muted-foreground dark:text-gray-400">
                                        {row.submitTime ? new Date(row.submitTime * 1000).toLocaleTimeString('zh-CN', { hour12: false }) : '-'}
                                      </td>
                                      <td className="py-2 px-3 text-center">
                                        <span className={cn(
                                          'px-2 py-0.5 rounded text-xs font-medium',
                                          row.status == 1
                                            ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                            : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                        )}>
                                          {row.status == 1 ? '已上报' : '未上报'}
                                        </span>
                                      </td>
                                    </>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Card>
    </div>
  )
}
