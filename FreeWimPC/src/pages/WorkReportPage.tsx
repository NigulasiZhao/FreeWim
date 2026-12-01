import { useEffect, useState, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, ChevronDown, ChevronUp, Loader2, FileText, X } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import {
  queryDailyReportSummary,
  queryDailyReportDetail,
  normalizeDailyReportDetail,
  queryWeeklyReportSummary,
  queryWeeklyReportDetail,
  normalizeWeeklyReportDetail,
  type DailyReportUserItem,
  type DailyReportDetailResponse,
  type WeeklyReportUserItem,
  type WeeklyReportDetailResponse,
} from '@/api/report'

// ============= 通用工具 =============
const formatDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// UTC 构造的日期用 UTC 取值，避免时区偏移差一天
const fmtUtc = (d: Date) =>
  `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`

// ISO-8601：某年第 week 周的周一
function isoWeekMonday(year: number, week: number): Date {
  const simple = new Date(Date.UTC(year, 0, 1 + (week - 1) * 7))
  const dow = simple.getUTCDay() || 7 // 周一=1..周日=7
  simple.setUTCDate(simple.getUTCDate() - dow + 1)
  return simple
}

// 某日期所在的 ISO 周（年 + 周数）
function isoWeekOf(d: Date): { year: number; week: number } {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const dayNum = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - dayNum) // 本周四决定所属年
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return { year: date.getUTCFullYear(), week }
}

interface WeekOption {
  week: number
  monday: Date
  sunday: Date
}

// 某年的全部有效周（第53周不存在时自动截断）
function weekOptionsOf(year: number): WeekOption[] {
  const opts: WeekOption[] = []
  for (let w = 1; w <= 53; w++) {
    const monday = isoWeekMonday(year, w)
    const thursday = new Date(monday)
    thursday.setUTCDate(monday.getUTCDate() + 3)
    if (thursday.getUTCFullYear() !== year) break
    const sunday = new Date(monday)
    sunday.setUTCDate(monday.getUTCDate() + 6)
    opts.push({ week: w, monday, sunday })
  }
  return opts
}

