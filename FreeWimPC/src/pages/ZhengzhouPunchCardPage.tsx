import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Search, Loader2, ChevronUp, ChevronDown, FileText } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { getPunchCardQuery } from '@/api/attendance'

const DEVICES = [
  { sn: 'COIV222160843', alias: '郑州' },
  { sn: 'COIV222160836', alias: '武汉' },
  { sn: 'COIV222160767', alias: '济南' },
  { sn: 'COIV221860566', alias: '大厅西' },
  { sn: 'COIV221860567', alias: '大厅东' },
  { sn: 'COIV221860451', alias: '研发大楼负一楼' },
  { sn: '7384233540001', alias: '研发大楼一楼' },
]

interface PunchItem { ename: string; startTime: string; endTime: string }

const SortTh = ({ label, field, sortField, sortOrder, onSort }: { label: string; field: number; sortField: number; sortOrder: 'asc' | 'desc'; onSort: (f: number) => void }) => (
  <th className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase bg-transparent cursor-pointer hover:text-blue-600" onClick={() => onSort(field)}>
    <span className="inline-flex items-center justify-center gap-1">{label}{sortField === field && (sortOrder === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}</span>
  </th>
)

const formatTime = (dt: string) => {
  if (!dt) return '-'
  try {
    const d = new Date(dt.replace('T', ' '))
    if (isNaN(d.getTime())) return '-'
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`
  } catch { return '-' }
}

export function ZhengzhouPunchCardPage() {
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<PunchItem[]>([])
  const [date, setDate] = useState('')
  const [sn, setSn] = useState('COIV222160843')
  const [sortField, setSortField] = useState(-1)
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc')

  useEffect(() => {
    setDate(new Date().toISOString().split('T')[0])
  }, [])

  useEffect(() => {
    if (date) loadData()
  }, [date])

  const loadData = async () => {
    setLoading(true)
    try {
      const res = await getPunchCardQuery(date, sn) as unknown as { items: PunchItem[] }
      setData(res?.items || [])
    } catch (e) { console.error('Failed:', e); setData([]) }
    finally { setLoading(false) }
  }

  const handleSearch = () => loadData()

  const handleSort = (field: number) => {
    if (sortField === field) setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortOrder('asc') }
  }

  const sortedData = [...data].sort((a, b) => {
    if (sortField === 0) {
      const v1 = a.ename || '', v2 = b.ename || ''
      return sortOrder === 'asc' ? v1.localeCompare(v2, 'zh-CN') : v2.localeCompare(v1, 'zh-CN')
    }
    if (sortField === 1) {
      const v1 = a.startTime ? new Date(a.startTime).getTime() : 0, v2 = b.startTime ? new Date(b.startTime).getTime() : 0
      return sortOrder === 'asc' ? v1 - v2 : v2 - v1
    }
    if (sortField === 2) {
      const v1 = a.endTime ? new Date(a.endTime).getTime() : 0, v2 = b.endTime ? new Date(b.endTime).getTime() : 0
      return sortOrder === 'asc' ? v1 - v2 : v2 - v1
    }
    return 0
  })

  return (
    <div className="space-y-4 px-24 py-4">
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <Input type="date" value={date} onChange={e => setDate(e.target.value)} className="w-36 h-8 dark:bg-gray-700 dark:border-gray-600" />
          <select value={sn} onChange={e => setSn(e.target.value)} className="h-8 px-3 rounded-md border border-input bg-background dark:bg-gray-700 dark:border-gray-600 text-sm">
            {DEVICES.map(d => <option key={d.sn} value={d.sn}>{d.alias}</option>)}
          </select>
          <Button onClick={handleSearch} size="sm" disabled={loading}><Search className="w-3 h-3 mr-1" />查询</Button>
        </div>
      </Card>

      <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
        {loading ? <div className="flex items-center justify-center py-16"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div> : (
          <>
            <div className="overflow-x-auto bg-white/40 dark:bg-gray-800/40">
              <table className="w-full text-sm">
                <thead><tr className="bg-gradient-to-r from-blue-100 to-purple-100/50 dark:from-gray-700/50 dark:to-purple-900/50 border-b border-blue-200/30 dark:border-purple-800/30">
                  <SortTh label="姓名" field={0} sortField={sortField} sortOrder={sortOrder} onSort={handleSort} />
                  <SortTh label="上班时间" field={1} sortField={sortField} sortOrder={sortOrder} onSort={handleSort} />
                  <SortTh label="下班时间" field={2} sortField={sortField} sortOrder={sortOrder} onSort={handleSort} />
                </tr></thead>
                <tbody>
                  {sortedData.map((item, i) => (
                    <motion.tr key={`${item.ename}-${i}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.015, 0.4) }}
                      className="bg-transparent hover:bg-white/50 dark:hover:bg-gray-700/50 transition-all duration-200 border-b border-gray-100/30 dark:border-gray-700/20">
                      <td className="px-4 py-3.5 text-center font-medium text-gray-900 dark:text-white">{item.ename || '-'}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs text-gray-600 dark:text-gray-300">{formatTime(item.startTime)}</td>
                      <td className="px-4 py-3.5 text-center font-mono text-xs text-gray-600 dark:text-gray-300">{formatTime(item.endTime)}</td>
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
