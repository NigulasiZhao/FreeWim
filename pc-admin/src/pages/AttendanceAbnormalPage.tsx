import { useState, useCallback, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, X, FileText, Loader2, ChevronDown, ChevronUp, ArrowLeft } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { getAttendanceAbnormalSummary, getAttendanceAbnormalDetail } from '@/api/attendance'

interface AbnormalSummary {
  userId: string
  userName: string
  orgId: string
  orgName: string
  missingCardDays: number
  earlyLeaveDays: number
  lateAndEarlyLeaveDays: number
  fieldLateDays: number
  fieldEarlyLeaveDays: number
  supplementCardDays: number
  compensatoryLeaveDays: number
  totalLeaveDays: number
  totalAbnormalDays: number
}

interface AbnormalDetail {
  userId: string
  userName: string
  orgId: string
  orgName: string
  clockInDate: string
  actualClockInTime: string
  abnormalStatus: string
  totalAbnormalMinutes: number
  remarkSummary: string
}

const StatusBadge = ({ value, type }: { value: number; type: 'danger' | 'warning' | 'info' | 'gray' }) => {
  if (!value || value === 0) return <span className="text-gray-400">-</span>
  const cls = type === 'danger' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
    : type === 'warning' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
    : type === 'info' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
    : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
  return <span className={`px-2 py-0.5 rounded-full text-xs font-light ${cls}`}>{value}</span>
}

const SummaryBadge = ({ value, type }: { value: number; type: 'danger' | 'warning' | 'info' | 'gray' }) => {
  const cls = type === 'danger' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
    : type === 'warning' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
    : type === 'info' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
    : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
  return <span className={`px-2 py-0.5 rounded text-xs font-light ${cls}`}>{value}</span>
}

