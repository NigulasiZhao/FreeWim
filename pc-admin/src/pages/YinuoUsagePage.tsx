import { useState, useCallback, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { Search, Loader2, ChevronUp, ChevronDown, ArrowLeft, FileText } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { getOrgPage, getPersonPage } from '@/api/report'

const ORG_IDS = ["1", "2", "11", "60", "58", "53", "38", "35", "34", "14", "9", "52", "48", "32", "24", "22", "8", "56", "108", "109", "5", "80", "71", "105", "106", "3", "43", "33", "23", "15", "7", "6", "59", "57", "51", "77", "47", "46", "45", "44", "42", "41", "31", "30", "29", "26", "25", "21", "19", "18", "17", "13", "4", "49", "79", "76", "73", "69", "67", "40", "70", "39", "78", "68", "20", "72", "65", "62", "107", "104", "1762768804865126401", "1759130558729895938", "1754062725373243393", "1754063095117918209", "1840657742874861569", "1887766346995871745"]

interface OrgRow { orgId: string; orgNameAll: string; onlineRate: number; personNum: number; onlineNum: number; useRate: number; sendMessageTotal: number; sendMessagePersonNum: number; staDay: string }
interface PersonRow { userName: string; staDay: string; pcDurationH: number; sendMessageTotal: number; sn: string; appOnlineNum: number; installDesktop: number; installApp: number; pcVersion: string; nativeVersion: string }

const SortTh = ({ label, field, sortField, sortOrder, onSort }: { label: string; field: string; sortField: string; sortOrder: 'asc' | 'desc'; onSort: (f: string) => void }) => (
  <th className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase bg-transparent cursor-pointer hover:text-blue-600" onClick={() => onSort(field)}>
    <span className="inline-flex items-center justify-center gap-1">{label}{sortField === field && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}</span>
  </th>
)

const fmtDate = (d: string) => d?.split(' ')[0] || '-'

const CellRenderers: Record<string, (val: unknown) => React.ReactNode> = {
  orgNameAll: (v) => String(v).split('>').pop() || '-',
  onlineRate: (v) => <div className="flex items-center gap-2"><span>{Number(v).toFixed(1)}%</span><div className="w-12 h-1.5 bg-gray-200 dark:bg-gray-600 rounded-full overflow-hidden"><div className="h-full bg-blue-600 rounded-full" style={{ width: `${v}%` }} /></div></div>,
  useRate: (v) => <div className="flex items-center gap-2"><span>{Number(v).toFixed(1)}%</span><div className="w-12 h-1.5 bg-gray-200 dark:bg-gray-600 rounded-full overflow-hidden"><div className="h-full bg-blue-600 rounded-full" style={{ width: `${v}%` }} /></div></div>,
  pcDurationH: (v) => <span className="font-mono text-sm text-blue-600 dark:text-blue-400">{Number(v || 0).toFixed(1)}</span>,
  installDesktop: (v) => <span className={`px-2 py-0.5 rounded-full text-xs ${v == 1 ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'}`}>{v == 1 ? '已安装' : '未发现'}</span>,
  installApp: (v) => <span className={`px-2 py-0.5 rounded-full text-xs ${v == 1 ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'}`}>{v == 1 ? '已安装' : '未发现'}</span>,
  sendMessageTotal: (v) => Number(v) > 0 ? <span className="font-mono text-sm text-green-600 dark:text-green-400">{String(v)}</span> : '-',
  staDay: (v) => <span className="font-mono text-xs text-gray-600 dark:text-gray-300">{fmtDate(String(v))}</span>,
}

const deptCols = [
  { label: '部门名称', key: 'orgNameAll' }, { label: '上线率', key: 'onlineRate' }, { label: '总人数', key: 'personNum' },
  { label: '上线数', key: 'onlineNum' }, { label: '使用占比', key: 'useRate' }, { label: '消息总量', key: 'sendMessageTotal' },
  { label: '发送人数', key: 'sendMessagePersonNum' }, { label: '日期', key: 'staDay' },
]
const personCols = [
  { label: '姓名', key: 'userName' }, { label: '日期', key: 'staDay' }, { label: '时长(H)', key: 'pcDurationH' },
  { label: '消息', key: 'sendMessageTotal' }, { label: '工号', key: 'sn' }, { label: '上线次数', key: 'appOnlineNum' },
  { label: '桌面端', key: 'installDesktop' }, { label: '移动端', key: 'installApp' },
]

export function YinuoUsagePage() {
  const [mode, setMode] = useState<'dept' | 'user'>('dept')
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [data, setData] = useState<(OrgRow | PersonRow)[]>([])
  const [dateRange, setDateRange] = useState<RangeValue | null>(null)
  const [sortField, setSortField] = useState('onlineRate')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  const dateRangeRef = useRef(dateRange)
  dateRangeRef.current = dateRange
  const fmt = (d: Date | null | undefined) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''

  const fetchData = useCallback(async (isReset: boolean, fetchMode: 'dept' | 'user' = mode, orgId?: string | null) => {
    if (loading && !isReset) return
    setLoading(true)
    const range = dateRangeRef.current
    if (!range?.start || !range?.end) { setLoading(false); setInitialLoading(false); return }
    const start = fmt(range.start) + ' 00:00:00', end = fmt(range.end) + ' 23:59:59'
    try {
      const res = fetchMode === 'dept'
        ? await getOrgPage({ startTime: start, endTime: end, orgIds: ORG_IDS }) as unknown as { rows: OrgRow[] }
        : await getPersonPage({ startTime: start, endTime: end, orgIds: [orgId!] }) as unknown as { rows: PersonRow[] }
      setData(res?.rows || [])
    } catch (e) { console.error('Failed to fetch:', e); if (isReset) setData([]) }
    finally { setLoading(false); setInitialLoading(false) }
  }, [loading, mode])

  const handleSearch = () => { setMode('dept'); setSortField('onlineRate'); setSortOrder('desc'); fetchData(true, 'dept', null) }
  const handleSort = (field: string) => { setSortField(field); setSortOrder(sortField === field ? (sortOrder === 'asc' ? 'desc' : 'asc') : 'desc') }
  const showUser = (orgId: string) => { setData([]); fetchData(true, 'user', orgId); setMode('user'); setSortField('pcDurationH'); setSortOrder('desc') }
  const backToDept = () => { fetchData(true, 'dept', null); setMode('dept'); setSortField('onlineRate'); setSortOrder('desc'); setData([]) }

  useEffect(() => {
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1)
    setDateRange({ start: yesterday, end: yesterday })
  }, [])

  useEffect(() => {
    if (dateRange?.start && dateRange?.end) fetchData(true)
  }, [dateRange])

  const cols = mode === 'dept' ? deptCols : personCols
  const sortedData = [...data].sort((a, b) => {
    const v1 = (a as unknown as Record<string, unknown>)[sortField] ?? 0, v2 = (b as unknown as Record<string, unknown>)[sortField] ?? 0
    return sortOrder === 'asc' ? (v1 > v2 ? 1 : -1) : (v1 < v2 ? 1 : -1)
  })

  return (
    <div className="space-y-4 px-24 py-4">
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <Calendar value={dateRange} onChange={setDateRange} />
          <Button onClick={handleSearch} size="sm" disabled={loading}><Search className="w-3 h-3 mr-1" />查询</Button>
          <div className="flex-1" />
          {mode === 'user' && <Button onClick={backToDept} size="sm" variant="outline" className="h-8"><ArrowLeft className="w-3 h-3 mr-1" />返回部门</Button>}
        </div>
      </Card>
      <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
        {initialLoading ? <div className="flex items-center justify-center py-16"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div> : (
          <>
            <div className="overflow-x-auto bg-white/40 dark:bg-gray-800/40">
              <table className="w-full text-sm">
                <thead><tr className="bg-gradient-to-r from-blue-100 to-purple-100/50 dark:from-gray-700/50 dark:to-purple-900/50 border-b border-blue-200/30 dark:border-purple-800/30">{cols.map(col => <SortTh key={col.key} label={col.label} field={col.key} sortField={sortField} sortOrder={sortOrder} onSort={handleSort} />)}</tr></thead>
                <tbody>
                  {sortedData.map((item, i) => (
                    <motion.tr key={`${(item as OrgRow).orgId || (item as PersonRow).userName}-${(item as PersonRow).staDay || i}`}
                      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.015, 0.4) }}
                      onClick={() => mode === 'dept' && showUser((item as OrgRow).orgId)}
                      className={`bg-transparent hover:bg-white/50 dark:hover:bg-gray-700/50 transition-all duration-200 border-b border-gray-100/30 dark:border-gray-700/20 ${mode === 'dept' ? 'cursor-pointer' : ''}`}>
                      {cols.map(col => <td key={col.key} className="px-4 py-3.5 text-center">{CellRenderers[col.key] ? CellRenderers[col.key]((item as unknown as Record<string, unknown>)[col.key]) : String((item as unknown as Record<string, unknown>)[col.key] ?? '-')}</td>)}
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            {loading && <div className="py-4 text-center"><div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-gray-700/50"><Loader2 className="w-4 h-4 animate-spin text-gray-500" /><span className="text-sm font-light text-gray-500">加载中...</span></div></div>}
            {data.length === 0 && <div className="flex flex-col items-center justify-center py-16"><div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center mb-4"><FileText className="w-8 h-8 text-gray-400" /></div><p className="text-sm font-light text-gray-400 dark:text-gray-500">暂无数据</p></div>}
          </>
        )}
      </Card>
    </div>
  )
}
