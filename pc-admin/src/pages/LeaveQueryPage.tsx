import React, { useState, useCallback, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, X, FileText, Loader2 } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { queryLeaveApply } from '@/api/leave'

interface LeaveItem {
  user_name: string
  org_name: string
  sn: string
  leave_type$$text: string
  leave_start_time: string
  leave_end_time: string
  leave_hours: number
  tx_time: number
  hddev_proc_status: string
  job: string
  leave_reason: string
}

const formatTime = (start: string | undefined, end: string | undefined) => {
  if (!start || !end) return '-'
  try {
    const getDateTime = (s: string) => {
      const [date, time] = s.replace('T', ' ').trim().split(' ')
      return { date, time: (time || '00:00').substring(0, 5) }
    }
    const sd = getDateTime(start), ed = getDateTime(end)
    if (sd.date === ed.date) {
      return (
        <>
          <div className="text-xs text-gray-600">{sd.date.slice(5)}</div>
          <div className="text-xs text-gray-600">{sd.time} - {ed.time}</div>
        </>
      )
    }
    return (
      <>
        <div className="text-xs text-gray-600">{sd.date.slice(5)} {sd.time}</div>
        <div className="text-xs text-gray-600">{ed.date.slice(5)} {ed.time}</div>
      </>
    )
  } catch {
    return '-'
  }
}

