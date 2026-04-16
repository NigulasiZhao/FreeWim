import { useEffect, useState, useCallback, useMemo, useRef } from 'react'
import { motion } from 'framer-motion'
import { Search, ChevronDown, ChevronUp, Loader2, FileText } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { cn } from '@/lib/utils'
import type { WorkReport } from '@/types'

// ============= 类型定义 =============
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

interface DetailItem extends WorkReport {
  status: number
}

interface ColumnDef {
  key: string
  label: string
  align?: 'left' | 'center'
  sortable?: boolean
  render?: (row: DetailItem, reportType: 'daily' | 'weekly') => React.ReactNode
}

// ============= 工具函数 =============
const formatDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const getOvertimeValue = (overtime: unknown): number => {
  if (typeof overtime === 'number') return overtime
  if (typeof overtime === 'object' && overtime !== null) {
    const obj = overtime as Record<string, unknown>
    if (typeof obj.overTime === 'number') return obj.overTime
  }
  return 0
}

const getRateClass = (rate: string) => {
  const r = parseFloat(rate)
  if (r >= 100) return 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
  if (r >= 80) return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
  if (r >= 50) return 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400'
  return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
}

const sortData = (data: DetailItem[], field: string, direction: 'asc' | 'desc'): DetailItem[] => {
  return [...data].sort((a, b) => {
    let aVal: unknown = a[field as keyof DetailItem]
    let bVal: unknown = b[field as keyof DetailItem]

    if (Array.isArray(aVal)) aVal = aVal[0]?.time || ''
    if (Array.isArray(bVal)) bVal = bVal[0]?.time || ''
    if (field === 'overtime') {
      aVal = getOvertimeValue(aVal)
      bVal = getOvertimeValue(bVal)
    }

    if (aVal == null) return 1
    if (bVal == null) return -1
    if (typeof aVal === 'string' && typeof bVal === 'string') {
      return direction === 'asc' ? aVal.localeCompare(bVal, 'zh-CN') : bVal.localeCompare(aVal, 'zh-CN')
    }
    if (aVal < bVal) return direction === 'asc' ? -1 : 1
    if (aVal > bVal) return direction === 'asc' ? 1 : -1
    return 0
  })
}

