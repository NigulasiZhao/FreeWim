import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Search, Loader2, ChevronUp, ChevronDown, FileText } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { getPmisWorkTime } from '@/api/report'

interface PmisWorkTimeItem {
  userName: string
  checkName: string
  orgName: string
  workTime: number
  lateTime: number
  earlyTime: number
  lackTime: number
  absenteeismTime: number
  outTime: number
  workOverTime: number
  travelTime: number
  leaveTime: number
  restLeaveTime: number
}

const SortTh = ({ label, field, sortField, sortOrder, onSort }: {
  label: string; field: string; sortField: string; sortOrder: 'asc' | 'desc'; onSort: (f: string) => void
}) => (
  <th className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase bg-transparent cursor-pointer hover:text-blue-600" onClick={() => onSort(field)}>
    <span className="inline-flex items-center justify-center gap-1">
      {label}{sortField === field && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
    </span>
  </th>
)

const fmtNum = (v: number) => v > 0 ? v.toFixed(1) : '-'

export function PmisWorkTimePage() {
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<PmisWorkTimeItem[]>([])
  const [dateRange, setDateRange] = useState<RangeValue | null>(null)
  const [sortField, setSortField] = useState('workTime')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  const fmt = (d: Date | null | undefined) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''

  const fetchData = async () => {
    if (!dateRange?.start || !dateRange?.end) return
    setLoading(true)
    try {
      const res = await getPmisWorkTime({
        startDate: fmt(dateRange.start),
        endDate: fmt(dateRange.end),
        orderField: sortField
      }) as unknown as { records: PmisWorkTimeItem[] }
      setData(res?.records || [])
    } catch (e: any) {
      console.error('Failed:', e)
      // request.ts treats code !== 0 as error, but PMIS returns code: 200
      const records = e?.response?.data?.records || e?.response?.records || []
      setData(records)
    }
    finally { setLoading(false) }
  }

  const handleSearch = () => fetchData()

  const handleSort = (field: string) => {
    if (sortField === field) setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortOrder('desc') }
    fetchData()
  }

  useEffect(() => {
    const today = new Date()
    const end = new Date(today); end.setDate(end.getDate() - 1)
    const start = new Date(today.getFullYear(), 0, 1)
    setDateRange({ start, end })
  }, [])

  useEffect(() => {
    if (dateRange?.start && dateRange?.end) fetchData()
  }, [dateRange])

  const sortedData = [...data].sort((a, b) => {
    const v1 = a[sortField as keyof PmisWorkTimeItem] ?? 0
    const v2 = b[sortField as keyof PmisWorkTimeItem] ?? 0
    return sortOrder === 'asc' ? (v1 > v2 ? 1 : -1) : (v1 < v2 ? 1 : -1)
  })

  const totalWorkTime = data.reduce((s, i) => s + (i.workTime || 0), 0)
  const totalOvertime = data.reduce((s, i) => s + (i.workOverTime || 0), 0)

  const cols = [
    { label: '姓名', field: 'userName' },
    { label: '考勤组', field: 'checkName' },
    { label: '部门', field: 'orgName' },
    { label: '工时', field: 'workTime' },
    { label: '迟到', field: 'lateTime' },
    { label: '早退', field: 'earlyTime' },
    { label: '缺勤', field: 'lackTime' },
    { label: '旷工', field: 'absenteeismTime' },
    { label: '出差', field: 'outTime' },
    { label: '加班', field: 'workOverTime' },
    { label: '出差时长', field: 'travelTime' },
    { label: '请假', field: 'leaveTime' },
    { label: '调休', field: 'restLeaveTime' },
  ]

  return (
    <div className="space-y-4 px-24 py-4">
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <Calendar value={dateRange} onChange={setDateRange} />
          <Button onClick={handleSearch} size="sm" disabled={loading}><Search className="w-3 h-3 mr-1" />查询</Button>
        </div>
      </Card>

      <div className="flex gap-4 flex-wrap">
        <div className="flex-1 min-w-[160px] bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50 rounded-xl p-4">
          <div className="text-xs text-gray-500 dark:text-gray-400">总人数</div>
          <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">{data.length}</div>
        </div>
        <div className="flex-1 min-w-[160px] bg-gradient-to-br from-purple-100 via-violet-50 to-indigo-100 dark:from-gray-800 dark:via-purple-900/40 dark:to-indigo-900/40 border border-purple-200/50 dark:border-purple-700/50 rounded-xl p-4">
          <div className="text-xs text-gray-500 dark:text-gray-400">总工时</div>
          <div className="text-2xl font-bold text-purple-600 dark:text-purple-400">{totalWorkTime.toFixed(1)}</div>
        </div>
        <div className="flex-1 min-w-[160px] bg-gradient-to-br from-violet-100 via-purple-50 to-fuchsia-100 dark:from-gray-800 dark:via-violet-900/40 dark:to-fuchsia-900/40 border border-violet-200/50 dark:border-violet-700/50 rounded-xl p-4">
          <div className="text-xs text-gray-500 dark:text-gray-400">总加班</div>
          <div className="text-2xl font-bold text-violet-600 dark:text-violet-400">{totalOvertime.toFixed(1)}</div>
        </div>
      </div>

      <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
        {loading ? <div className="flex items-center justify-center py-16"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div> : (
          <>
            <div className="overflow-x-auto bg-white/40 dark:bg-gray-800/40">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gradient-to-r from-blue-100 to-purple-100/50 dark:from-gray-700/50 dark:to-purple-900/50 border-b border-blue-200/30 dark:border-purple-800/30">
                    {cols.map(col => (
                      <SortTh key={col.field} label={col.label} field={col.field} sortField={sortField} sortOrder={sortOrder} onSort={handleSort} />
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedData.map((item, i) => (
                    <motion.tr key={`${item.userName}-${i}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.015, 0.4) }}
                      className="bg-transparent hover:bg-white/50 dark:hover:bg-gray-700/50 transition-all duration-200 border-b border-gray-100/30 dark:border-gray-700/20">
                      <td className="px-4 py-3.5 text-center font-semibold text-gray-800 dark:text-gray-100">{item.userName || '-'}</td>
                      <td className="px-4 py-3.5 text-center"><span className="px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400">{item.checkName || '-'}</span></td>
                      <td className="px-4 py-3.5 text-center text-gray-600 dark:text-gray-300">{item.orgName || '-'}</td>
                      <td className="px-4 py-3.5 text-center font-mono font-bold text-blue-600 dark:text-blue-400">{fmtNum(item.workTime)}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-red-600 dark:text-red-400">{item.lateTime > 0 ? fmtNum(item.lateTime) : '-'}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-red-600 dark:text-red-400">{item.earlyTime > 0 ? fmtNum(item.earlyTime) : '-'}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-gray-600 dark:text-gray-300">{fmtNum(item.lackTime)}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-gray-600 dark:text-gray-300">{fmtNum(item.absenteeismTime)}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-gray-600 dark:text-gray-300">{fmtNum(item.outTime)}</td>
                      <td className="px-4 py-3.5 text-center font-mono font-bold text-purple-600 dark:text-purple-400">{fmtNum(item.workOverTime)}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-gray-600 dark:text-gray-300">{fmtNum(item.travelTime)}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-gray-600 dark:text-gray-300">{fmtNum(item.leaveTime)}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-gray-600 dark:text-gray-300">{fmtNum(item.restLeaveTime)}</td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.length === 0 && <div className="flex flex-col items-center justify-center py-16"><div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center mb-4"><FileText className="w-8 h-8 text-gray-400" /></div><p className="text-sm font-light text-gray-400 dark:text-gray-500">暂无数据</p></div>}
          </>
        )}
      </Card>
    </div>
  )
}
