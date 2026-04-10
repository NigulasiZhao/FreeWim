import { useState, useCallback, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, ChevronLeft, ChevronRight, X, FileText, Loader2, MapPin } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { queryOvertimePlan } from '@/api/overtime'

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
}

const formatTimeRange = (start: string | undefined, end: string | undefined) => {
  if (!start || !end) return '-'
  try {
    const s = start.replace('T', ' ').trim()
    const e = end.replace('T', ' ').trim()
    const startDate = s.split(' ')[0]
    const endDate = e.split(' ')[0]
    const startTime = (s.split(' ')[1] || '00:00').substring(0, 5)
    const endTime = (e.split(' ')[1] || '00:00').substring(0, 5)
    if (startDate === endDate) {
      return `${startDate} ${startTime}-${endTime}`
    }
    return `${startDate} ${startTime} - ${endDate} ${endTime}`
  } catch {
    return '-'
  }
}

const formatDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const getStatusBadge = (status: string) => {
  if (status === '1') return <span className="px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400">通过</span>
  if (status === '0') return <span className="px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">拒绝</span>
  return <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400">待定</span>
}

export function OvertimeQueryPage() {
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<OvertimeItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(30)
  const [showModal, setShowModal] = useState(false)
  const [selectedItem, setSelectedItem] = useState<OvertimeItem | null>(null)

  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [orgName, setOrgName] = useState('管网产品组')
  const [applicant, setApplicant] = useState('')
  const [status, setStatus] = useState('')

  const initDates = () => {
    const end = new Date()
    const start = new Date()
    start.setDate(end.getDate() - 6)
    setEndDate(formatDate(end))
    setStartDate(formatDate(start))
  }

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await queryOvertimePlan({
        index: page,
        size: pageSize,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        departmentName: orgName || undefined,
        applicantName: applicant || undefined,
        status: status || undefined
      })
      const rows = (res as unknown as { rows: OvertimeItem[] }).rows || []
      const totalNum = (res as unknown as { total: number }).total || 0
      setData(rows)
      setTotal(totalNum)
    } catch (error) {
      console.error('Failed to fetch:', error)
      setData([])
    } finally {
      setLoading(false)
    }
  }, [page, pageSize, startDate, endDate, orgName, applicant, status])

  useEffect(() => {
    initDates()
  }, [])

  useEffect(() => {
    if (startDate && endDate) {
      fetchData()
    }
  }, [page])

  const handleSearch = () => {
    setPage(1)
    fetchData()
  }

  const totalPages = Math.ceil(total / pageSize)

  const openDetail = (item: OvertimeItem) => {
    setSelectedItem(item)
    setShowModal(true)
  }

  return (
    <div className="space-y-4 px-24 py-4">
      {/* 筛选条件 */}
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">日期</span>
            <Input
              type="date"
              value={startDate}
              onChange={e => setStartDate(e.target.value)}
              className="w-36 h-8 dark:bg-gray-700 dark:border-gray-600"
            />
            <span className="text-sm text-muted-foreground">至</span>
            <Input
              type="date"
              value={endDate}
              onChange={e => setEndDate(e.target.value)}
              className="w-36 h-8 dark:bg-gray-700 dark:border-gray-600"
            />
          </div>

          <Input
            placeholder="部门"
            value={orgName}
            onChange={e => setOrgName(e.target.value)}
            className="w-36 h-8 dark:bg-gray-700 dark:border-gray-600"
          />

          <Input
            placeholder="申请人"
            value={applicant}
            onChange={e => setApplicant(e.target.value)}
            className="w-32 h-8 dark:bg-gray-700 dark:border-gray-600"
          />

          <select
            value={status}
            onChange={e => setStatus(e.target.value)}
            className="h-8 px-3 rounded-md border border-input bg-background dark:bg-gray-700 dark:border-gray-600 text-sm"
          >
            <option value="">所有状态</option>
            <optgroup label="计划状态">
              <option value="plan_is_pass:1">计划已通过</option>
              <option value="plan_is_pass:0">计划已拒绝</option>
            </optgroup>
            <optgroup label="实际状态">
              <option value="is_pass:1">实际已通过</option>
              <option value="is_pass:0">实际已拒绝</option>
            </optgroup>
          </select>

          <Button onClick={handleSearch} size="sm" disabled={loading}>
            <Search className="w-3 h-3 mr-1" />
            查询
          </Button>
        </div>
      </Card>

      {/* 数据表格 */}
      <Card className="overflow-hidden dark:bg-gray-800/50">
        {loading && data.length === 0 ? (
          <div className="flex items-center justify-center py-16">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground dark:text-gray-400">正在加载数据...</p>
            </div>
          </div>
        ) : data.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <FileText className="w-12 h-12 mb-4 opacity-50 text-muted-foreground" />
            <p className="text-sm text-muted-foreground dark:text-gray-400">暂无数据</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 dark:bg-gray-900/50 border-b border-border/20 dark:border-gray-700">
                  <tr>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">申请人</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">部门</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">工单号</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">类型/地点</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">计划时间</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">计划(h)</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">实际时间</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">实际(h)</th>
                    <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">状态</th>
                    <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">审批人</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/10 dark:divide-gray-700/50">
                  {data.map((item, index) => (
                    <motion.tr
                      key={`${item.order_no}-${index}`}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.015 }}
                      onClick={() => openDetail(item)}
                      className="hover:bg-muted/30 dark:hover:bg-gray-700/30 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-medium text-foreground dark:text-white">{item.user_id$$text || '-'}</td>
                      <td className="px-4 py-3 text-muted-foreground dark:text-gray-400">{item.org_id$$text || '-'}</td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{item.order_no || '-'}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground dark:text-white">{item.work_overtime_type$$text || '-'}</div>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground dark:text-gray-400 mt-0.5">
                          <MapPin className="w-3 h-3" />
                          {item.position$$text || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{formatTimeRange(item.plan_start_time, item.plan_end_time)}</td>
                      <td className="px-4 py-3 text-center">
                        <span className="font-mono font-bold">{item.plan_work_overtime_hour || 0}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs">{formatTimeRange(item.start_time, item.end_time)}</td>
                      <td className="px-4 py-3 text-center">
                        {item.work_overtime_hour ? (
                          <div>
                            <span className="font-mono font-bold text-purple-600 dark:text-purple-400">{item.work_overtime_hour}</span>
                            {item.work_overtime_hour_sub > 0 && (
                              <div className="text-xs text-red-500 mt-0.5">减{item.work_overtime_hour_sub}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-center gap-1">
                          <div className="flex items-center gap-1">
                            <span className="text-xs text-muted-foreground">计划</span>
                            {getStatusBadge(item.plan_is_pass)}
                          </div>
                          {item.start_time && (
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-muted-foreground">实际</span>
                              {item.is_pass ? getStatusBadge(item.is_pass) : <span className="px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400">审批中</span>}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground dark:text-gray-400">{item.approval_user_id$$text || '-'}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 分页 */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-4 py-4 border-t border-border/20 dark:border-gray-700">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page <= 1}
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-sm text-muted-foreground dark:text-gray-400">
                  第 <span className="font-medium">{page}</span> 页，共 <span className="font-medium">{totalPages}</span> 页
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            )}
          </>
        )}
      </Card>

      {/* 详情弹窗 */}
      <AnimatePresence>
        {showModal && selectedItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-gray-800 rounded-xl shadow-lg w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
                <div>
                  <h2 className="text-xl font-bold text-foreground dark:text-white">{selectedItem.user_id$$text} - 加班申请详情</h2>
                  <p className="text-sm text-muted-foreground dark:text-gray-400 mt-1">
                    {selectedItem.org_id$$text} · {selectedItem.work_overtime_type$$text}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowModal(false)}
                  className="w-9 h-9 p-0 rounded-full"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              <div className="flex-1 overflow-y-auto p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* 计划信息 */}
                  <div className="bg-muted/30 dark:bg-gray-900/50 rounded-xl p-5">
                    <h3 className="text-sm font-semibold text-foreground dark:text-white mb-4 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-blue-500" />
                      计划信息
                    </h3>
                    <div className="space-y-3">
                      <div className="flex justify-between py-2 border-b border-gray-200 dark:border-gray-700">
                        <span className="text-sm text-muted-foreground">时间范围</span>
                        <span className="font-mono text-sm">{formatTimeRange(selectedItem.plan_start_time, selectedItem.plan_end_time)}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-gray-200 dark:border-gray-700">
                        <span className="text-sm text-muted-foreground">计划时长</span>
                        <span className="font-mono text-sm">{selectedItem.plan_work_overtime_hour || 0} 小时</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-gray-200 dark:border-gray-700">
                        <span className="text-sm text-muted-foreground">加班事由</span>
                        <span className="text-sm">{selectedItem.subject_matter || '无'}</span>
                      </div>
                      {selectedItem.plan_approval_opinion && (
                        <div className="flex justify-between py-2 border-b border-gray-200 dark:border-gray-700">
                          <span className="text-sm text-muted-foreground">审批意见</span>
                          <span className="text-sm text-blue-600 dark:text-blue-400">{selectedItem.plan_approval_opinion}</span>
                        </div>
                      )}
                      <div className="flex justify-between py-2">
                        <span className="text-sm text-muted-foreground">审批状态</span>
                        {getStatusBadge(selectedItem.plan_is_pass)}
                      </div>
                    </div>
                  </div>

                  {/* 实际执行 */}
                  <div className="bg-muted/30 dark:bg-gray-900/50 rounded-xl p-5">
                    <h3 className="text-sm font-semibold text-foreground dark:text-white mb-4 flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-purple-500" />
                      实际执行
                    </h3>
                    {selectedItem.start_time ? (
                      <div className="space-y-3">
                        <div className="flex justify-between py-2 border-b border-gray-200 dark:border-gray-700">
                          <span className="text-sm text-muted-foreground">实际时间</span>
                          <span className="font-mono text-sm">{formatTimeRange(selectedItem.start_time, selectedItem.end_time)}</span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-gray-200 dark:border-gray-700">
                          <span className="text-sm text-muted-foreground">实际时长</span>
                          <span className="font-mono text-sm text-purple-600 dark:text-purple-400">
                            {selectedItem.work_overtime_hour || 0} 小时
                            {selectedItem.work_overtime_hour_sub > 0 && <span className="text-red-500 text-xs ml-1">(核减 {selectedItem.work_overtime_hour_sub}h)</span>}
                          </span>
                        </div>
                        <div className="flex justify-between py-2 border-b border-gray-200 dark:border-gray-700">
                          <span className="text-sm text-muted-foreground">工作内容</span>
                          <span className="text-sm">{selectedItem.real_subject_matter || '无'}</span>
                        </div>
                        {selectedItem.approval_opinion && (
                          <div className="flex justify-between py-2 border-b border-gray-200 dark:border-gray-700">
                            <span className="text-sm text-muted-foreground">审批意见</span>
                            <span className="text-sm text-blue-600 dark:text-blue-400">{selectedItem.approval_opinion}</span>
                          </div>
                        )}
                        {selectedItem.is_pass && (
                          <div className="flex justify-between py-2">
                            <span className="text-sm text-muted-foreground">审批状态</span>
                            {getStatusBadge(selectedItem.is_pass)}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
                        <span className="text-4xl opacity-30 mb-2">⏰</span>
                        <p className="text-sm">尚未填报实际加班</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
