import { useState, useEffect, useRef, useMemo } from 'react'
import { motion } from 'framer-motion'
import { Search, FileText, Loader2, ArrowUpDown } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { queryLeaveStatAbnormal, type LeaveStatItem } from '@/api/leave'

const leaveTypeLabels: Record<string, { label: string; color: string }> = {
  compensatedLeave: { label: '调休', color: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' },
  personalLeave: { label: '事假', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
  sickLeave: { label: '病假', color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' },
  marriageLeave: { label: '婚假', color: 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400' },
  bereavement: { label: '丧假', color: 'bg-gray-100 text-gray-700 dark:bg-gray-900/30 dark:text-gray-400' },
  maternityLeave: { label: '产假', color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400' },
  prenatalCheckup: { label: '产检假', color: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400' },
  paternityLeave: { label: '陪产假', color: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' },
  nursingLeave: { label: '哺乳假', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
  travelLeave: { label: '路程假', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' },
}

const leaveTypeKeys = Object.keys(leaveTypeLabels)

function getDefaultDateRange(): RangeValue {
  const end = new Date()
  const start = new Date(end.getFullYear(), 0, 1)
  return { start, end }
}

type SortField = 'user_name' | 'compensatedLeave' | 'personalLeave' | 'sickLeave' | 'marriageLeave' | 'bereavement' | 'maternityLeave' | 'prenatalCheckup' | 'paternityLeave' | 'nursingLeave' | 'travelLeave' | 'missingCardDays' | 'earlyLeaveDays' | 'supplementCardDays' | 'total_days'
type SortOrder = 'asc' | 'desc'

export function LeaveStatPage() {
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<LeaveStatItem[]>([])
  const [dateRange, setDateRange] = useState<RangeValue>(getDefaultDateRange)
  const [orgName, setOrgName] = useState('管网产品组')
  const [applicant, setApplicant] = useState('')
  const [sortField, setSortField] = useState<SortField>('total_days')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')

  const dateRangeRef = useRef(dateRange)
  dateRangeRef.current = dateRange

  const fmt = (d: Date | null | undefined) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''

  const fetchData = async () => {
    if (loading) return
    setLoading(true)

    const range = dateRangeRef.current

    try {
      const res = await queryLeaveStatAbnormal({
        startDate: fmt(range.start),
        endDate: fmt(range.end),
        departmentName: orgName || undefined,
        applicantName: applicant || undefined
      }) as unknown as { rows: LeaveStatItem[] }
      setData(res.rows || [])
    } catch (e) {
      console.error('Failed to fetch:', e)
      setData([])
    } finally {
      setLoading(false)
    }
  }

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortOrder(field === 'user_name' ? 'asc' : 'desc')
    }
  }

  const handleSearch = () => { fetchData() }

  const getSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown className="w-3 h-3 ml-1 opacity-30 inline" />
    return <ArrowUpDown className={`w-3 h-3 ml-1 inline ${sortOrder === 'asc' ? 'rotate-180' : ''}`} />
  }

  // 排序后的数据
  const sortedData = useMemo(() => [...data].sort((a, b) => {
    let aVal: string | number = a[sortField as keyof LeaveStatItem] as number ?? 0
    let bVal: string | number = b[sortField as keyof LeaveStatItem] as number ?? 0
    if (sortField === 'user_name') {
      aVal = a.user_name || ''
      bVal = b.user_name || ''
      return sortOrder === 'asc' ? String(aVal).localeCompare(String(bVal)) : String(bVal).localeCompare(String(aVal))
    }
    return sortOrder === 'asc' ? Number(aVal) - Number(bVal) : Number(bVal) - Number(aVal)
  }), [data, sortField, sortOrder])

  // 初始加载
  useEffect(() => {
    fetchData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const SortableHeader = ({ field, label }: { field: SortField; label: string }) => (
    <th
      className="px-2 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase bg-transparent cursor-pointer hover:bg-blue-50/50 dark:hover:bg-purple-900/30"
      onClick={() => handleSort(field)}
    >
      <span className="inline-flex items-center">{label}{getSortIcon(field)}</span>
    </th>
  )

  return (
    <div className="space-y-4 px-24 py-4">
      <Card className="p-4 bg-gradient-to-r from-blue-50 via-purple-50 to-pink-50 dark:from-gray-800 dark:via-purple-900/30 dark:to-pink-900/30">
        <div className="flex flex-wrap items-center gap-4">
          <Calendar value={dateRange} onChange={v => v && setDateRange(v)} />
          <Input placeholder="部门" value={orgName} onChange={e => setOrgName(e.target.value)} className="w-36 h-8 dark:bg-gray-700 dark:border-gray-600" />
          <Input placeholder="申请人" value={applicant} onChange={e => setApplicant(e.target.value)} className="w-32 h-8 dark:bg-gray-700 dark:border-gray-600" />
          <Button onClick={handleSearch} size="sm" disabled={loading}><Search className="w-3 h-3 mr-1" />查询</Button>
        </div>
      </Card>

      <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 className="w-10 h-10 animate-spin text-primary" /></div>
        ) : (
          <>
            <div className="overflow-x-auto bg-white/40 dark:bg-gray-800/40">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gradient-to-r from-blue-100 to-purple-100/50 dark:from-gray-700/50 dark:to-purple-900/50 border-b border-blue-200/30 dark:border-purple-800/30">
                    <SortableHeader field="user_name" label="姓名" />
                    <SortableHeader field="compensatedLeave" label="调休" />
                    <SortableHeader field="personalLeave" label="事假" />
                    <SortableHeader field="sickLeave" label="病假" />
                    <SortableHeader field="marriageLeave" label="婚假" />
                    <SortableHeader field="bereavement" label="丧假" />
                    <SortableHeader field="maternityLeave" label="产假" />
                    <SortableHeader field="prenatalCheckup" label="产检假" />
                    <SortableHeader field="paternityLeave" label="陪产假" />
                    <SortableHeader field="nursingLeave" label="哺乳假" />
                    <SortableHeader field="travelLeave" label="路程假" />
                    <SortableHeader field="missingCardDays" label="缺卡天数" />
                    <SortableHeader field="earlyLeaveDays" label="早退天数" />
                    <SortableHeader field="supplementCardDays" label="补卡天数" />
                    <SortableHeader field="total_days" label="合计" />
                  </tr>
                </thead>
                <tbody>
                  {sortedData.map((item, i) => (
                    <motion.tr key={item.user_name} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.015, 0.4) }}
                      className="group bg-transparent hover:bg-gradient-to-r hover:from-blue-50/80 hover:to-purple-50/80 dark:hover:from-blue-900/20 dark:hover:to-purple-900/20 transition-all duration-200 border-b border-blue-100/20 dark:border-gray-700/20"
                    >
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-green-500 to-teal-500 text-white text-xs font-medium shadow-sm">{item.user_name?.charAt(0) || '-'}</span>
                        <span className="ml-2 font-medium text-gray-900 dark:text-white">{item.user_name || '-'}</span>
                      </td>
                      {leaveTypeKeys.map(k => {
                        const val = item[k as keyof LeaveStatItem] as number
                        return (
                          <td key={k} className="px-2 py-3.5 text-center">
                            {val > 0 ? (
                              <span className={`inline-block min-w-[2.5rem] px-2 py-1 rounded-full ${leaveTypeLabels[k].color} font-mono text-sm`}>
                                {val}
                              </span>
                            ) : (
                              <span className="text-gray-300 dark:text-gray-600">-</span>
                            )}
                          </td>
                        )
                      })}
                      <td className="px-2 py-3.5 text-center">
                        {item.missingCardDays > 0 ? (
                          <span className="inline-block min-w-[2.5rem] px-2 py-1 rounded-full bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 font-mono text-sm">
                            {item.missingCardDays}
                          </span>
                        ) : (
                          <span className="text-gray-300 dark:text-gray-600">-</span>
                        )}
                      </td>
                      <td className="px-2 py-3.5 text-center">
                        {item.earlyLeaveDays > 0 ? (
                          <span className="inline-block min-w-[2.5rem] px-2 py-1 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 font-mono text-sm">
                            {item.earlyLeaveDays}
                          </span>
                        ) : (
                          <span className="text-gray-300 dark:text-gray-600">-</span>
                        )}
                      </td>
                      <td className="px-2 py-3.5 text-center">
                        {item.supplementCardDays > 0 ? (
                          <span className="inline-block min-w-[2.5rem] px-2 py-1 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 font-mono text-sm">
                            {item.supplementCardDays}
                          </span>
                        ) : (
                          <span className="text-gray-300 dark:text-gray-600">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="inline-block min-w-[2.5rem] px-2 py-1 rounded-full bg-gradient-to-r from-blue-500 to-purple-500 text-white font-mono text-sm font-medium">
                          {item.total_days}
                        </span>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            {loading && <div className="py-4 text-center"><div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 dark:bg-gray-700/50"><Loader2 className="w-4 h-4 animate-spin text-gray-500" /><span className="text-sm font-light text-gray-500">加载中...</span></div></div>}
            {!loading && data.length === 0 && <div className="flex flex-col items-center justify-center py-16"><div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center mb-4"><FileText className="w-8 h-8 text-gray-400" /></div><p className="text-sm font-light text-gray-400 dark:text-gray-500">暂无数据</p></div>}
          </>
        )}
      </Card>
    </div>
  )
}