const StatusBadge = ({ status }: { status: string }) => {
  const map: Record<string, { text: string; cls: string }> = {
    'APPROVED': { text: '已通过', cls: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' },
    'COMPLETED': { text: '已完成', cls: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' },
    'REJECTED': { text: '已拒绝', cls: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' },
    'PROCESS': { text: '审批中', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
    'DRAFT': { text: '草稿', cls: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400' },
    'CANCELED': { text: '已取消', cls: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400' },
  }
  const cfg = map[status] || { text: status || '未知', cls: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400' }
  return <span className={`px-2 py-0.5 rounded-full text-xs ${cfg.cls}`}>{cfg.text}</span>
}

const DetailModal = ({ item, onClose }: { item: LeaveItem; onClose: () => void }) => (
  <motion.div
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    onClick={onClose}
  >
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
      transition={{ type: 'spring', damping: 25, stiffness: 300 }}
      className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-hidden flex flex-col border border-gray-200/50 dark:border-gray-700/50"
      onClick={e => e.stopPropagation()}
    >
      <div className="relative px-6 py-5 bg-gradient-to-r from-green-500/10 via-teal-500/10 to-green-500/10 dark:from-green-400/10 dark:via-teal-400/10 dark:to-green-400/10 border-b border-gray-200/50 dark:border-gray-700/50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-500 to-teal-500 flex items-center justify-center shadow-lg">
              <span className="text-white text-lg font-medium">{item.user_name?.charAt(0) || '-'}</span>
            </div>
            <div>
              <h2 className="text-lg text-gray-800 dark:text-gray-100">{item.user_name} - 调休申请详情</h2>
              <p className="text-sm font-light text-gray-500 dark:text-gray-400">{item.org_name} · {item.job || '-'}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} className="w-8 h-8 p-0 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700"><X className="w-4 h-4" /></Button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-lg mx-auto">
          <InfoCard title="申请信息" color="green" icon="📝" items={[
            ['工单号', item.sn || '-'],
            ['类型', item.leave_type$$text || '-'],
            ['时间范围', formatTime(item.leave_start_time, item.leave_end_time)],
            ['时长', `${item.leave_hours || 0} 小时`],
            ['剩余调休', `${item.tx_time || 0} 小时`],
            ['事由', item.leave_reason || '无'],
          ]} status={item.hddev_proc_status} />
        </div>
      </div>
    </motion.div>
  </motion.div>
)

const InfoCard = ({ title, color: _color, icon, items, status }: { title: string; color: string; icon: string; items: [string, React.ReactNode][]; status?: string }) => (
  <div className="bg-gradient-to-br from-gray-50 to-white dark:from-gray-800 dark:to-gray-800/50 rounded-xl p-5 border border-gray-200/50 dark:border-gray-700/30 shadow-sm">
    <h3 className="text-sm text-gray-600 dark:text-gray-300 mb-4 flex items-center gap-2">
      <span>{icon}</span>{title}
    </h3>
    <div className="space-y-3">
      {items.map(([label, value], i) => (
        <div key={i} className="space-y-1">
          <span className="text-xs font-light text-gray-400 dark:text-gray-500">{label}</span>
          <span className={`block text-sm text-gray-700 dark:text-gray-200`}>{value}</span>
        </div>
      ))}
      {status && (
        <div className="space-y-1">
          <span className="text-xs font-light text-gray-400 dark:text-gray-500">审批状态</span>
          <div><StatusBadge status={status} /></div>
        </div>
      )}
    </div>
  </div>
)

export function LeaveQueryPage() {
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [data, setData] = useState<LeaveItem[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [selectedItem, setSelectedItem] = useState<LeaveItem | null>(null)
  const [dateRange, setDateRange] = useState<RangeValue | null>(null)
  const [orgName, setOrgName] = useState('管网产品组')
  const [applicant, setApplicant] = useState('')
  const [status, setStatus] = useState('')
  const rows = 30

  const sentinelRef = useRef<HTMLDivElement>(null)
  const dateRangeRef = useRef(dateRange)
  dateRangeRef.current = dateRange

  const fetchData = useCallback(async (isReset: boolean) => {
    if (loading && !isReset) return
    setLoading(true)
    const currentPage = isReset ? 1 : page
    const range = dateRangeRef.current
    const fmt = (d: Date | null | undefined) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''

    try {
      const res = await queryLeaveApply({
        index: currentPage, size: rows,
        startDate: fmt(range?.start), endDate: fmt(range?.end),
        departmentName: orgName || undefined, applicantName: applicant || undefined, status: status || undefined
      }) as unknown as { rows: LeaveItem[] }
      const list = res.rows || []
      setData(isReset ? list : prev => [...prev, ...list])
      isReset ? setPage(2) : setPage(p => p + 1)
      setHasMore(list.length >= rows)
      setLoaded(true)
    } catch (e) {
      console.error('Failed to fetch:', e)
      if (isReset) setData([])
    } finally {
      setLoading(false)
      setInitialLoading(false)
    }
  }, [page, orgName, applicant, status, loading])

  useEffect(() => {
    const end = new Date(), start = new Date()
    start.setDate(end.getDate() - 7)
    end.setDate(end.getDate() + 7)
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
  }, [hasMore, initialLoading, fetchData])

  const handleSearch = () => { setPage(1); setHasMore(true); setInitialLoading(true); fetchData(true) }

  return (
    <div className="space-y-4 px-24 py-4">
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <Calendar value={dateRange} onChange={setDateRange} />
          <Input placeholder="部门" value={orgName} onChange={e => setOrgName(e.target.value)} className="w-36 h-8 dark:bg-gray-700 dark:border-gray-600" />
          <Input placeholder="申请人" value={applicant} onChange={e => setApplicant(e.target.value)} className="w-32 h-8 dark:bg-gray-700 dark:border-gray-600" />
          <select value={status} onChange={e => setStatus(e.target.value)} className="h-8 px-3 rounded-md border border-input bg-background dark:bg-gray-700 dark:border-gray-600 text-sm">
            <option value="">所有状态</option>
            <option value="DRAFT">草稿</option>
            <option value="PROCESS">审批中</option>
            <option value="APPROVED">已通过</option>
            <option value="COMPLETED">已完成</option>
            <option value="REJECTED">已拒绝</option>
            <option value="CANCELED">已取消</option>
          </select>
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
                  <tr className="bg-gradient-to-r from-blue-100 to-purple-100/50 dark:from-gray-700/50 dark:to-purple-900/50 border-b border-blue-200/30 dark:border-purple-800/30">
                    {['申请人', '部门', '工单号', '类型', '时间范围', '时长(h)', '剩余调休(h)', '状态', '岗位'].map(h => (
                      <th key={h} className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase bg-transparent">{h}</th>
                    ))}</tr>
                </thead>
                <tbody>
                  {data.map((item, i) => (
                    <motion.tr key={`${item.sn}-${i}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.015, 0.4) }}
                      onClick={() => { setSelectedItem(item); setShowModal(true) }}
                      className="group bg-transparent hover:bg-gradient-to-r hover:from-blue-50/80 hover:to-purple-50/80 dark:hover:from-blue-900/20 dark:hover:to-purple-900/20 cursor-pointer transition-all duration-200 border-b border-blue-100/20 dark:border-gray-700/20"
                    >
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-green-500 to-teal-500 text-white text-xs font-medium shadow-sm">{item.user_name?.charAt(0) || '-'}</span>
                        <span className="ml-2 font-medium text-gray-900 dark:text-white">{item.user_name || '-'}</span>
                      </td>
                      <td className="px-4 py-3.5 text-center text-muted-foreground dark:text-gray-400">{item.org_name || '-'}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-block px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-700 font-mono text-xs text-gray-600 dark:text-gray-300">{item.sn || '-'}</span>
                      </td>
                      <td className="px-4 py-3.5 text-center text-gray-900 dark:text-white">{item.leave_type$$text || '-'}</td>
                      <td className="px-4 py-3.5 text-center">{formatTime(item.leave_start_time, item.leave_end_time)}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-block min-w-[2rem] px-2 py-1 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-mono text-sm">{item.leave_hours || 0}</span>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-block min-w-[2rem] px-2 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 font-mono text-sm">{item.tx_time || 0}</span>
                      </td>
                      <td className="px-4 py-3.5 text-center"><StatusBadge status={item.hddev_proc_status} /></td>
                      <td className="px-4 py-3.5 text-center text-muted-foreground dark:text-gray-400">{item.job || '-'}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div ref={sentinelRef} className="h-4" />
            {loading && <div className="py-4 text-center"><div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-gray-700/50"><Loader2 className="w-4 h-4 animate-spin text-gray-500" /><span className="text-sm font-light text-gray-500">加载中...</span></div></div>}
            {!hasMore && data.length > 0 && <div className="py-3 text-center text-xs font-light text-gray-400 dark:text-gray-500">— 没有更多数据了 —</div>}
            {loaded && !loading && data.length === 0 && <div className="flex flex-col items-center justify-center py-16"><div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center mb-4"><FileText className="w-8 h-8 text-gray-400" /></div><p className="text-sm font-light text-gray-400 dark:text-gray-500">暂无数据</p></div>}
          </>
        )}
      </Card>

      <AnimatePresence>{showModal && selectedItem && <DetailModal item={selectedItem} onClose={() => setShowModal(false)} />}</AnimatePresence>
    </div>
  )
}