export function AttendanceAbnormalPage() {
  const [mode, setMode] = useState<'summary' | 'detail'>('summary')
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [summaryData, setSummaryData] = useState<AbnormalSummary[]>([])
  const [detailData, setDetailData] = useState<AbnormalDetail[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [dateRange, setDateRange] = useState<RangeValue | null>(null)
  const [orgName, setOrgName] = useState('')
  const [userName, setUserName] = useState('')
  const [sortField, setSortField] = useState('TotalAbnormalDays')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const rows = 50

  const sentinelRef = useRef<HTMLDivElement>(null)
  const dateRangeRef = useRef(dateRange)
  dateRangeRef.current = dateRange

  const getYearRange = () => {
    const end = new Date()
    const start = new Date(end.getFullYear(), 0, 1)
    return { start, end }
  }

  const fetchSummary = useCallback(async (isReset: boolean) => {
    if (loading && !isReset) return
    setLoading(true)
    const currentPage = isReset ? 1 : page
    const range = dateRangeRef.current
    const fmt = (d: Date | null | undefined) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''

    try {
      const res = await getAttendanceAbnormalSummary({
        startTime: fmt(range?.start), endTime: fmt(range?.end),
        orgName: orgName || undefined, userName: userName || undefined,
        page: currentPage, rows, order: sortField, sort: sortOrder
      }) as AbnormalSummary[]
      if (isReset) {
        setSummaryData(res)
        setPage(2)
      } else {
        setSummaryData(prev => [...prev, ...res])
        setPage(currentPage + 1)
      }
      setHasMore(res.length >= rows)
    } catch (e) {
      console.error('Failed to fetch:', e)
      if (isReset) setSummaryData([])
    } finally {
      setLoading(false)
      setInitialLoading(false)
    }
  }, [page, orgName, userName, sortField, sortOrder, loading])

  const fetchDetail = useCallback(async (isReset: boolean, userId: string, orgId?: string) => {
    if (loading && !isReset) return
    setLoading(true)
    const currentPage = isReset ? 1 : page
    const range = dateRangeRef.current
    const fmt = (d: Date | null | undefined) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''

    try {
      const res = await getAttendanceAbnormalDetail({
        startTime: fmt(range?.start), endTime: fmt(range?.end),
        userId, orgId, page: currentPage, rows, order: 'ClockInDate', sort: 'asc'
      }) as AbnormalDetail[]
      if (isReset) {
        setDetailData(res)
        setPage(2)
      } else {
        setDetailData(prev => [...prev, ...res])
        setPage(currentPage + 1)
      }
      setHasMore(res.length >= rows)
    } catch (e) {
      console.error('Failed to fetch:', e)
      if (isReset) setDetailData([])
    } finally {
      setLoading(false)
      setInitialLoading(false)
    }
  }, [page, loading])

  const fetchData = useCallback((isReset: boolean) => {
    if (mode === 'summary') {
      fetchSummary(isReset)
    } else {
      fetchDetail(isReset, detailData[0]?.userId || '', detailData[0]?.orgId)
    }
  }, [mode, fetchSummary, fetchDetail, detailData])

  useEffect(() => {
    const { start, end } = getYearRange()
    setDateRange({ start, end })
    fetchSummary(true)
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
  }, [hasMore, initialLoading, fetchData])

  const handleSearch = () => {
    setPage(1)
    setHasMore(true)
    setInitialLoading(true)
    fetchSummary(true)
  }

  const handleSort = (field: string) => {
    if (mode !== 'summary') return
    if (sortField === field) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortOrder('desc')
    }
    setPage(1)
    setHasMore(true)
    setInitialLoading(true)
    fetchData(true)
  }

  const showDetail = (item: AbnormalSummary) => {
    setMode('detail')
    setPage(1)
    setHasMore(true)
    setInitialLoading(true)
    setDetailData([])
    fetchDetail(true, item.userId, item.orgId)
  }

  const backToSummary = () => {
    setMode('summary')
    setPage(1)
    setHasMore(true)
    setInitialLoading(true)
    setDetailData([])
    fetchSummary(true)
  }

  const SortIcon = ({ field }: { field: string }) => {
    if (sortField !== field) return null
    return sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '-'
    try {
      const d = new Date(dateStr)
      return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
    } catch {
      return dateStr
    }
  }

  return (
    <div className="space-y-4 px-24 py-4">
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <Calendar value={dateRange} onChange={setDateRange} />
          <Input placeholder="部门" value={orgName} onChange={e => setOrgName(e.target.value)} className="w-36 h-8 dark:bg-gray-700 dark:border-gray-600" />
          <Input placeholder="姓名" value={userName} onChange={e => setUserName(e.target.value)} className="w-32 h-8 dark:bg-gray-700 dark:border-gray-600" />
          <Button onClick={handleSearch} size="sm" disabled={loading} className="h-8">
            <Search className="w-3 h-3 mr-1" />查询
          </Button>
          <div className="flex-1" />
          {mode === 'detail' && (
            <Button onClick={backToSummary} size="sm" variant="outline" className="h-8">
              <ArrowLeft className="w-3 h-3 mr-1" />返回汇总
            </Button>
          )}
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
                    {mode === 'summary' ? (
                      <>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">姓名</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">部门</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent cursor-pointer hover:text-blue-600" onClick={() => handleSort('MissingCardDays')}><span className="inline-flex items-center justify-center gap-1">缺卡天数{sortField === 'MissingCardDays' && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}</span></th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent cursor-pointer hover:text-blue-600" onClick={() => handleSort('EarlyLeaveDays')}><span className="inline-flex items-center justify-center gap-1">早退天数{sortField === 'EarlyLeaveDays' && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}</span></th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent cursor-pointer hover:text-blue-600" onClick={() => handleSort('LateAndEarlyLeaveDays')}><span className="inline-flex items-center justify-center gap-1">迟到早退天数{sortField === 'LateAndEarlyLeaveDays' && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}</span></th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">外勤迟到</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">外勤早退</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">补卡天数</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">调休天数</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">请假天数</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent cursor-pointer hover:text-blue-600" onClick={() => handleSort('TotalAbnormalDays')}><span className="inline-flex items-center justify-center gap-1">异常总天数{sortField === 'TotalAbnormalDays' && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}</span></th>
                      </>
                    ) : (
                      <>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">日期</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">姓名</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">打卡时间</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">异常状态</th>
                        <th className="px-4 py-3.5 text-center text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">异常分钟数</th>
                        <th className="px-4 py-3.5 text-left text-xs font-light tracking-wide text-gray-500 dark:text-gray-400 uppercase bg-transparent">备注</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {mode === 'summary' && summaryData.map((item, i) => (
                    <motion.tr key={`${item.userId}-${i}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.015, 0.4) }}
                      onClick={() => showDetail(item)}
                      className="group bg-transparent hover:bg-white/50 dark:hover:bg-gray-700/50 cursor-pointer transition-all duration-200 border-b border-gray-100/30 dark:border-gray-700/20"
                    >
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 text-white text-xs font-medium shadow-sm">{item.userName?.charAt(0) || '-'}</span>
                        <span className="ml-2 font-light tracking-wide text-gray-800 dark:text-gray-100">{item.userName}</span>
                      </td>
                      <td className="px-4 py-3.5 text-center font-light tracking-wide text-gray-500 dark:text-gray-400">{item.orgName || '-'}</td>
                      <td className="px-4 py-3.5 text-center"><StatusBadge value={item.missingCardDays} type="danger" /></td>
                      <td className="px-4 py-3.5 text-center"><StatusBadge value={item.earlyLeaveDays} type="warning" /></td>
                      <td className="px-4 py-3.5 text-center"><StatusBadge value={item.lateAndEarlyLeaveDays} type="warning" /></td>
                      <td className="px-4 py-3.5 text-center"><StatusBadge value={item.fieldLateDays} type="info" /></td>
                      <td className="px-4 py-3.5 text-center"><StatusBadge value={item.fieldEarlyLeaveDays} type="info" /></td>
                      <td className="px-4 py-3.5 text-center"><StatusBadge value={item.supplementCardDays} type="info" /></td>
                      <td className="px-4 py-3.5 text-center"><StatusBadge value={item.compensatoryLeaveDays} type="gray" /></td>
                      <td className="px-4 py-3.5 text-center"><StatusBadge value={item.totalLeaveDays} type="gray" /></td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-block px-3 py-1 rounded-full bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 font-mono text-sm font-bold">{item.totalAbnormalDays || 0}</span>
                      </td>
                    </motion.tr>
                  ))}
                  {mode === 'detail' && detailData.map((item, i) => (
                    <motion.tr key={`${item.userId}-${item.clockInDate}-${i}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.015, 0.4) }}
                      className="group bg-transparent hover:bg-white/50 dark:hover:bg-gray-700/50 cursor-pointer transition-all duration-200 border-b border-gray-100/30 dark:border-gray-700/20"
                    >
                      <td className="px-4 py-3.5 text-center font-mono text-xs font-light tracking-wide text-gray-600 dark:text-gray-300">{formatDate(item.clockInDate)}</td>
                      <td className="px-4 py-3.5 text-center font-light tracking-wide text-gray-800 dark:text-gray-100">{item.userName}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs font-light tracking-wide text-gray-600 dark:text-gray-300">{item.actualClockInTime || '-'}</td>
                      <td className="px-4 py-3.5 text-center"><span className="px-2 py-0.5 rounded-full text-xs font-light bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">{item.abnormalStatus || '-'}</span></td>
                      <td className="px-4 py-3.5 text-center"><span className="px-2 py-0.5 rounded-full text-xs font-light bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">{item.totalAbnormalMinutes || 0} 分钟</span></td>
                      <td className="px-4 py-3.5 text-left font-light tracking-wide text-gray-500 dark:text-gray-400 text-xs">{item.remarkSummary || '-'}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div ref={sentinelRef} className="h-4" />
            {loading && <div className="py-4 text-center"><div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-gray-700/50"><Loader2 className="w-4 h-4 animate-spin text-gray-500" /><span className="text-sm font-light text-gray-500">加载中...</span></div></div>}
            {!hasMore && summaryData.length > 0 && <div className="py-3 text-center text-xs font-light text-gray-400 dark:text-gray-500">— 没有更多数据了 —</div>}
            {summaryData.length === 0 && mode === 'summary' && <div className="flex flex-col items-center justify-center py-16"><div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center mb-4"><FileText className="w-8 h-8 text-gray-400" /></div><p className="text-sm font-light text-gray-400 dark:text-gray-500">暂无数据</p></div>}
          </>
        )}
      </Card>
    </div>
  )
}
