import React, { useState, useCallback, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, X, FileText, Loader2, MapPin } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { queryOvertimePlan, getBpmInstanceDetail, getBpmInstanceHistory } from '@/api/overtime'

interface BpmHistoryItem {
  activityName?: string
  activityType?: string
  assignee?: string
  endTime?: string
  comment?: string
  result?: string
  duration?: number
}

interface OvertimeItem {
  user_id$$text: string
  org_id$$text: string
  order_no: string
  work_overtime_type$$text: string
  position$$text: string
  plan_start_time: string
  plan_end_time: string
  plan_work_overtime_hour: number
  start_time?: string
  end_time?: string
  work_overtime_hour?: number
  work_overtime_hour_sub?: number
  plan_is_pass: string
  is_pass?: string
  subject_matter?: string
  real_subject_matter?: string
  approval_user_id$$text: string
  plan_approval_opinion?: string
  approval_opinion?: string
  contract_id?: string
  contract_unit?: string
  project_name?: string
  remark?: string
  hddev_business_key?: string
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

const formatDateTime = (s: string | undefined) => {
  if (!s) return '-'
  try {
    const date = new Date(s)
    return date.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return s
  }
}

const StatusBadge = ({ status }: { status: string }) => {
  const cls = status === '1' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
    : status === '0' ? 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
    : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
  const text = status === '1' ? '通过' : status === '0' ? '拒绝' : '待定'
  return <span className={`px-2 py-0.5 rounded text-xs ${cls}`}>{text}</span>
}

const formatDuration = (ms: number | undefined) => {
  if (!ms) return ''
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s}秒`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}分钟`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}小时${m % 60 > 0 ? (m % 60) + '分钟' : ''}`
  const d = Math.floor(h / 24)
  return `${d}天${h % 24 > 0 ? (h % 24) + '小时' : ''}`
}

const DetailModal = ({ item, onClose }: { item: OvertimeItem; onClose: () => void }) => {
  const [bpmLoading, setBpmLoading] = useState(false)
  const [bpmError, setBpmError] = useState('')
  const [historyList, setHistoryList] = useState<BpmHistoryItem[]>([])

  useEffect(() => {
    if (!item.hddev_business_key) return
    let cancelled = false
    setBpmLoading(true)
    setBpmError('')

    getBpmInstanceDetail(item.hddev_business_key!)
      .then((res: any) => {
        if (cancelled) return
        const row = res?.[0] as any
        if (!row) return null

        const vars = row.variables
        const formHtmlId = vars?.$$formHtmlId?.value

        if (formHtmlId && row?.id) {
          return getBpmInstanceHistory(row.id, formHtmlId)
        }
        return null
      })
      .then((historyRes: any) => {
        if (cancelled) return
        if (historyRes) {
          const list: BpmHistoryItem[] = historyRes.map((item: any) => {
            const isUserTask = item.task?.activityType === 'userTask'
            const assignee = isUserTask
              ? (item.task?.assignee ? item.variables?.complete_nm : item.variables?.approval_user_id$$text)
              : item.variables?.creator_nm
            const result = isUserTask
              ? (item.variables?.plan_is_pass === '1' ? '通过' : item.variables?.is_pass === '1' ? '通过' : '待审批')
              : '提交'
            return {
              activityName: item.task?.activityName,
              activityType: item.task?.activityType,
              assignee,
              endTime: item.task?.endDate,
              comment: item.variables?.approval_opinion || item.variables?.plan_approval_opinion || '',
              result,
              duration: item.task?.durationInMillis
            }
          })
          setHistoryList(list)
        }
      })
      .catch(err => {
        if (!cancelled) setBpmError('加载审批记录失败')
        console.error('BPM load error:', err)
      })
      .finally(() => {
        if (!cancelled) setBpmLoading(false)
      })

    return () => { cancelled = true }
  }, [item.hddev_business_key])

  return (
  <motion.div
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
    onClick={onClose}
  >
    <motion.div
      initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
      transition={{ type: 'spring', damping: 25, stiffness: 300 }}
      className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col border border-gray-200/50 dark:border-gray-700/50"
      onClick={e => e.stopPropagation()}
    >
      <div className="relative px-6 py-5 bg-gradient-to-r from-blue-500/10 via-purple-500/10 to-blue-500/10 dark:from-blue-400/10 dark:via-purple-400/10 dark:to-blue-400/10 border-b border-gray-200/50 dark:border-gray-700/50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center shadow-lg">
              <span className="text-white text-lg font-medium">{item.user_id$$text?.charAt(0) || '-'}</span>
            </div>
            <div>
              <h2 className="text-lg text-gray-800 dark:text-gray-100">{item.user_id$$text} - 加班申请详情</h2>
              <p className="text-sm font-light text-gray-500 dark:text-gray-400">{item.org_id$$text} · {item.work_overtime_type$$text}</p>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} className="w-8 h-8 p-0 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700"><X className="w-4 h-4" /></Button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="md:col-span-1">
            <div className="bg-gradient-to-br from-gray-50 to-white dark:from-gray-800 dark:to-gray-800/50 rounded-xl p-5 border border-gray-200/50 dark:border-gray-700/30 shadow-sm sticky top-0">
              <h3 className="text-sm text-gray-600 dark:text-gray-300 mb-4 flex items-center gap-2">
                <span>🔄</span>审批流程
              </h3>
              {bpmLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-primary mr-2" />
                  <span className="text-sm text-gray-500">加载审批记录...</span>
                </div>
              ) : bpmError ? (
                <div className="flex items-center justify-center py-8 text-red-500 text-sm">{bpmError}</div>
              ) : historyList.length > 0 ? (
                <div className="relative">
                  <div className="absolute left-4 top-3 bottom-3 w-0.5 bg-gradient-to-b from-blue-500 via-purple-500 to-green-500" />
                  <div className="space-y-4">
                    {historyList.filter(r => r.activityName && r.activityType !== 'exclusiveGateway').map((record, idx) => (
                      <div key={idx} className="relative flex items-start gap-4 pl-10">
                        <div className={`absolute left-2.5 w-3 h-3 rounded-full border-2 border-white dark:border-gray-800 ${
                          idx === 0 ? 'bg-green-500' :
                          idx === historyList.length - 1 ? 'bg-blue-500' : 'bg-purple-500'
                        }`} />
                        <div className="flex-1 pb-4">
                          <div className="flex items-center justify-between">
                            <span className="font-medium text-gray-800 dark:text-gray-100">{record.activityName || '(未知节点)'}</span>
                            <span className={`text-xs px-2 py-0.5 rounded-full ${
                              record.result === '通过' ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : record.result === '待审批' ? 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                            }`}>{record.result || '待审批'}</span>
                          </div>
                          {record.assignee && (
                            <div className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                              {record.assignee}
                            </div>
                          )}
                          {record.comment && (
                            <div className="mt-1 p-2 bg-gray-50 dark:bg-gray-700/50 rounded text-sm text-gray-600 dark:text-gray-300">
                              {record.comment}
                            </div>
                          )}
                          <div className="flex items-center gap-3 text-xs text-gray-400 mt-1">
                            <span>{formatDateTime(record.endTime)}</span>
                            {record.duration && record.activityType === 'userTask' && <span>处理时长: {formatDuration(record.duration)}</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8">
                  <div className="w-12 h-12 rounded-xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center mb-3">📋</div>
                  <p className="text-sm font-light text-gray-400 dark:text-gray-500">暂无审批记录</p>
                </div>
              )}
            </div>
          </div>

          <div className="md:col-span-2 space-y-5">
          <InfoCard title="计划信息" color="blue" icon="📋" items={[
            ['时间范围', formatTime(item.plan_start_time, item.plan_end_time)],
            ['计划时长', `${item.plan_work_overtime_hour || 0} 小时`],
            ['加班事由', item.subject_matter || '无'],
            ...(item.contract_id ? [['合同ID', item.contract_id] as [string, string]] : []),
            ...(item.contract_unit ? [['合同单位', item.contract_unit] as [string, string]] : []),
            ...(item.project_name ? [['项目名称', item.project_name] as [string, string]] : []),
            ...(item.remark ? [['备注', item.remark] as [string, string]] : []),
            ...(item.plan_approval_opinion ? [['审批意见', item.plan_approval_opinion] as [string, string]] : []),
          ]} status={item.plan_is_pass} />
          <InfoCard title="实际执行" color="purple" icon="⏱️" items={item.start_time ? [
            ['实际时间', formatTime(item.start_time, item.end_time)],
            ['实际时长', `${item.work_overtime_hour || 0} 小时${(item.work_overtime_hour_sub ?? 0) > 0 ? ` (核减 ${item.work_overtime_hour_sub}h)` : ''}`],
            ['工作内容', item.real_subject_matter || '无'],
            ...(item.approval_opinion ? [['审批意见', item.approval_opinion] as [string, string]] : []),
          ] : []} status={item.is_pass} empty={!item.start_time} />
          </div>
        </div>
      </div>
    </motion.div>
  </motion.div>
)
}

const InfoCard = ({ title, color: _color, icon, items, status, empty }: { title: string; color: 'blue' | 'purple'; icon: string; items: [string, React.ReactNode][]; status?: string; empty?: boolean }) => (
  <div className="bg-gradient-to-br from-gray-50 to-white dark:from-gray-800 dark:to-gray-800/50 rounded-xl p-5 border border-gray-200/50 dark:border-gray-700/30 shadow-sm">
    <h3 className="text-sm text-gray-600 dark:text-gray-300 mb-4 flex items-center gap-2">
      <span>{icon}</span>{title}
    </h3>
    {empty ? (
      <div className="flex flex-col items-center justify-center py-8">
        <div className="w-12 h-12 rounded-xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center mb-3">⏰</div>
        <p className="text-sm font-light text-gray-400 dark:text-gray-500">尚未填报实际加班</p>
      </div>
    ) : (
      <div className="space-y-3">
        {items.map(([label, value], i) => (
          <div key={i} className="space-y-1">
            <span className="text-xs font-light text-gray-400 dark:text-gray-500">{label}</span>
            <span className={`block text-sm ${label === '审批意见' ? 'text-blue-500 dark:text-blue-400' : 'text-gray-700 dark:text-gray-200'}`}>{value}</span>
          </div>
        ))}
        {status && (
          <div className="space-y-1">
            <span className="text-xs font-light text-gray-400 dark:text-gray-500">审批状态</span>
            <div><StatusBadge status={status} /></div>
          </div>
        )}
      </div>
    )}
  </div>
)

export function OvertimeQueryPage() {
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [data, setData] = useState<OvertimeItem[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [selectedItem, setSelectedItem] = useState<OvertimeItem | null>(null)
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
      const res = await queryOvertimePlan({
        index: currentPage, size: rows,
        startDate: fmt(range?.start), endDate: fmt(range?.end),
        departmentName: orgName || undefined, applicantName: applicant || undefined, status: status || undefined
      }) as unknown as { rows: OvertimeItem[] }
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
    start.setDate(end.getDate() - 6)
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
            <optgroup label="计划状态"><option value="plan_is_pass:1">计划已通过</option><option value="plan_is_pass:0">计划已拒绝</option></optgroup>
            <optgroup label="实际状态"><option value="is_pass:1">实际已通过</option><option value="is_pass:0">实际已拒绝</option></optgroup>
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
                    {['申请人', '部门', '工单号', '类型/地点', '计划时间', '计划(h)', '实际时间', '实际(h)', '状态', '审批人'].map(h => (
                      <th key={h} className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase bg-transparent">{h}</th>
                    ))}</tr>
                </thead>
                <tbody>
                  {data.map((item, i) => (
                    <motion.tr key={`${item.order_no}-${i}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.015, 0.4) }}
                      onClick={() => { setSelectedItem(item); setShowModal(true) }}
                      className="group bg-transparent hover:bg-white/50 dark:hover:bg-gray-700/50 cursor-pointer transition-all duration-200 border-b border-gray-100/30 dark:border-gray-700/20"
                    >
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-blue-600 text-white text-xs font-medium shadow-sm">{item.user_id$$text?.charAt(0) || '-'}</span>
                        <span className="ml-2 font-medium text-gray-900 dark:text-white">{item.user_id$$text || '-'}</span>
                      </td>
                      <td className="px-4 py-3.5 text-center text-muted-foreground dark:text-gray-400">{item.org_id$$text || '-'}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-block px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-700 font-mono text-xs text-gray-600 dark:text-gray-300">{item.order_no || '-'}</span>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <div className="text-gray-900 dark:text-white">{item.work_overtime_type$$text || '-'}</div>
                        <div className="flex items-center justify-center gap-1 text-xs text-muted-foreground dark:text-gray-500 mt-0.5"><MapPin className="w-3 h-3" />{item.position$$text || '-'}</div>
                      </td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs text-gray-600 dark:text-gray-300">{formatTime(item.plan_start_time, item.plan_end_time)}</td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-block min-w-[2rem] px-2 py-1 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-mono text-sm">{item.plan_work_overtime_hour || 0}</span>
                      </td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs text-gray-600 dark:text-gray-300">{formatTime(item.start_time, item.end_time)}</td>
                      <td className="px-4 py-3.5 text-center">
                        {item.work_overtime_hour ? (
                          <div>
                            <span className="inline-block min-w-[2rem] px-2 py-1 rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 font-mono text-sm">{item.work_overtime_hour}</span>
                            {(item.work_overtime_hour_sub ?? 0) > 0 && <div className="text-xs text-red-500 mt-0.5">减{item.work_overtime_hour_sub}</div>}
                          </div>
                        ) : <span className="text-gray-300 dark:text-gray-600">-</span>}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <div className="flex flex-col items-center gap-1.5">
                          <StatusBadge status={item.plan_is_pass} />
                          {item.start_time && (item.is_pass ? <StatusBadge status={item.is_pass} /> : <span className="px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400">审批中</span>)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center text-muted-foreground dark:text-gray-400">{item.approval_user_id$$text || '-'}</td>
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
