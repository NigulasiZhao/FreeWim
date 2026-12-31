import React, { useState, useCallback, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, X, FileText, Loader2, Save, RefreshCw } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/radix-switch'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { toast, confirmDialog } from '@/components/ui/feedback'
import DataTable, { type DataTableColumn } from '@/components/ui/data-table'
import { restoreOverTimeWork } from '@/api/overtime'
import {
  queryOvertimeApplyGroups,
  updateIsPriority,
  updateWorkContent,
  updateTaskContent,
  syncZentaoTasks,
  getOvertimeSubmitMode,
  applyOvertimeWork,
  withdrawOvertimeWork,
  type ZentaoTaskApplyItem,
  type ZentaoTaskApplyGroup,
} from '@/api/zentao'

// ============================================================
// 按开始日期分组的任务组（外层汇总行，来自服务端聚合接口）
// ============================================================
type TaskGroup = ZentaoTaskApplyGroup

// 状态药丸样式：与 table.txt 组件 demo 的 StatusPill 完全一致
const TONE_STYLE = {
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-400/10 dark:text-emerald-300 dark:ring-emerald-300/20',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-400/10 dark:text-amber-300 dark:ring-amber-300/25',
  rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-400/10 dark:text-rose-300 dark:ring-rose-300/25',
  neutral: 'bg-neutral-100 text-neutral-600 ring-neutral-500/20 dark:bg-neutral-100/10 dark:text-neutral-300 dark:ring-white/15',
} as const

type Tone = keyof typeof TONE_STYLE