// ============= 列配置 =============
const DAILY_COLUMNS: ColumnDef[] = [
  { key: 'userName', label: '姓名', align: 'center', sortable: true },
  { key: 'systemName', label: '部门', align: 'center', sortable: true },
  { key: 'goWorks', label: '上班', align: 'center', sortable: true, render: (r) => {
    const time = r.goWorks?.[0]?.time || '--:--'
    const status = r.goWorks?.[0]?.clockInStatusName
    if (status && status !== '正常') {
      return (
        <span className="inline-flex items-center gap-1">
          <span className="font-mono">{time}</span>
          <span className="px-1 py-0.5 rounded bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400 text-xs whitespace-nowrap">{status}</span>
        </span>
      )
    }
    return <span className="font-mono">{time}</span>
  }},
  { key: 'offWorks', label: '下班', align: 'center', sortable: true, render: (r) => {
    const time = r.offWorks?.[0]?.time || '--:--'
    const status = r.offWorks?.[0]?.clockInStatusName
    if (status && status !== '正常') {
      return (
        <span className="inline-flex items-center gap-1">
          <span className="font-mono">{time}</span>
          <span className="px-1 py-0.5 rounded bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400 text-xs whitespace-nowrap">{status}</span>
        </span>
      )
    }
    return <span className="font-mono">{time}</span>
  }},
  { key: 'overtime', label: '加班', align: 'center', sortable: true, render: (r) => getOvertimeValue(r.overtime) || '' },
  { key: 'leaderStatus', label: '查看', align: 'center', sortable: true, render: (r) => (
    <span className={cn('px-2 py-0.5 rounded text-xs font-medium', r.leaderStatus == '1' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400')}>
      {r.leaderStatus == '1' ? '已读' : '未读'}
    </span>
  )},
  { key: 'submitTime', label: '提交时间', align: 'center', sortable: true, render: (r) => r.submitTime ? new Date(r.submitTime * 1000).toLocaleTimeString('zh-CN', { hour12: false }) : '-' },
  { key: 'status', label: '状态', align: 'center', sortable: true, render: (r) => (
    <span className={cn('px-2 py-0.5 rounded text-xs font-medium', (r.status as any) == '1' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400')}>
      {(r.status as any) == '1' ? '已上报' : '未上报'}
    </span>
  )},
]

const WEEKLY_COLUMNS: ColumnDef[] = [
  { key: 'userName', label: '姓名', align: 'center', sortable: true },
  { key: 'systemName', label: '部门', align: 'center', sortable: true },
  { key: 'goWorkDays', label: '上班', align: 'center', sortable: true, render: (r) => `${r.goWorkDays || 0}天` },
  { key: 'outDays', label: '出差', align: 'center', sortable: true, render: (r) => `${r.outDays || 0}天` },
  { key: 'leaveDays', label: '请假', align: 'center', sortable: true, render: (r) => `${r.leaveDays || 0}天` },
  { key: 'overtime', label: '加班', align: 'center', sortable: true, render: (r) => `${getOvertimeValue(r.overtime) || 0}小时` },
  { key: 'leaderStatus', label: '查看', align: 'center', sortable: true, render: (r) => (
    <span className={cn('px-2 py-0.5 rounded text-xs font-medium', r.leaderStatus == '1' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400')}>
      {r.leaderStatus == '1' ? '已读' : '未读'}
    </span>
  )},
  { key: 'submitTime', label: '提交时间', align: 'center', sortable: true, render: (r) => r.submitTime ? new Date(r.submitTime * 1000).toLocaleTimeString('zh-CN', { hour12: false }) : '-' },
  { key: 'status', label: '状态', align: 'center', sortable: true, render: (r) => (
    <span className={cn('px-2 py-0.5 rounded text-xs font-medium', r.status == 1 ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400')}>
      {r.status == 1 ? '已上报' : '未上报'}
    </span>
  )},
]

// ============= 主组件 =============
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

  const shouldAutoExpand = useRef(false)
  const currentDetailItem = useRef<AggregatedItem | null>(null)

  const columns = reportType === 'daily' ? DAILY_COLUMNS : WEEKLY_COLUMNS

  // 初始化日期范围
  const initDates = useCallback(() => {
    const now = new Date()
    if (reportType === 'daily') {
      const s = new Date(now)
      s.setDate(now.getDate() - 9)
      setDateRange({ start: s, end: now })
    } else {
      const s = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate())
      setDateRange({ start: s, end: now })
    }
  }, [reportType])

  // 获取汇总数据
  const fetchData = useCallback(async () => {
    if (!dateRange?.start || !dateRange?.end) return

    setLoading(true)
    try {
      const apiUrl = reportType === 'daily'
        ? '/api/PmisAndZentao/QueryJobUserWorkSum'
        : '/api/PmisAndZentao/QueryJobUserWorkWeekSum'

      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          StartDate: formatDate(dateRange.start),
          EndDate: formatDate(dateRange.end)
        })
      })

      const data = await res.json()
      const rawColumns = data.Response?.columns || []
      const rawRows = data.Response?.rows?.rows || []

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
      } else {
        setItems([])
      }
    } catch (error) {
      console.error('Failed to fetch:', error)
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [dateRange, reportType])

  // 获取明细数据
  const fetchDetail = useCallback(async (item: AggregatedItem) => {
    setDetailLoading(true)
    try {
      const apiUrl = reportType === 'daily'
        ? '/api/PmisAndZentao/QueryUserWorkSumDetail'
        : '/api/PmisAndZentao/QueryUserWorkWeekSumDetail'
      const body = reportType === 'daily'
        ? { CreateDate: item.detailDate }
        : { WeekStart: item.detailDate }

      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const data = await res.json()
      setDetailData(data.Response?.rows ?? [])
    } catch (error) {
      console.error('Failed to fetch detail:', error)
      setDetailData([])
    } finally {
      setDetailLoading(false)
    }
  }, [reportType])

  // 切换报表类型
  useEffect(() => {
    setExpandedDate(null)
    setDetailData([])
    setItems([])
    setSortField(null)
    setSortDirection('asc')
    shouldAutoExpand.current = true
    currentDetailItem.current = null
    initDates()
  }, [reportType, initDates])

  // 加载数据
  useEffect(() => {
    if (dateRange?.start && dateRange?.end) {
      shouldAutoExpand.current = true
      fetchData()
    }
  }, [dateRange, reportType, fetchData])

  // 默认展开第一行
  useEffect(() => {
    if (items.length > 0 && shouldAutoExpand.current) {
      const first = items[0]
      setExpandedDate(first.date)
      currentDetailItem.current = first
      shouldAutoExpand.current = false
    }
  }, [items])

  // 展开时获取明细
  useEffect(() => {
    if (expandedDate && currentDetailItem.current) {
      fetchDetail(currentDetailItem.current)
    } else {
      setDetailData([])
    }
  }, [expandedDate, fetchDetail])

  // 搜索
  const handleSearch = () => {
    if (!dateRange?.start || !dateRange?.end) return
    shouldAutoExpand.current = true
    setDateRange({ ...dateRange })
  }

  // 展开/折叠
  const toggleExpand = (item: AggregatedItem) => {
    if (expandedDate === item.date) {
      setExpandedDate(null)
      currentDetailItem.current = null
    } else {
      setExpandedDate(item.date)
      currentDetailItem.current = item
    }
  }

  // 排序
  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  // 排序后的明细数据
  const sortedDetailData = useMemo(() => {
    if (!sortField) return detailData
    return sortData(detailData, sortField, sortDirection)
  }, [detailData, sortField, sortDirection])

  // 按日期分组
  const groupedByDate = useMemo(() => {
    return items.reduce((acc, item) => {
      if (!acc[item.date]) acc[item.date] = []
      acc[item.date].push(item)
      return acc
    }, {} as Record<string, AggregatedItem[]>)
  }, [items])

  const sortedDates = useMemo(() => Object.keys(groupedByDate).sort((a, b) => b.localeCompare(a)), [groupedByDate])

  return (
    <div className="space-y-4 px-24 py-4">
      {/* 筛选条件 */}
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setReportType('daily')}
              className={cn('px-4 py-2 text-sm font-medium rounded-lg transition-colors', reportType === 'daily' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600')}
            >
              日报
            </button>
            <button
              onClick={() => setReportType('weekly')}
              className={cn('px-4 py-2 text-sm font-medium rounded-lg transition-colors', reportType === 'weekly' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600')}
            >
              周报
            </button>
          </div>
          <Calendar value={dateRange} onChange={setDateRange} />
          <Button onClick={handleSearch} size="sm" disabled={loading}>
            <Search className="w-3 h-3 mr-1" />
            搜索
          </Button>
        </div>
      </Card>

      {/* 数据列表 */}
      <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground dark:text-gray-400">正在加载数据...</p>
            </div>
          </div>
        ) : sortedDates.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <FileText className="w-12 h-12 mb-4 opacity-50 text-muted-foreground" />
            <p className="text-sm text-muted-foreground dark:text-gray-400">暂无数据</p>
          </div>
        ) : (
          <div className="divide-y divide-blue-100/30 dark:divide-purple-800/30 bg-white/40 dark:bg-gray-800/40">
            {sortedDates.map(date => {
              const dayItems = groupedByDate[date]
              const totalShould = dayItems.reduce((s, i) => s + i.shouldReport, 0)
              const totalAlready = dayItems.reduce((s, i) => s + i.alreadyReport, 0)
              const totalRate = totalShould > 0 ? ((totalAlready / totalShould) * 100).toFixed(1) : '0.0'
              const isExpanded = expandedDate === date

              return (
                <div key={date} className="border-b border-blue-100/30 last:border-b-0 dark:border-purple-800/30">
                  {/* 头部 */}
                  <button
                    onClick={() => toggleExpand(dayItems[0])}
                    className="w-full p-4 text-left transition-all duration-200 hover:bg-gradient-to-r hover:from-blue-50/80 hover:to-purple-50/80 dark:hover:from-blue-900/20 dark:hover:to-purple-900/20"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <motion.div animate={{ rotate: isExpanded ? 180 : 0 }} transition={{ duration: 0.2 }}>
                          <ChevronDown className="w-4 h-4 text-muted-foreground" />
                        </motion.div>
                        <span className="text-lg font-bold dark:text-white">{date}</span>
                        <span className="text-sm text-muted-foreground dark:text-gray-400">{dayItems.length}个部门</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-sm dark:text-gray-300">{totalAlready}/{totalShould}</span>
                        <span className={cn('px-2 py-1 rounded-full text-xs font-bold', getRateClass(totalRate))}>{totalRate}%</span>
                      </div>
                    </div>
                  </button>

                  {/* 明细 */}
                  {isExpanded && (
                    <div className="border-t border-border/20 dark:border-gray-700/50">
                      {detailLoading ? (
                        <div className="flex items-center justify-center p-8">
                          <Loader2 className="w-8 h-8 animate-spin text-primary" />
                        </div>
                      ) : sortedDetailData.length === 0 ? (
                        <div className="text-center p-8 text-sm text-muted-foreground dark:text-gray-400">暂无明细数据</div>
                      ) : (
                        <table className="w-full text-sm">
                          <thead className="bg-muted/50 dark:bg-gray-900/50 border-b border-border/20 dark:border-gray-700">
                            <tr>
                              {columns.map(col => (
                                <th
                                  key={col.key}
                                  onClick={() => col.sortable && handleSort(col.key)}
                                  className={cn(
                                    'px-4 py-3 text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase cursor-pointer hover:text-foreground whitespace-nowrap',
                                    col.align === 'center' ? 'text-center' : 'text-left'
                                  )}
                                >
                                  <span className={cn('inline-flex items-center gap-1', col.align === 'center' && 'justify-center')}>
                                    {col.label}
                                    {sortField === col.key && (sortDirection === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                                  </span>
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/10 dark:divide-gray-700/50">
                            {sortedDetailData.map((row, i) => (
                              <motion.tr
                                key={i}
                                initial={{ opacity: 0, y: 5 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.015 }}
                                className="hover:bg-blue-50/50 dark:hover:bg-purple-900/30 transition-colors"
                              >
                                {columns.map(col => (
                                  <td key={col.key} className="px-4 py-2.5 text-center text-muted-foreground dark:text-gray-400">
                                    {col.render ? col.render(row, reportType) : (
                                      <span>{(row as unknown as Record<string, unknown>)[col.key] as string || '-'}</span>
                                    )}
                                  </td>
                                ))}
                              </motion.tr>
                            ))}
                          </tbody>
                        </table>
                      )}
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
