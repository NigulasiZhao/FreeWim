import { useState, useCallback, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { Search, Loader2, ChevronUp, ChevronDown, FileText } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { getWorkingOvertimeOnWeekends } from '@/api/attendance'

interface WeekendOvertimeItem {
  name: string
  statisticsDate: string
  signInTime: string
  signOutTime: string
  hoursDiff: number
}

const SortTh = ({ label, field, sortField, sortOrder, onSort }: {
  label: string; field: string; sortField: string; sortOrder: 'asc' | 'desc'; onSort: (f: string) => void
}) => (
  <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent cursor-pointer hover:text-blue-600" onClick={() => onSort(field)}>
    <span className="inline-flex items-center justify-center gap-1">
      {label}{sortField === field && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
    </span>
  </th>
)

const formatTime = (iso: string) => {
  if (!iso) return '--:--'
  try { return iso.split('T')[1]?.split('.')[0]?.substring(0, 5) || '--:--' } catch { return '--:--' }
}

const formatDate = (d: string) => d || '-'

export function WeekendOvertimePage() {
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [data, setData] = useState<WeekendOvertimeItem[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [dateRange, setDateRange] = useState<RangeValue | null>(null)
  const [sortField, setSortField] = useState('statisticsdate')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const rows = 100

  const sentinelRef = useRef<HTMLDivElement>(null)
  const dateRangeRef = useRef(dateRange)
  dateRangeRef.current = dateRange

  const fmt = (d: Date | null | undefined) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''

  const fetchData = useCallback(async (isReset: boolean) => {
    if (loading && !isReset) return
    setLoading(true)
    const range = dateRangeRef.current
    try {
      const res = await getWorkingOvertimeOnWeekends({
        startTime: fmt(range?.start), endTime: fmt(range?.end),
        page: isReset ? 1 : page, rows, order: sortField, sort: sortOrder
      }) as unknown as WeekendOvertimeItem[]
      if (isReset) { setData(res); setPage(2) }
      else { setData(prev => [...prev, ...res]); setPage(p => p + 1) }
      setHasMore(res.length >= rows)
    } catch (e) { console.error('Failed to fetch:', e); if (isReset) setData([]) }
    finally { setLoading(false); setInitialLoading(false) }
  }, [page, sortField, sortOrder, loading])

  const handleSearch = () => { setPage(1); setHasMore(true); setInitialLoading(true); fetchData(true) }

  const handleSort = (field: string) => {
    if (sortField === field) setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortOrder('desc') }
    setPage(1); setHasMore(true); setInitialLoading(true); fetchData(true)
  }

  useEffect(() => {
    const today = new Date()
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0)
    const start = new Date(today.getFullYear(), today.getMonth() - 1, 1)
    setDateRange({ start, end })
    fetchData(true)
  }, [])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return
    const observer = new IntersectionObserver(
      entries => { if (entries[0].isIntersecting && hasMore && !loading && !initialLoading) fetchData(false) },
      { rootMargin: '200px' }
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasMore, initialLoading, loading, fetchData])

  const sortCols = [
    { label: '姓名', field: 'name' },
    { label: '统计日期', field: 'statisticsdate' },
    { label: '签到时间', field: 'signInTime' },
    { label: '签退时间', field: 'signOutTime' },
    { label: '加班时长(h)', field: 'hoursDiff' },
  ]

  return (
    <div className="space-y-4 px-24 py-4">
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <Calendar value={dateRange} onChange={setDateRange} />
          <Button onClick={handleSearch} size="sm" disabled={loading}><Search className="w-3 h-3 mr-1" />查询</Button>
        </div>
      </Card>

      <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
        {initialLoading ? (
          <div className="flex items-center justify-center py-16"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>
        ) : (
          <>
            <div className="overflow-x-auto bg-white/40 dark:bg-gray-800/40">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-800/80">
                    {sortCols.map(col => (
                      <SortTh key={col.field} label={col.label} field={col.field} sortField={sortField} sortOrder={sortOrder} onSort={handleSort} />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.map((item, i) => (
                    <motion.tr key={`${item.name}-${item.statisticsDate}-${i}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.015, 0.4) }}
                      className="group bg-transparent hover:bg-white/50 dark:hover:bg-gray-700/50 transition-all duration-200 border-b border-gray-100/30 dark:border-gray-700/20">
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 text-white text-xs font-medium shadow-sm">{item.name?.charAt(0) || '-'}</span>
                        <span className="ml-2 font-light tracking-wide text-gray-800 dark:text-gray-100">{item.name}</span>
                      </td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs font-light tracking-wide text-gray-600 dark:text-gray-300">{formatDate(item.statisticsDate)}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs font-light tracking-wide text-gray-600 dark:text-gray-300">{formatTime(item.signInTime)}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs font-light tracking-wide text-gray-600 dark:text-gray-300">{formatTime(item.signOutTime)}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span className={`inline-block px-3 py-1 rounded-full font-mono text-sm font-light ${item.hoursDiff > 8 ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'}`}>
                          {item.hoursDiff || 0} h
                        </span>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div ref={sentinelRef} className="h-4" />
            {loading && <div className="py-4 text-center"><div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-gray-700/50"><Loader2 className="w-4 h-4 animate-spin text-gray-500" /><span className="text-sm font-light text-gray-500">加载中...</span></div></div>}
            {!hasMore && data.length > 0 && <div className="py-3 text-center text-xs font-light text-gray-400 dark:text-gray-500">— 没有更多数据了 —</div>}
            {data.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center mb-4"><FileText className="w-8 h-8 text-gray-400" /></div>
                <p className="text-sm font-light text-gray-400 dark:text-gray-500">暂无数据</p>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  )
}