const Pill = ({ tone, children, title }: { tone: Tone; children: React.ReactNode; title?: string }) => (
  <span
    title={title}
    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONE_STYLE[tone]}`}
  >
    <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
    {children}
  </span>
)

const PriorityBadge = ({ value }: { value: number | null }) => {
  if (value === 1) return <Pill tone="rose">优先</Pill>
  if (value === 2) return <Pill tone="emerald" title="当日多条任务中被算法按排序选用">已选用</Pill>
  return <Pill tone="neutral">常规</Pill>
}

const TaskStatusBadge = ({ status }: { status: string | null }) => {
  if (status === 'done') return <Pill tone="emerald">已完成</Pill>
  if (status === 'wait') return <Pill tone="amber">进行中</Pill>
  return <Pill tone="neutral">{status || '-'}</Pill>
}

const StatusBadge = ({ status }: { status: string | null }) => {
  if (status === '已申请') return <Pill tone="emerald">已申请</Pill>
  if (status === '已取消') return <Pill tone="amber">已取消</Pill>
  return <Pill tone="neutral">未申请</Pill>
}

const InfoItem = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="space-y-1">
    <span className="text-xs font-light text-gray-400 dark:text-gray-500">{label}</span>
    <span className="block text-sm text-gray-700 dark:text-gray-200 whitespace-pre-wrap break-words">{value || '-'}</span>
  </div>
)

const todayStr = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ============================================================
// 任务编辑弹窗（与原逻辑完全一致）
// ============================================================
const DetailModal = ({
  item,
  onClose,
  onSaved,
}: {
  item: ZentaoTaskApplyItem
  onClose: () => void
  onSaved: () => void
}) => {
  const [isPriority, setIsPriority] = useState(item.isPriority ?? 0)
  const [workContent, setWorkContent] = useState(item.workContent ?? '')
  const [target, setTarget] = useState(item.target ?? '')
  const [planFinishAct, setPlanFinishAct] = useState(item.planFinishAct ?? '')
  const [realJob, setRealJob] = useState(item.realJob ?? '')
  const [saving, setSaving] = useState(false)

  // 编辑锁定：开始日期早于今天 或 已申请加班，所有内容不可编辑
  const lockedByDate = !!item.estStarted && item.estStarted < todayStr()
  const lockedByApplied = item.applicationStatus === '已申请'
  const locked = lockedByDate || lockedByApplied
  const lockReasonText = lockedByApplied ? '已申请加班，所有内容不可修改' : lockedByDate ? '开始日期早于今天，所有内容不可修改' : ''
  const canEditWorkContent = !locked && !!item.zentaoTaskContractInfoId
  const priorityChanged = isPriority !== (item.isPriority ?? 0)
  const contentChanged = workContent !== (item.workContent ?? '')
  const taskContentChanged =
    target !== (item.target ?? '') ||
    planFinishAct !== (item.planFinishAct ?? '') ||
    realJob !== (item.realJob ?? '')
  const hasChange = !locked && (priorityChanged || taskContentChanged || (contentChanged && canEditWorkContent))

  const handleSave = async () => {
    if (!hasChange || saving) return
    setSaving(true)
    try {
      const tasks: Promise<{ success: boolean; message: string }>[] = []
      if (priorityChanged) {
        tasks.push(updateIsPriority({ id: item.id, isPriority }))
      }
      if (taskContentChanged) {
        tasks.push(updateTaskContent({ id: item.id, target, planFinishAct, realJob }))
      }
      if (contentChanged && canEditWorkContent && item.zentaoTaskContractInfoId) {
        tasks.push(updateWorkContent({ id: item.zentaoTaskContractInfoId, workContent }))
      }
      const results = await Promise.all(tasks)
      const failed = results.find(r => !r.success)
      if (failed) {
        toast.error(failed.message || '保存失败')
        return
      }
      onSaved()
    } catch (e) {
      toast.error('保存失败: ' + (e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[89vh] overflow-hidden flex flex-col border border-gray-200/50 dark:border-gray-700/50"
        onClick={e => e.stopPropagation()}
      >
        <div className="relative px-6 py-5 bg-gradient-to-r from-blue-500/10 via-purple-500/10 to-blue-500/10 dark:from-blue-400/10 dark:via-purple-400/10 dark:to-blue-400/10 border-b border-gray-200/50 dark:border-gray-700/50">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg text-gray-800 dark:text-gray-100 shrink-0">任务</h2>
            <div className="flex items-center gap-3 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-mono text-xs shrink-0">#{item.id}</span>
              <span className="text-sm text-gray-500 dark:text-gray-400 shrink-0">开始 {item.estStarted || '-'}</span>
              <span className="text-sm text-gray-500 dark:text-gray-400 shrink-0">结束 {item.deadline || '-'}</span>
              <Button variant="ghost" size="sm" onClick={onClose} className="w-8 h-8 p-0 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 shrink-0"><X className="w-4 h-4" /></Button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* 可编辑区域 */}
          <div className="bg-gradient-to-br from-gray-50 to-white dark:from-gray-800 dark:to-gray-800/50 rounded-xl p-5 border border-gray-200/50 dark:border-gray-700/30 shadow-sm">
            <h3 className="text-sm text-gray-600 dark:text-gray-300 mb-4 flex items-center gap-2">
              <span>✏️</span>可编辑信息
              {locked && (
                <span className="text-xs font-normal text-amber-600 dark:text-amber-400">{lockReasonText}</span>
              )}
            </h3>
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="text-xs font-light text-gray-400 dark:text-gray-500">优先申请加班（同一日期仅一条）</span>
                <Switch
                  checked={isPriority === 1}
                  disabled={item.isPriority === 2 || locked}
                  onCheckedChange={checked => setIsPriority(checked ? 1 : 0)}
                />
                <span className={`text-sm ${
                  isPriority === 1 ? 'text-red-600 dark:text-red-400 font-medium'
                  : isPriority === 2 ? 'text-blue-600 dark:text-blue-400 font-medium'
                  : 'text-gray-500 dark:text-gray-400'
                }`}>
                  {isPriority === 1 ? '优先' : isPriority === 2 ? '已选用' : '常规'}
                </span>
              </div>

              <div className="space-y-1">
                <span className="text-xs font-light text-gray-400 dark:text-gray-500">
                  工作内容
                  {!canEditWorkContent && (
                    <span className="ml-2 text-amber-600 dark:text-amber-400">
                      {locked ? `（${lockReasonText}）` : '（缺少项目信息，不可修改）'}
                    </span>
                  )}
                  {canEditWorkContent && item.applicationStatus === '已取消' && (
                    <span className="ml-2 text-gray-400 dark:text-gray-500">（已取消加班）</span>
                  )}
                </span>
                <textarea
                  value={workContent}
                  onChange={e => setWorkContent(e.target.value)}
                  disabled={!canEditWorkContent}
                  rows={4}
                  placeholder="请输入工作内容"
                  className="w-full px-3 py-2 rounded-md border border-input bg-background dark:bg-gray-700 dark:border-gray-600 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div className="space-y-1">
                <span className="text-xs font-light text-gray-400 dark:text-gray-500">衡量目标</span>
                <textarea
                  value={target}
                  onChange={e => setTarget(e.target.value)}
                  disabled={locked}
                  rows={3}
                  placeholder="请输入衡量目标"
                  className="w-full px-3 py-2 rounded-md border border-input bg-background dark:bg-gray-700 dark:border-gray-600 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div className="space-y-1">
                <span className="text-xs font-light text-gray-400 dark:text-gray-500">计划完成成果</span>
                <textarea
                  value={planFinishAct}
                  onChange={e => setPlanFinishAct(e.target.value)}
                  disabled={locked}
                  rows={3}
                  placeholder="请输入计划完成成果"
                  className="w-full px-3 py-2 rounded-md border border-input bg-background dark:bg-gray-700 dark:border-gray-600 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div className="space-y-1">
                <span className="text-xs font-light text-gray-400 dark:text-gray-500">实际从事工作与成果</span>
                <textarea
                  value={realJob}
                  onChange={e => setRealJob(e.target.value)}
                  disabled={locked}
                  rows={3}
                  placeholder="请输入实际从事工作与成果"
                  className="w-full px-3 py-2 rounded-md border border-input bg-background dark:bg-gray-700 dark:border-gray-600 text-sm disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* 任务信息（只读） */}
          <div className="bg-gradient-to-br from-gray-50 to-white dark:from-gray-800 dark:to-gray-800/50 rounded-xl p-5 border border-gray-200/50 dark:border-gray-700/30 shadow-sm space-y-4">
            <h3 className="text-sm text-gray-600 dark:text-gray-300 flex items-center gap-2">
              <span>📋</span>任务信息
            </h3>
            <div className="grid grid-cols-2 gap-4">
              <InfoItem label="预估工时" value={item.estimate ?? ''} />
              <InfoItem label="剩余工时" value={item.timeLeft ?? ''} />
              <InfoItem label="任务状态" value={<TaskStatusBadge status={item.taskStatus} />} />
              <InfoItem label="申请状态" value={<StatusBadge status={item.applicationStatus} />} />
            </div>
            <InfoItem label="任务名称" value={item.taskName ?? ''} />
            <InfoItem label="任务说明" value={item.taskDesc ?? ''} />
          </div>

          {/* 项目信息（只读） */}
          <div className="bg-gradient-to-br from-gray-50 to-white dark:from-gray-800 dark:to-gray-800/50 rounded-xl p-5 border border-gray-200/50 dark:border-gray-700/30 shadow-sm space-y-4">
            <h3 className="text-sm text-gray-600 dark:text-gray-300 flex items-center gap-2">
              <span>📂</span>项目信息
            </h3>
            <div className="space-y-4">
              <InfoItem label="合同 ID" value={item.contractId ?? ''} />
              <InfoItem label="合同单位" value={item.contractUnit ?? ''} />
              <InfoItem label="项目名称" value={item.projectName ?? ''} />
              <InfoItem label="客户 ID" value={item.cusId ?? ''} />
              <InfoItem label="PMS 项目名称" value={item.pmsProjectName ?? ''} />
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-gray-200/50 dark:border-gray-700/50 flex justify-end gap-3">
          <Button variant="outline" size="sm" onClick={onClose}>关闭</Button>
          <Button size="sm" onClick={handleSave} disabled={!hasChange || saving}>
            {saving ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Save className="w-3 h-3 mr-1" />}
            保存
          </Button>
        </div>
      </motion.div>
    </motion.div>
  )
}

// ============================================================
// 明细面板：任务列表（点击行打开编辑弹窗）
// ============================================================
const TaskDetailPanel = ({ group, onOpenTask }: { group: TaskGroup; onOpenTask: (task: ZentaoTaskApplyItem) => void }) => (
  <div className="overflow-x-auto rounded-xl border border-neutral-200/70 dark:border-neutral-700/50">
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-neutral-200/70 dark:border-neutral-700/50">
          {['禅道ID', '任务名称', '预估工时', '剩余工时', '任务状态', '截止日期', '优先', '合同ID', '合同单位', '项目名称'].map(h => (
            <th key={h} className="px-3 py-2.5 text-center text-[11px] font-medium text-neutral-500 dark:text-neutral-400">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {group.tasks.map(task => (
          <tr
            key={task.id}
            onClick={() => onOpenTask(task)}
            className="cursor-pointer transition-colors hover:bg-neutral-100/60 dark:hover:bg-neutral-800/40 border-b border-neutral-100 dark:border-neutral-700/30 last:border-b-0"
          >
            <td className="px-3 py-2.5 text-center tabular-nums">{task.id}</td>
            <td className="px-3 py-2.5">
              <span className="block max-w-[280px] truncate" title={task.taskName || ''}>
                {task.taskName || '-'}
              </span>
            </td>
            <td className="px-3 py-2.5 text-center">
              <span className="font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">{task.estimate ?? '-'}</span>
            </td>
            <td className="px-3 py-2.5 text-center">
              <span className="font-medium text-neutral-900 dark:text-neutral-100 tabular-nums">{task.timeLeft ?? '-'}</span>
            </td>
            <td className="px-3 py-2.5 text-center"><TaskStatusBadge status={task.taskStatus} /></td>
            <td className="px-3 py-2.5 text-center tabular-nums">{task.deadline || '-'}</td>
            <td className="px-3 py-2.5 text-center"><PriorityBadge value={task.isPriority} /></td>
            <td className="px-3 py-2.5 text-center tabular-nums">{task.contractId || '-'}</td>
            <td className="px-3 py-2.5 text-center">{task.contractUnit || '-'}</td>
            <td className="px-3 py-2.5 text-center">{task.projectName || '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)

// ============================================================
// 主页面
// ============================================================
const PAGE_SIZE = 20

export function ZentaoOvertimeApplyPage() {
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [groups, setGroups] = useState<TaskGroup[]>([])
  const [total, setTotal] = useState(0)
  const [summary, setSummary] = useState({ taskcount: 0, totalestimate: 0, totaltimeleft: 0 })
  const [page, setPage] = useState(1)
  const [dateRange, setDateRange] = useState<RangeValue | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState('')
  const [operatingId, setOperatingId] = useState<string | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [selectedItem, setSelectedItem] = useState<ZentaoTaskApplyItem | null>(null)
  const [dryRun, setDryRun] = useState<boolean | null>(null)

  const fetchData = useCallback(async (range: RangeValue | null, pageIndex: number) => {
    setLoading(true)
    const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    try {
      const result = await queryOvertimeApplyGroups({
        startDate: range?.start ? fmt(range.start) : undefined,
        endDate: range?.end ? fmt(range.end) : undefined,
        index: pageIndex,
        size: PAGE_SIZE,
      })
      setGroups(result?.rows ?? [])
      setTotal(result?.total ?? 0)
      setSummary(result?.summary ?? { taskcount: 0, totalestimate: 0, totaltimeleft: 0 })
    } catch (e) {
      console.error('Failed to fetch:', e)
      setGroups([])
      setTotal(0)
      setSummary({ taskcount: 0, totalestimate: 0, totaltimeleft: 0 })
    } finally {
      setLoading(false)
      setLoaded(true)
    }
  }, [])

  useEffect(() => {
    fetchData(null, 1)
  }, [fetchData])

  // 演练模式标识：true = 只在本地演练，不会提交 PMIS
  useEffect(() => {
    getOvertimeSubmitMode()
      .then(res => setDryRun(res?.dryRun ?? null))
      .catch(() => setDryRun(null))
  }, [])

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const gotoPage = (p: number) => {
    const next = Math.min(Math.max(1, p), pageCount)
    setPage(next)
    fetchData(dateRange, next)
  }

  const handleSearch = () => {
    setPage(1)
    fetchData(dateRange, 1)
  }

  const handleSync = async () => {
    if (syncing) return
    setSyncing(true)
    setSyncMessage('')
    try {
      const result = await syncZentaoTasks()
      if (result === false) {
        setSyncMessage('同步失败')
      } else {
        setSyncMessage('同步成功')
        fetchData(dateRange, page)
      }
    } catch (e) {
      setSyncMessage('同步失败: ' + (e as Error).message)
    } finally {
      setSyncing(false)
    }
  }

  // 提交加班申请（后端自动挑任务，会真实提交到 PMIS 审批）
  const handleApplyOvertime = async (group: TaskGroup) => {
    if (operatingId !== null || !group.estStarted) return
    const ok = await confirmDialog({
      title: `确认提交 ${group.estStarted} 的加班申请？`,
      message: '系统会自动挑选任务（优先标记优先，其次剩余工时最多），并提交到 PMIS 审批。',
      confirmText: '提交申请',
    })
    if (!ok) return
    setOperatingId(group.estStarted)
    try {
      const res = await applyOvertimeWork(group.estStarted)
      if (res?.success) {
        fetchData(dateRange, page)
      } else {
        toast.error(res?.message || '申请失败')
      }
    } catch (e) {
      toast.error('申请失败: ' + (e as Error).message)
    } finally {
      setOperatingId(null)
    }
  }

  // 撤销已提交的加班申请（会在 PMIS 上作废该申请单）
  const handleWithdrawOvertime = async (group: TaskGroup) => {
    if (operatingId !== null || !group.estStarted) return
    const ok = await confirmDialog({
      title: `确认撤销 ${group.estStarted} 已提交的加班申请？`,
      message: '该操作会在 PMIS 上作废该申请单。',
      confirmText: '确认撤销',
      destructive: true,
    })
    if (!ok) return
    setOperatingId(group.estStarted)
    try {
      const res = await withdrawOvertimeWork(group.estStarted)
      if (res?.success) {
        fetchData(dateRange, page)
      } else {
        toast.error(res?.message || '撤销失败')
      }
    } catch (e) {
      toast.error('撤销失败: ' + (e as Error).message)
    } finally {
      setOperatingId(null)
    }
  }

  const handleRestoreOvertime = async (group: TaskGroup) => {
    if (operatingId !== null || !group.estStarted) return
    setOperatingId(group.estStarted)
    try {
      const res = await restoreOverTimeWork(group.estStarted)
      if (res && res.rowsCount >= 0) {
        fetchData(dateRange, page)
      } else {
        toast.error(res?.message || '恢复失败')
      }
    } catch (e) {
      toast.error('恢复失败: ' + (e as Error).message)
    } finally {
      setOperatingId(null)
    }
  }

  const openTask = (task: ZentaoTaskApplyItem) => {
    setSelectedItem(task)
    setShowModal(true)
  }

  const handleSaved = () => {
    setShowModal(false)
    setSelectedItem(null)
    fetchData(dateRange, page)
  }

  // 外层分组汇总列
  const columns = useMemo<DataTableColumn<TaskGroup>[]>(
    () => [
      {
        id: 'estStarted',
        header: '开始日期',
        width: 140,
        align: 'center',
        value: row => row.estStarted,
        cell: row => <span className="tabular-nums">{row.estStarted || '-'}</span>,
      },
      {
        id: 'taskCount',
        header: '任务数量',
        align: 'center',
        numeric: true,
        value: row => row.taskCount,
        cell: row => (
          <span className="font-medium text-neutral-900 dark:text-neutral-100">{row.taskCount}</span>
        ),
      },
      {
        id: 'totalEstimate',
        header: '预估工时合计',
        align: 'center',
        numeric: true,
        value: row => row.totalEstimate,
        cell: row => (
          <span className="font-medium text-neutral-900 dark:text-neutral-100">{row.totalEstimate}</span>
        ),
        formatTotal: sum => String(sum),
      },
      {
        id: 'totalTimeLeft',
        header: '剩余工时合计',
        align: 'center',
        numeric: true,
        value: row => row.totalTimeLeft,
        cell: row => (
          <span className="font-medium text-neutral-900 dark:text-neutral-100">{row.totalTimeLeft}</span>
        ),
        formatTotal: sum => String(sum),
      },
      {
        id: 'applicationStatus',
        header: '申请状态',
        width: 110,
        align: 'center',
        value: row => row.applicationStatus ?? '未申请',
        cell: row => <StatusBadge status={row.applicationStatus} />,
      },
      {
        id: 'actions',
        header: '操作',
        width: 120,
        align: 'center',
        cell: row => (
          <div className="flex items-center justify-center">
            {row.estStarted && row.estStarted >= todayStr() && row.applicationStatus === '未申请' && (
              <Button
                size="sm"
                className="h-7 text-xs"
                disabled={operatingId !== null}
                onClick={() => handleApplyOvertime(row)}
              >
                {operatingId === row.estStarted ? '处理中...' : '申请'}
              </Button>
            )}
            {row.estStarted && row.estStarted >= todayStr() && row.applicationStatus === '已申请' && (
              <Button
                variant="destructive"
                size="sm"
                className="h-7 text-xs"
                disabled={operatingId !== null}
                onClick={() => handleWithdrawOvertime(row)}
              >
                {operatingId === row.estStarted ? '处理中...' : '取消'}
              </Button>
            )}
            {row.estStarted && row.estStarted >= todayStr() && row.applicationStatus === '已取消' && (
              <Button
                size="sm"
                className="h-7 text-xs"
                disabled={operatingId !== null}
                onClick={() => handleRestoreOvertime(row)}
              >
                {operatingId === row.estStarted ? '处理中...' : '恢复'}
              </Button>
            )}
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [operatingId]
  )

  return (
    <div className="space-y-4 px-24 py-4">
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <Calendar value={dateRange} onChange={setDateRange} />
          <Button onClick={handleSearch} size="sm" disabled={loading}>
            {loading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Search className="w-3 h-3 mr-1" />}
            查询
          </Button>
          <Button onClick={handleSync} size="sm" variant="outline" disabled={syncing}>
            {syncing ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <RefreshCw className="w-3 h-3 mr-1" />}
            {syncing ? '同步中...' : '同步'}
          </Button>
          {syncMessage && (
            <span className={`text-sm ${syncMessage === '同步成功' ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>
              {syncMessage}
            </span>
          )}
          {dryRun !== null && (
            <span
              className={`px-2 py-0.5 rounded-md text-xs font-medium ${
                dryRun
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                  : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
              }`}
              title={dryRun ? '演练模式：不会写入 PMIS' : '真实提交：会写入 PMIS 并进入审批流'}
            >
              {dryRun ? '演练模式 · 不提交 PMIS' : '真实提交 · 会写入 PMIS'}
            </span>
          )}
          <div className="text-sm text-gray-500 dark:text-gray-400">
            共 {total} 个日期组 / {summary.taskcount} 条任务，预估合计 {summary.totalestimate}，剩余合计 {summary.totaltimeleft}，点击行展开任务明细
          </div>
        </div>
      </Card>

      {loaded && !loading && groups.length === 0 ? (
        <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
          <div className="flex flex-col items-center justify-center py-16">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center mb-4"><FileText className="w-8 h-8 text-gray-400" /></div>
            <p className="text-sm font-light text-gray-400 dark:text-gray-500">暂无数据</p>
          </div>
        </Card>
      ) : (
        <DataTable
          data={groups}
          columns={columns}
          rowId={row => row.estStarted || '未设置'}
          rowLabel={row => `${row.estStarted || '未设置'} 的任务组`}
          caption="按开始日期分组的禅道任务加班申请，展开可查看任务明细"
          loading={loading && !loaded}
          renderDetail={group => <TaskDetailPanel group={group} onOpenTask={openTask} />}
          stickyHeader
          maxHeight="65vh"
        />
      )}

      {/* 分页 */}
      {loaded && total > 0 && (
        <div className="flex items-center justify-end gap-2">
          <span className="text-sm text-gray-500 dark:text-gray-400 mr-2">
            第 {page} / {pageCount} 页
          </span>
          <Button size="sm" variant="outline" disabled={loading || page <= 1} onClick={() => gotoPage(page - 1)}>
            上一页
          </Button>
          <Button size="sm" variant="outline" disabled={loading || page >= pageCount} onClick={() => gotoPage(page + 1)}>
            下一页
          </Button>
        </div>
      )}

      <AnimatePresence>
        {showModal && selectedItem && (
          <DetailModal item={selectedItem} onClose={() => setShowModal(false)} onSaved={handleSaved} />
        )}
      </AnimatePresence>
    </div>
  )
}