// ============= 日报 / 周报 选项卡（与日期选择器同行） =============
const ReportTypeTabs = ({
  active,
  onChange,
}: {
  active: 'daily' | 'weekly'
  onChange: (t: 'daily' | 'weekly') => void
}) => (
  <div className="flex items-center gap-2">
    <button
      onClick={() => onChange('daily')}
      className={cn('px-4 py-2 text-sm font-medium rounded-lg transition-colors', active === 'daily' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600')}
    >
      日报
    </button>
    <button
      onClick={() => onChange('weekly')}
      className={cn('px-4 py-2 text-sm font-medium rounded-lg transition-colors', active === 'weekly' ? 'bg-blue-500 text-white' : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600')}
    >
      周报
    </button>
    <div className="w-px h-5 bg-gray-200 dark:bg-gray-600 ml-2" />
  </div>
)

// ============= 日报（组内人员 + 上下班/提交状态 + 点击看详情） =============
type DailySortField = 'userName' | 'orgName' | 'goTime' | 'offTime' | 'overtime' | 'submitTime' | 'submitted'

const StatusTimeCell = ({ time, status }: { time: string; status: string }) => {
  if (!time) return <span className="text-gray-300 dark:text-gray-600">--:--</span>
  const abnormal = status && status !== '正常'
  return (
    <span className="inline-flex items-center gap-1 justify-center">
      <span className="font-mono">{time}</span>
      {abnormal && (
        <span className="px-1 py-0.5 rounded bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400 text-xs whitespace-nowrap">{status}</span>
      )}
    </span>
  )
}

function DailyReportView({ onReportTypeChange }: { onReportTypeChange: (t: 'daily' | 'weekly') => void }) {
  const [date, setDate] = useState(() => formatDate(new Date()))
  const [rows, setRows] = useState<DailyReportUserItem[]>([])
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [sortField, setSortField] = useState<DailySortField>('userName')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [detailUser, setDetailUser] = useState<DailyReportUserItem | null>(null)
  const [detail, setDetail] = useState<DailyReportDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  // 默认当天，切换日期自动查询
  const fetchList = useCallback(async () => {
    setLoading(true)
    try {
      const res = await queryDailyReportSummary({ fillDate: date })
      setRows(res.rows || [])
    } catch (error) {
      console.error('Failed to fetch daily report summary:', error)
      setRows([])
    } finally {
      setLoading(false)
      setLoaded(true)
    }
  }, [date])

  useEffect(() => {
    fetchList()
  }, [fetchList])

  const handleSort = (field: DailySortField) => {
    if (sortField === field) {
      setSortDirection(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection(field === 'userName' || field === 'orgName' ? 'asc' : 'desc')
    }
  }

  const sortedRows = useMemo(() => {
    const val = (r: DailyReportUserItem): string | number | boolean => {
      switch (sortField) {
        case 'userName': return r.userName || ''
        case 'orgName': return r.orgName || ''
        case 'goTime': return r.goTime || ''
        case 'offTime': return r.offTime || ''
        case 'overtime': return r.overtime || 0
        case 'submitTime': return r.submitTime || 0
        case 'submitted': return r.submitted ? 1 : 0
      }
    }
    return [...rows].sort((a, b) => {
      const aVal = val(a)
      const bVal = val(b)
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortDirection === 'asc' ? aVal.localeCompare(bVal, 'zh-CN') : bVal.localeCompare(aVal, 'zh-CN')
      }
      const na = Number(aVal)
      const nb = Number(bVal)
      return sortDirection === 'asc' ? na - nb : nb - na
    })
  }, [rows, sortField, sortDirection])

  const openDetail = async (row: DailyReportUserItem) => {
    setDetailUser(row)
    setDetail(null)
    setDetailLoading(true)
    try {
      const res = await queryDailyReportDetail({ fillDate: date, userId: row.userId })
      setDetail(normalizeDailyReportDetail(res))
    } catch (error) {
      console.error('Failed to fetch daily report detail:', error)
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const closeDetail = () => {
    setDetailUser(null)
    setDetail(null)
  }

  const SortTh = ({ field, label }: { field: DailySortField; label: string }) => (
    <th
      className="px-3 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase cursor-pointer hover:text-blue-600"
      onClick={() => handleSort(field)}
    >
      <span className="inline-flex items-center justify-center gap-1">
        {label}
        {sortField === field && (sortDirection === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
      </span>
    </th>
  )

  const detailItems = detail?.details ?? []

  return (
    <>
      {/* 筛选：选项卡 + 单日期同一行，默认当天 */}
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <ReportTypeTabs active="daily" onChange={onReportTypeChange} />
          <Input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className="w-44 h-8 font-mono dark:bg-gray-700 dark:border-gray-600"
          />
          <Button onClick={fetchList} size="sm" disabled={loading} className="h-8">
            <Search className="w-3 h-3 mr-1" />查询
          </Button>
          <span className="text-xs text-muted-foreground dark:text-gray-400">点击行查看日报内容</span>
        </div>
      </Card>

      {/* 人员列表 */}
      <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
        {loading && !loaded ? (
          <div className="flex items-center justify-center py-16">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground dark:text-gray-400">正在加载数据...</p>
            </div>
          </div>
        ) : sortedRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <FileText className="w-12 h-12 mb-4 opacity-50 text-muted-foreground" />
            <p className="text-sm text-muted-foreground dark:text-gray-400">暂无数据</p>
          </div>
        ) : (
          <div className="overflow-x-auto bg-white/40 dark:bg-gray-800/40">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-blue-100 to-purple-100/50 dark:from-gray-700/50 dark:to-purple-900/50 border-b border-blue-200/30 dark:border-purple-800/30">
                  <SortTh field="userName" label="姓名" />
                  <SortTh field="orgName" label="部门" />
                  <SortTh field="goTime" label="上班" />
                  <SortTh field="offTime" label="下班" />
                  <SortTh field="overtime" label="加班" />
                  <SortTh field="submitTime" label="提交时间" />
                  <SortTh field="submitted" label="日报状态" />
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((row, i) => (
                  <motion.tr
                    key={row.userId || i}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.015, 0.4) }}
                    onClick={() => openDetail(row)}
                    className="group bg-transparent hover:bg-gradient-to-r hover:from-blue-50/80 hover:to-purple-50/80 dark:hover:from-blue-900/20 dark:hover:to-purple-900/20 cursor-pointer transition-all duration-200 border-b border-blue-100/20 dark:border-gray-700/20"
                  >
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 text-white text-xs font-medium shadow-sm">{row.userName?.charAt(0) || '-'}</span>
                      <span className="ml-2 font-medium text-gray-900 dark:text-white">{row.userName || '-'}</span>
                    </td>
                    <td className="px-3 py-3 text-center text-muted-foreground dark:text-gray-400">{row.orgName || '-'}</td>
                    <td className="px-3 py-3 text-center"><StatusTimeCell time={row.goTime} status={row.goStatus} /></td>
                    <td className="px-3 py-3 text-center"><StatusTimeCell time={row.offTime} status={row.offStatus} /></td>
                    <td className="px-3 py-3 text-center">
                      {row.overtime > 0 ? (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 font-mono text-xs">
                          {row.overtime}小时
                        </span>
                      ) : (
                        <span className="text-gray-300 dark:text-gray-600">-</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center font-mono text-xs text-gray-600 dark:text-gray-300">
                      {row.submitTime ? new Date(row.submitTime * 1000).toLocaleTimeString('zh-CN', { hour12: false }) : '-'}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className={cn(
                        'px-2 py-0.5 rounded-full text-xs font-medium',
                        row.submitted
                          ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                          : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                      )}>
                        {row.submitted ? '已提交' : '未提交'}
                      </span>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {loading && loaded && (
          <div className="py-3 text-center">
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-gray-700/50 text-sm text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" />加载中...
            </span>
          </div>
        )}
      </Card>

      {/* 日报详情弹窗 */}
      <AnimatePresence>
        {detailUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={closeDetail}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ type: 'spring', stiffness: 300, damping: 28 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-800 shadow-2xl"
            >
              {/* 弹窗头部 */}
              <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-gray-800 dark:to-purple-900/40 rounded-t-2xl">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 text-white font-medium">
                    {detailUser.userName?.charAt(0) || '-'}
                  </span>
                  <div>
                    <div className="font-bold text-gray-900 dark:text-white">{detailUser.userName}</div>
                    <div className="text-xs text-muted-foreground dark:text-gray-400">
                      {detailUser.orgName} · {date}
                      {detailUser.restDay && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300">休息日</span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  onClick={closeDetail}
                  className="p-2 rounded-full hover:bg-white/80 dark:hover:bg-gray-700 transition-colors"
                >
                  <X className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                </button>
              </div>

              {/* 概要 */}
              <div className="px-6 py-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-gray-100 dark:border-gray-700">
                <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 p-3 text-center">
                  <div className="text-xs text-muted-foreground dark:text-gray-400 mb-1">上班</div>
                  <div className="font-mono text-sm font-medium dark:text-white">{detailUser.goTime || '--:--'}</div>
                  {detailUser.goStatus && <div className="text-xs text-muted-foreground dark:text-gray-400">{detailUser.goStatus}</div>}
                </div>
                <div className="rounded-lg bg-purple-50 dark:bg-purple-900/20 p-3 text-center">
                  <div className="text-xs text-muted-foreground dark:text-gray-400 mb-1">下班</div>
                  <div className="font-mono text-sm font-medium dark:text-white">{detailUser.offTime || '--:--'}</div>
                  {detailUser.offStatus && <div className="text-xs text-muted-foreground dark:text-gray-400">{detailUser.offStatus}</div>}
                </div>
                <div className="rounded-lg bg-orange-50 dark:bg-orange-900/20 p-3 text-center">
                  <div className="text-xs text-muted-foreground dark:text-gray-400 mb-1">加班</div>
                  <div className="font-mono text-sm font-medium dark:text-white">{detailUser.overtime > 0 ? `${detailUser.overtime}小时` : '-'}</div>
                </div>
                <div className="rounded-lg bg-gray-50 dark:bg-gray-700/40 p-3 text-center">
                  <div className="text-xs text-muted-foreground dark:text-gray-400 mb-1">日报</div>
                  <div className={cn('text-sm font-medium', detailUser.submitted ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
                    {detailUser.submitted ? '已提交' : '未提交'}
                  </div>
                </div>
              </div>

              {/* 明细内容 */}
              <div className="px-6 py-4">
                {detailLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                  </div>
                ) : !detail ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <FileText className="w-10 h-10 mb-3 opacity-50 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground dark:text-gray-400">
                      {detailUser.submitted ? '未获取到日报内容' : '该员工当天未提交日报'}
                    </p>
                  </div>
                ) : detailItems.length === 0 ? (
                  <div className="text-center py-12 text-sm text-muted-foreground dark:text-gray-400">暂无工作明细</div>
                ) : (
                  <div className="space-y-4">
                    {detailItems.map((item, idx) => (
                      <motion.div
                        key={idx}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.06 }}
                        className="rounded-xl border border-blue-100 dark:border-purple-800/50 bg-gradient-to-br from-blue-50/60 to-purple-50/40 dark:from-gray-900/40 dark:to-purple-900/20 p-4"
                      >
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div className="font-medium text-gray-900 dark:text-white text-sm leading-relaxed">
                            {item.taskName || item.description || `工作明细 ${idx + 1}`}
                          </div>
                          {item.workHours != null && item.workHours > 0 && (
                            <span className="shrink-0 px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 font-mono text-xs">
                              {item.workHours}小时
                            </span>
                          )}
                        </div>
                        {(item.responsibility || item.workType) && (
                          <div className="flex flex-wrap gap-2 mb-3">
                            {item.workType && (
                              <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 text-xs">{item.workType}</span>
                            )}
                            {item.responsibility && (
                              <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300 text-xs">{item.responsibility}</span>
                            )}
                          </div>
                        )}
                        <div className="space-y-2 text-xs">
                          {item.target && (
                            <div>
                              <span className="text-muted-foreground dark:text-gray-400 font-medium">衡量目标：</span>
                              <span className="text-gray-700 dark:text-gray-300 leading-relaxed">{item.target}</span>
                            </div>
                          )}
                          {item.planFinishAct && (
                            <div>
                              <span className="text-muted-foreground dark:text-gray-400 font-medium">计划完成成果：</span>
                              <span className="text-gray-700 dark:text-gray-300 leading-relaxed">{item.planFinishAct}</span>
                            </div>
                          )}
                          {item.realJob && (
                            <div>
                              <span className="text-muted-foreground dark:text-gray-400 font-medium">实际从事工作与成果：</span>
                              <span className="text-gray-700 dark:text-gray-300 leading-relaxed">{item.realJob}</span>
                            </div>
                          )}
                        </div>
                        {(item.planBeginTime || item.planFinishTime) && (
                          <div className="mt-3 pt-2 border-t border-blue-100/60 dark:border-purple-800/40 text-xs text-muted-foreground dark:text-gray-400 font-mono">
                            计划：{item.planBeginTime || '-'} ~ {item.planFinishTime || '-'}
                          </div>
                        )}
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

// ============= 周报（第N周选择 + 组内人员 + 点击看周报内容） =============
type WeeklySortField = 'userName' | 'orgName' | 'goWorkDays' | 'outDays' | 'leaveDays' | 'overtime' | 'submitTime' | 'submitted'

function WeeklyReportView({ onReportTypeChange }: { onReportTypeChange: (t: 'daily' | 'weekly') => void }) {
  const current = useMemo(() => isoWeekOf(new Date()), [])
  const years = useMemo(() => [current.year - 1, current.year, current.year + 1], [current.year])
  const [year, setYear] = useState(current.year)
  const [week, setWeek] = useState(current.week)
  const [rows, setRows] = useState<WeeklyReportUserItem[]>([])
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [sortField, setSortField] = useState<WeeklySortField>('userName')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [detailUser, setDetailUser] = useState<WeeklyReportUserItem | null>(null)
  const [detail, setDetail] = useState<WeeklyReportDetailResponse | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  const options = useMemo(() => weekOptionsOf(year), [year])
  // 年份切换后原周数可能无效，回退到该年最后一周
  const effectiveWeek = useMemo(
    () => (options.some(o => o.week === week) ? week : (options[options.length - 1]?.week ?? 1)),
    [options, week]
  )
  const selected = useMemo(
    () => options.find(o => o.week === effectiveWeek) ?? options[0],
    [options, effectiveWeek]
  )

  const beginDate = selected ? fmtUtc(selected.monday) : ''
  const endDate = selected ? fmtUtc(selected.sunday) : ''

  // 接口日期参数一律用该周的周一/周日
  const fetchList = useCallback(async () => {
    if (!beginDate || !endDate) return
    setLoading(true)
    try {
      const res = await queryWeeklyReportSummary({ beginDate, endDate })
      setRows(res.rows || [])
    } catch (error) {
      console.error('Failed to fetch weekly report summary:', error)
      setRows([])
    } finally {
      setLoading(false)
      setLoaded(true)
    }
  }, [beginDate, endDate])

  useEffect(() => {
    fetchList()
  }, [fetchList])

  const handleSort = (field: WeeklySortField) => {
    if (sortField === field) {
      setSortDirection(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection(field === 'userName' || field === 'orgName' ? 'asc' : 'desc')
    }
  }

  const sortedRows = useMemo(() => {
    const val = (r: WeeklyReportUserItem): string | number => {
      switch (sortField) {
        case 'userName': return r.userName || ''
        case 'orgName': return r.orgName || ''
        case 'goWorkDays': return r.goWorkDays || 0
        case 'outDays': return r.outDays || 0
        case 'leaveDays': return r.leaveDays || 0
        case 'overtime': return r.overtime || 0
        case 'submitTime': return r.submitTime || 0
        case 'submitted': return r.submitted ? 1 : 0
      }
    }
    return [...rows].sort((a, b) => {
      const aVal = val(a)
      const bVal = val(b)
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortDirection === 'asc' ? aVal.localeCompare(bVal, 'zh-CN') : bVal.localeCompare(aVal, 'zh-CN')
      }
      const na = Number(aVal)
      const nb = Number(bVal)
      return sortDirection === 'asc' ? na - nb : nb - na
    })
  }, [rows, sortField, sortDirection])

  const openDetail = async (row: WeeklyReportUserItem) => {
    setDetailUser(row)
    setDetail(null)
    setDetailLoading(true)
    try {
      const res = await queryWeeklyReportDetail({ beginDate, endDate, userId: row.userId })
      setDetail(normalizeWeeklyReportDetail(res))
    } catch (error) {
      console.error('Failed to fetch weekly report detail:', error)
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const closeDetail = () => {
    setDetailUser(null)
    setDetail(null)
  }

  const SortTh = ({ field, label }: { field: WeeklySortField; label: string }) => (
    <th
      className="px-3 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase cursor-pointer hover:text-blue-600"
      onClick={() => handleSort(field)}
    >
      <span className="inline-flex items-center justify-center gap-1">
        {label}
        {sortField === field && (sortDirection === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
      </span>
    </th>
  )

  const detailItems = detail?.rows ?? []
  const selectClass = 'h-8 rounded-md border border-input bg-background px-2 text-sm dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200'

  return (
    <>
      {/* 筛选：选项卡 + 第几周同一行，默认当周 */}
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <ReportTypeTabs active="weekly" onChange={onReportTypeChange} />
          <select value={year} onChange={e => setYear(Number(e.target.value))} className={selectClass}>
            {years.map(y => <option key={y} value={y}>{y}年</option>)}
          </select>
          <select value={effectiveWeek} onChange={e => setWeek(Number(e.target.value))} className={cn(selectClass, 'min-w-56')}>
            {options.map(o => (
              <option key={o.week} value={o.week}>
                第{o.week}周（{fmtUtc(o.monday).slice(5)} ~ {fmtUtc(o.sunday).slice(5)}）
              </option>
            ))}
          </select>
          <Button onClick={fetchList} size="sm" disabled={loading} className="h-8">
            <Search className="w-3 h-3 mr-1" />查询
          </Button>
          <span className="text-xs text-muted-foreground dark:text-gray-400">
            {year}年第{effectiveWeek}周 · {beginDate} ~ {endDate} · 点击行查看周报内容
          </span>
        </div>
      </Card>

      {/* 人员列表 */}
      <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
        {loading && !loaded ? (
          <div className="flex items-center justify-center py-16">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground dark:text-gray-400">正在加载数据...</p>
            </div>
          </div>
        ) : sortedRows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <FileText className="w-12 h-12 mb-4 opacity-50 text-muted-foreground" />
            <p className="text-sm text-muted-foreground dark:text-gray-400">暂无数据</p>
          </div>
        ) : (
          <div className="overflow-x-auto bg-white/40 dark:bg-gray-800/40">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gradient-to-r from-blue-100 to-purple-100/50 dark:from-gray-700/50 dark:to-purple-900/50 border-b border-blue-200/30 dark:border-purple-800/30">
                  <SortTh field="userName" label="姓名" />
                  <SortTh field="orgName" label="部门" />
                  <SortTh field="goWorkDays" label="上班" />
                  <SortTh field="outDays" label="出差" />
                  <SortTh field="leaveDays" label="请假" />
                  <SortTh field="overtime" label="加班" />
                  <SortTh field="submitTime" label="提交时间" />
                  <SortTh field="submitted" label="周报状态" />
                </tr>
              </thead>
              <tbody>
                {sortedRows.map((row, i) => (
                  <motion.tr
                    key={row.userId || i}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: Math.min(i * 0.015, 0.4) }}
                    onClick={() => openDetail(row)}
                    className="group bg-transparent hover:bg-gradient-to-r hover:from-blue-50/80 hover:to-purple-50/80 dark:hover:from-blue-900/20 dark:hover:to-purple-900/20 cursor-pointer transition-all duration-200 border-b border-blue-100/20 dark:border-gray-700/20"
                  >
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 text-white text-xs font-medium shadow-sm">{row.userName?.charAt(0) || '-'}</span>
                      <span className="ml-2 font-medium text-gray-900 dark:text-white">{row.userName || '-'}</span>
                    </td>
                    <td className="px-3 py-3 text-center text-muted-foreground dark:text-gray-400">{row.orgName || '-'}</td>
                    <td className="px-3 py-3 text-center font-mono">{row.goWorkDays > 0 ? `${row.goWorkDays}天` : '-'}</td>
                    <td className="px-3 py-3 text-center font-mono">{row.outDays > 0 ? `${row.outDays}天` : '-'}</td>
                    <td className="px-3 py-3 text-center font-mono">{row.leaveDays > 0 ? `${row.leaveDays}天` : '-'}</td>
                    <td className="px-3 py-3 text-center">
                      {row.overtime > 0 ? (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 font-mono text-xs">
                          {row.overtime}小时
                        </span>
                      ) : (
                        <span className="text-gray-300 dark:text-gray-600">-</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-center font-mono text-xs text-gray-600 dark:text-gray-300">
                      {row.submitTime ? new Date(row.submitTime * 1000).toLocaleTimeString('zh-CN', { hour12: false }) : '-'}
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className={cn(
                        'px-2 py-0.5 rounded-full text-xs font-medium',
                        row.submitted
                          ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                          : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                      )}>
                        {row.submitted ? '已提交' : '未提交'}
                      </span>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {loading && loaded && (
          <div className="py-3 text-center">
            <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-gray-700/50 text-sm text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" />加载中...
            </span>
          </div>
        )}
      </Card>

      {/* 周报详情弹窗 */}
      <AnimatePresence>
        {detailUser && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={closeDetail}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ type: 'spring', stiffness: 300, damping: 28 }}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-3xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-gray-800 shadow-2xl"
            >
              {/* 弹窗头部 */}
              <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700 bg-gradient-to-r from-blue-50 to-purple-50 dark:from-gray-800 dark:to-purple-900/40 rounded-t-2xl">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 text-white font-medium">
                    {detailUser.userName?.charAt(0) || '-'}
                  </span>
                  <div>
                    <div className="font-bold text-gray-900 dark:text-white">
                      {detailUser.userName}
                      {detailUser.fillWeek && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 text-xs font-mono align-middle">
                          {detailUser.fillWeek}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground dark:text-gray-400">
                      {detailUser.orgName} · {detailUser.beginDate} ~ {detailUser.endDate}
                    </div>
                  </div>
                </div>
                <button
                  onClick={closeDetail}
                  className="p-2 rounded-full hover:bg-white/80 dark:hover:bg-gray-700 transition-colors"
                >
                  <X className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                </button>
              </div>

              {/* 概要 */}
              <div className="px-6 py-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-gray-100 dark:border-gray-700">
                <div className="rounded-lg bg-blue-50 dark:bg-blue-900/20 p-3 text-center">
                  <div className="text-xs text-muted-foreground dark:text-gray-400 mb-1">上班</div>
                  <div className="font-mono text-sm font-medium dark:text-white">{detailUser.goWorkDays}天</div>
                </div>
                <div className="rounded-lg bg-purple-50 dark:bg-purple-900/20 p-3 text-center">
                  <div className="text-xs text-muted-foreground dark:text-gray-400 mb-1">出差</div>
                  <div className="font-mono text-sm font-medium dark:text-white">{detailUser.outDays}天</div>
                </div>
                <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 p-3 text-center">
                  <div className="text-xs text-muted-foreground dark:text-gray-400 mb-1">请假</div>
                  <div className="font-mono text-sm font-medium dark:text-white">{detailUser.leaveDays}天</div>
                </div>
                <div className="rounded-lg bg-orange-50 dark:bg-orange-900/20 p-3 text-center">
                  <div className="text-xs text-muted-foreground dark:text-gray-400 mb-1">加班</div>
                  <div className="font-mono text-sm font-medium dark:text-white">{detailUser.overtime > 0 ? `${detailUser.overtime}小时` : '-'}</div>
                </div>
              </div>

              {/* 本周工作总结 */}
              {detailUser.workSummary && (
                <div className="px-6 pt-4">
                  <div className="text-xs font-medium text-muted-foreground dark:text-gray-400 mb-2">本周工作总结</div>
                  <div className="rounded-xl border border-blue-100 dark:border-purple-800/50 bg-gradient-to-br from-blue-50/60 to-purple-50/40 dark:from-gray-900/40 dark:to-purple-900/20 p-4 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-line leading-relaxed">
                    {detailUser.workSummary}
                  </div>
                </div>
              )}

              {/* 周报明细（queryMyCommit） */}
              <div className="px-6 py-4">
                <div className="text-xs font-medium text-muted-foreground dark:text-gray-400 mb-2">工作明细</div>
                {detailLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                  </div>
                ) : !detail ? (
                  <div className="flex flex-col items-center justify-center py-12">
                    <FileText className="w-10 h-10 mb-3 opacity-50 text-muted-foreground" />
                    <p className="text-sm text-muted-foreground dark:text-gray-400">
                      {detailUser.submitted ? '未获取到周报内容' : '该员工该周未提交周报'}
                    </p>
                  </div>
                ) : detailItems.length === 0 ? (
                  <div className="text-center py-12 text-sm text-muted-foreground dark:text-gray-400">暂无工作明细</div>
                ) : (
                  <div className="space-y-4">
                    {detailItems.map((item, idx) => (
                      <motion.div
                        key={item.id || idx}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.05 }}
                        className="rounded-xl border border-blue-100 dark:border-purple-800/50 bg-gradient-to-br from-blue-50/60 to-purple-50/40 dark:from-gray-900/40 dark:to-purple-900/20 p-4"
                      >
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="font-medium text-gray-900 dark:text-white text-sm leading-relaxed">
                            {item.taskName || item.description || `工作明细 ${idx + 1}`}
                          </div>
                          {item.workHours != null && item.workHours > 0 && (
                            <span className="shrink-0 px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 font-mono text-xs">
                              {item.workHours}小时
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 mb-3">
                          {item.workType && (
                            <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 text-xs">{item.workType}</span>
                          )}
                          {item.customerName && (
                            <span className="px-2 py-0.5 rounded bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300 text-xs">{item.customerName}</span>
                          )}
                          {(item.planBeginTime || item.actTime) && (
                            <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300 text-xs font-mono">
                              {item.actTime || item.planBeginTime}
                            </span>
                          )}
                        </div>
                        <div className="space-y-2 text-xs">
                          {item.description && item.description !== item.taskName && (
                            <div>
                              <span className="text-muted-foreground dark:text-gray-400 font-medium">工作内容：</span>
                              <span className="text-gray-700 dark:text-gray-300 leading-relaxed">{item.description}</span>
                            </div>
                          )}
                          {item.realJob && (
                            <div>
                              <span className="text-muted-foreground dark:text-gray-400 font-medium">实际从事工作与成果：</span>
                              <span className="text-gray-700 dark:text-gray-300 leading-relaxed">{item.realJob}</span>
                            </div>
                          )}
                          {item.planFinishAct && (
                            <div>
                              <span className="text-muted-foreground dark:text-gray-400 font-medium">计划完成成果：</span>
                              <span className="text-gray-700 dark:text-gray-300 leading-relaxed">{item.planFinishAct}</span>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

// ============= 页面入口：日报 / 周报 切换（选项卡与日期选择器同行） =============
export function WorkReportPage() {
  const [reportType, setReportType] = useState<'daily' | 'weekly'>('daily')

  return (
    <div className="space-y-4 px-24 py-4">
      {reportType === 'daily'
        ? <DailyReportView onReportTypeChange={setReportType} />
        : <WeeklyReportView onReportTypeChange={setReportType} />}
    </div>
  )
}
