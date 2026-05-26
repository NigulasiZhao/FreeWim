import { useEffect, useState, useCallback, useRef } from 'react'
import { motion } from 'framer-motion'
import { Search, ChevronUp, ChevronDown, User, Loader2, Play } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { Switch } from '@/components/ui/radix-switch'
import { cn, formatNumber } from '@/lib/utils'
import { getRankingOfWorkingHours, getAdvancedWorkHoursStatistics, getUserClockInDetails, getDailyTop20WorkHours, getAdvancedDailyTop20WorkHours } from '@/api/attendance'
import type { AttendanceRecord } from '@/types'
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import * as echarts from 'echarts'

// 普通模式响应
interface NormalStatsItem {
  userId: string
  userName: string
  orgName: string
  totalWorkHours: number
  workRank: number
  workSurpassedCount: number
  workSurpassedPercent: number
  totalOvertime: number
  overtimeRank: number
  overtimeSurpassedCount: number
  overtimeSurpassedPercent: number
  rankDescription: string
}

// 高级模式响应（匹配后端AdvancedWorkHoursStatisticsOutput）
interface AdvancedStatsItem {
  userId: string
  userName: string
  orgName: string
  userSn: string
  totalActualWorkHours: number  // 实际工作工时
  totalOvertimeHours: number  // 总加班小时数
  outDays: number
  generalLeaveDays: number
  offsetLeaveDays: number
  baseWorkingDays: number
  actualAttendanceDays: number
  delayOvertimeHours: number
  weekendOvertimeHours: number
  dailyAvgWorkHours: number
}

export function WorkHoursPage() {
  const [useAdvanced, setUseAdvanced] = useState(false)
  const [loading, setLoading] = useState(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [normalData, setNormalData] = useState<NormalStatsItem[]>([])
  const [advancedData, setAdvancedData] = useState<AdvancedStatsItem[]>([])
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [selectedUser, setSelectedUser] = useState<{ id: string; name: string } | null>(null)
  const [userDetails, setUserDetails] = useState<AttendanceRecord[]>([])
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [lastMode, setLastMode] = useState(false) // 跟踪上次的模式，用于检测模式切换
  const [showAnimation, setShowAnimation] = useState(false)
  const rows = 50
  const tableRef = useRef<HTMLDivElement>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const initialFetchCalled = useRef(false)
  const pageRef = useRef(1)  // 用 ref 跟踪页码，确保立即读到最新值

  // 获取当年1月1日
  const getYearStart = () => {
    const d = new Date()
    d.setMonth(0, 1)
    d.setHours(0, 0, 0, 0)
    return d
  }

  // 获取当年12月31日
  const getYearEnd = () => {
    const d = new Date()
    d.setMonth(11, 31)
    d.setHours(23, 59, 59, 999)
    return d
  }

  // 获取昨天
  const getYesterday = () => {
    const d = new Date()
    d.setDate(d.getDate() - 1)
    d.setHours(23, 59, 59, 999)
    return d
  }

  // 筛选条件 - 初始为 undefined，让用户自己选择范围
  const [dateRange, setDateRange] = useState<RangeValue | null>(null)
  const [orgName, setOrgName] = useState('')
  const [userName, setUserName] = useState('')
  const [order, setOrder] = useState('totalWorkHours')
  const [sort, setSort] = useState<'asc' | 'desc'>('desc')

  const fetchData = useCallback(async (isReset = false, overrideDateRange?: RangeValue | null, explicitMode?: boolean) => {
    if (loading && !isReset) return

    // 立即确定当前要请求的页码（用 ref 确保立即读到最新值）
    let currentPage;
    if (isReset) {
      currentPage = 1;
      pageRef.current = 1;
      setPage(1);
      setHasMore(true);
    } else {
      currentPage = pageRef.current + 1;
      pageRef.current = currentPage;
      setPage(currentPage);
    }
    setLoading(true)

    // 检测是否是模式切换后的首次加载
    // explicitMode参数用于在handleAdvancedToggle中直接传递新模式，避免状态延迟问题
    const targetMode = explicitMode !== undefined ? explicitMode : useAdvanced

    const rangeToUse = overrideDateRange ?? dateRange
    const formatDate = (d: Date | null | undefined) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''

    try {
      const params = {
        startTime: formatDate(rangeToUse?.start),
        endTime: formatDate(rangeToUse?.end),
        orgName: orgName || undefined,
        userName: userName || undefined,
        page: currentPage,
        rows,
        order,
        sort
      }

      if (targetMode) {
        const res = await getAdvancedWorkHoursStatistics(params)
        const list = res as unknown as AdvancedStatsItem[]
        if (isReset) {
          setAdvancedData(list)
        } else {
          setAdvancedData(prev => [...prev, ...list])
        }
        setHasMore(list.length >= rows)
      } else {
        const res = await getRankingOfWorkingHours(params)
        const list = res as unknown as NormalStatsItem[]
        if (isReset) {
          setNormalData(list)
        } else {
          setNormalData(prev => [...prev, ...list])
        }
        setHasMore(list.length >= rows)
      }
    } catch (error) {
      console.error('Failed to fetch:', error)
    } finally {
      setLoading(false)
      setInitialLoading(false)
      // 更新lastMode以反映当前模式
      setLastMode(targetMode)
    }
  }, [dateRange, orgName, userName, order, sort, useAdvanced, loading, lastMode])

  // 仅在点击搜索按钮时获取数据，不在日期选择时自动刷新
  // dateRange 变化时不自动触发，只在点击搜索按钮时刷新

  // 初始加载时使用默认日期（当年）
  useEffect(() => {
    if (initialFetchCalled.current) return
    initialFetchCalled.current = true

    // 设置默认日期范围
    const defaultRange = { start: getYearStart(), end: getYearEnd() }
    setDateRange(defaultRange)
    // 初始加载数据，使用明确的日期
    setInitialLoading(true)
    fetchData(true, defaultRange)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 滚动加载更多数据
  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !initialLoading) {
          fetchData(false)
        }
      },
      { rootMargin: '200px' }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasMore, initialLoading])

  const fetchUserDetails = async (userId: string, userName: string) => {
    setSelectedUser({ id: userId, name: userName })
    setDetailsLoading(true)
    const formatDate = (d: Date | null | undefined) => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : ''
    try {
      const res = await getUserClockInDetails({
        userId,
        userName,
        startTime: formatDate(dateRange?.start),
        endTime: formatDate(dateRange?.end)
      })
      setUserDetails(res as unknown as AttendanceRecord[])
    } catch (error) {
      console.error('Failed to fetch details:', error)
    } finally {
      setDetailsLoading(false)
    }
  }

  const handleSort = (field: string) => {
    if (order === field) {
      setSort(prev => prev === 'asc' ? 'desc' : 'asc')
    } else {
      setOrder(field)
      setSort('desc')
    }
  }

  const handleSearch = () => {
    setPage(1)
    setHasMore(true)
    setInitialLoading(true)
    fetchData(true, dateRange)
  }

  const handleAdvancedToggle = (checked: boolean) => {
    setUseAdvanced(checked)
    setInitialLoading(true)
    setPage(1)
    // 计算新的日期范围
    const newRange: RangeValue = {
      start: dateRange?.start || getYearStart(),
      end: checked ? getYesterday() : getYearEnd()
    }
    setDateRange(newRange)
    // 使用新范围立即刷新数据，传递新模式以正确检测模式切换
    fetchData(true, newRange, checked)
  }

  const renderRankBadge = (rank: number) => {
    if (rank === 1) return '🏆'
    if (rank === 2) return '🥈'
    if (rank === 3) return '🥉'
    return rank
  }

  return (
    <div className="space-y-4 px-24 py-4">
      {/* 筛选条件 */}
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-3">
          {/* 日期范围 */}
          <Calendar
            value={dateRange}
            onChange={setDateRange}
          />
          {/* 部门 */}
          <Input
            placeholder="部门"
            value={orgName}
            onChange={e => setOrgName(e.target.value)}
            className="w-32 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200 h-8 text-sm"
          />
          {/* 姓名 */}
          <Input
            placeholder="姓名"
            value={userName}
            onChange={e => setUserName(e.target.value)}
            className="w-32 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-200 h-8 text-sm"
          />
          {/* 搜索按钮 */}
          <Button onClick={handleSearch} size="sm" className="h-8">
            <Search className="w-3 h-3 mr-1" />
            搜索
          </Button>
          {/* 分隔线 */}
          <div className="w-px h-6 bg-gray-300 dark:bg-gray-600" />
          {/* 模式切换 */}
          <div className="flex items-center gap-2">
            <Switch
              checked={useAdvanced}
              onCheckedChange={handleAdvancedToggle}
            />
            <span className="text-sm dark:text-gray-300 whitespace-nowrap">高级模式</span>
          </div>
          {/* 分隔线 */}
          <div className="w-px h-6 bg-gray-300 dark:bg-gray-600" />
          {/* 数据演示按钮 */}
          <Button onClick={() => setShowAnimation(true)} size="sm" variant="outline" className="h-8">
            <Play className="w-3 h-3 mr-1" />
            数据演示
          </Button>
        </div>
      </Card>

      {/* 数据表格 */}
      <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
        {/* 初始加载动画 */}
        {initialLoading && (
          <div className="flex items-center justify-center py-16">
            <div className="flex flex-col items-center gap-3">
              <Loader2 className="w-10 h-10 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground dark:text-gray-400">正在加载数据...</p>
            </div>
          </div>
        )}

        {!initialLoading && (
          <>
            <div className="overflow-x-auto bg-white/60 dark:bg-gray-800/60" ref={tableRef}>
              <table className="w-full">
                <thead>
                  <tr className="bg-gradient-to-r from-blue-100 to-purple-100/50 dark:from-gray-700/50 dark:to-purple-900/50 border-b border-blue-200/30 dark:border-purple-800/30">
                    {useAdvanced ? (
                      // 高级模式表头
                      <>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">排名</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">姓名</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">部门</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">出差天数</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">请假天数</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">调休天数</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">实际出勤天数</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">非周末加班</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">周末加班</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">加班时长</th>
                        <th
                          className="px-4 py-3 text-right text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase cursor-pointer hover:text-primary"
                          onClick={() => handleSort('totalWorkHours')}
                        >
                          <span className="inline-flex items-center gap-1">
                            实际工作工时
                            {order === 'totalWorkHours' && (sort === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />)}
                          </span>
                        </th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">日均工时</th>
                      </>
                    ) : (
                      // 普通模式表头
                      <>
                        <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">排名</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">姓名</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">部门</th>
                        <th
                          className="px-4 py-3 text-right text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase cursor-pointer hover:text-primary"
                          onClick={() => handleSort('totalWorkHours')}
                        >
                          <span className="inline-flex items-center gap-1">
                            总工时
                            {order === 'totalWorkHours' && (sort === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />)}
                          </span>
                        </th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">工时排名</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">超过</th>
                        <th
                          className="px-4 py-3 text-right text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase cursor-pointer hover:text-primary"
                          onClick={() => handleSort('totalOvertime')}
                        >
                          <span className="inline-flex items-center gap-1">
                            加班工时
                            {order === 'totalOvertime' && (sort === 'desc' ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />)}
                          </span>
                        </th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">加班排名</th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">超过</th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase">详细描述</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {useAdvanced ? (
                    (advancedData as AdvancedStatsItem[]).map((item, index) => (
                      <motion.tr
                        key={`${item.userId}-${index}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.02 }}
                        className="bg-transparent hover:bg-gradient-to-r hover:from-blue-50/80 hover:to-purple-50/80 dark:hover:from-blue-900/20 dark:hover:to-purple-900/20 cursor-pointer transition-all duration-200 border-b border-blue-100/20 dark:border-gray-700/20"
                        onClick={() => fetchUserDetails(item.userId, item.userName)}
                      >
                        <td className="px-4 py-3 text-center">
                          <span className={cn(
                            'inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold',
                            index === 0 && 'bg-gradient-to-br from-yellow-400 to-orange-500 text-white shadow-lg',
                            index === 1 && 'bg-gradient-to-br from-gray-300 to-gray-400 text-white',
                            index === 2 && 'bg-gradient-to-br from-amber-600 to-amber-700 text-white',
                            index > 2 && 'bg-muted dark:bg-gray-700 text-muted-foreground dark:text-gray-400'
                          )}>
                            {index + 1}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium dark:text-white">{item.userName}</td>
                        <td className="px-4 py-3 text-muted-foreground dark:text-gray-400">{item.orgName || '-'}</td>
                        <td className="px-4 py-3 text-center dark:text-gray-300">{item.outDays ?? 0}</td>
                        <td className="px-4 py-3 text-center dark:text-gray-300">{item.generalLeaveDays ?? 0}</td>
                        <td className="px-4 py-3 text-center dark:text-gray-300">{item.offsetLeaveDays ?? 0}</td>
                        <td className="px-4 py-3 text-center dark:text-gray-300">{item.actualAttendanceDays ?? 0}</td>
                        <td className="px-4 py-3 text-center dark:text-purple-400">{formatNumber(item.delayOvertimeHours ?? 0, 1)}</td>
                        <td className="px-4 py-3 text-center dark:text-purple-400">{formatNumber(item.weekendOvertimeHours ?? 0, 1)}</td>
                        <td className="px-4 py-3 text-center dark:text-purple-400">{formatNumber(item.totalOvertimeHours ?? 0, 1)}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                          {formatNumber(item.totalActualWorkHours ?? 0, 1)}
                        </td>
                        <td className="px-4 py-3 text-center dark:text-gray-300">
                          {formatNumber(item.dailyAvgWorkHours ?? 0, 1)}
                        </td>
                      </motion.tr>
                    ))
                  ) : (
                    (normalData as NormalStatsItem[]).map((item, index) => (
                      <motion.tr
                        key={`${item.userId}-${index}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: index * 0.02 }}
                        className="bg-transparent hover:bg-gradient-to-r hover:from-blue-50/80 hover:to-purple-50/80 dark:hover:from-blue-900/20 dark:hover:to-purple-900/20 cursor-pointer transition-all duration-200 border-b border-blue-100/20 dark:border-gray-700/20"
                        onClick={() => fetchUserDetails(item.userId, item.userName)}
                      >
                        <td className="px-4 py-3">
                          <span className={cn(
                            'inline-flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold',
                            item.workRank === 1 && 'bg-gradient-to-br from-yellow-400 to-orange-500 text-white shadow-lg',
                            item.workRank === 2 && 'bg-gradient-to-br from-gray-300 to-gray-400 text-white',
                            item.workRank === 3 && 'bg-gradient-to-br from-amber-600 to-amber-700 text-white',
                            item.workRank > 3 && 'bg-muted dark:bg-gray-700 text-muted-foreground dark:text-gray-400'
                          )}>
                            {renderRankBadge(item.workRank)}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-medium dark:text-white">{item.userName}</td>
                        <td className="px-4 py-3 text-muted-foreground dark:text-gray-400">{item.orgName || '-'}</td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-blue-600 dark:text-blue-400">
                          {formatNumber(item.totalWorkHours, 1)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="px-2 py-1 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 text-xs font-medium">
                            第{item.workRank}名
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center text-muted-foreground dark:text-gray-400">
                          {item.workSurpassedPercent || 0}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold text-purple-600 dark:text-purple-400">
                          {formatNumber(item.totalOvertime, 1)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="px-2 py-1 rounded-full bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 text-xs font-medium">
                            第{item.overtimeRank}名
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center text-muted-foreground dark:text-gray-400">
                          {item.overtimeSurpassedPercent || 0}%
                        </td>
                        <td className="px-4 py-3 text-muted-foreground dark:text-gray-400 text-sm">
                          {item.rankDescription || '-'}
                        </td>
                      </motion.tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* 无限滚动哨兵元素 */}
            <div ref={sentinelRef} className="h-4" />

            {/* 加载更多 */}
            {loading && (
              <div className="p-4 text-center">
                <div className="inline-flex items-center gap-2 text-muted-foreground dark:text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm">加载中...</span>
                </div>
              </div>
            )}

            {!hasMore && (useAdvanced ? advancedData.length : normalData.length) > 0 && (
              <div className="p-4 text-center text-sm text-muted-foreground dark:text-gray-500">
                没有更多数据了
              </div>
            )}

            {(useAdvanced ? advancedData.length : normalData.length) === 0 && !loading && (
              <div className="p-8 text-center text-muted-foreground dark:text-gray-500">
                暂无数据
              </div>
            )}
          </>
        )}
      </Card>

      {/* 用户详情弹窗 */}
      {selectedUser && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={() => setSelectedUser(null)}>
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-4xl w-full max-h-[85vh] overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="p-4 border-b border-border/20 dark:border-gray-700 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center">
                  <User className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h3 className="font-bold dark:text-white">{selectedUser.name} - 考勤详情</h3>
                  <p className="text-sm text-muted-foreground dark:text-gray-400">打卡明细</p>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedUser(null)}>关闭</Button>
            </div>
            <div className="p-4 overflow-auto max-h-[calc(85vh-80px)]">
              {detailsLoading ? (
                <div className="flex items-center justify-center p-8">
                  <Loader2 className="w-8 h-8 animate-spin text-primary" />
                </div>
              ) : userDetails && userDetails.length > 0 ? (
                <>
                  {/* 统计卡片 */}
                  <div className="grid grid-cols-4 gap-3 mb-4">
                    <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3 text-center">
                      <div className="text-2xl mb-1">📅</div>
                      <div className="text-lg font-bold text-blue-600 dark:text-blue-400">{userDetails.filter(d => (d.workHours as number) > 0).length}天</div>
                      <div className="text-xs text-muted-foreground dark:text-gray-400">打卡天数</div>
                    </div>
                    <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-3 text-center">
                      <div className="text-2xl mb-1">⏱️</div>
                      <div className="text-lg font-bold text-green-600 dark:text-green-400">{userDetails.reduce((sum, d) => sum + ((d.workHours as number) || 0), 0).toFixed(1)}h</div>
                      <div className="text-xs text-muted-foreground dark:text-gray-400">总工时</div>
                    </div>
                    <div className="bg-purple-50 dark:bg-purple-900/20 rounded-lg p-3 text-center">
                      <div className="text-2xl mb-1">📊</div>
                      <div className="text-lg font-bold text-purple-600 dark:text-purple-400">{userDetails.filter(d => (d.workHours as number) > 0).length > 0 ? (userDetails.reduce((sum, d) => sum + ((d.workHours as number) || 0), 0) / userDetails.filter(d => (d.workHours as number) > 0).length).toFixed(1) : 0}h</div>
                      <div className="text-xs text-muted-foreground dark:text-gray-400">日均工时</div>
                    </div>
                    <div className="bg-orange-50 dark:bg-orange-900/20 rounded-lg p-3 text-center">
                      <div className="text-2xl mb-1">🌙</div>
                      <div className="text-lg font-bold text-orange-600 dark:text-orange-400">{(userDetails.reduce((sum, d) => sum + ((d.workOvertime as number) || 0), 0) / 60).toFixed(1)}h</div>
                      <div className="text-xs text-muted-foreground dark:text-gray-400">总加班</div>
                    </div>
                  </div>

                  {/* 每日工时趋势图 */}
                  <div className="mb-4 p-4 bg-gradient-to-br from-gray-50 to-blue-50 dark:from-gray-800/50 dark:to-blue-900/20 rounded-xl border border-gray-200 dark:border-gray-700">
                    <h4 className="text-base font-semibold text-gray-800 dark:text-gray-200 mb-4">每日工时趋势</h4>
                    <ResponsiveContainer width="100%" height={220}>
                      <ComposedChart data={[...userDetails].reverse().map(d => ({
                        date: (d.clockInDate as string || '').slice(5),
                        workHours: (d.workHours as number) || 0,
                        overtimeHours: ((d.workOvertime as number) || 0) / 60
                      }))} margin={{ top: 10, right: 20, bottom: 10, left: -10 }}>
                        <defs>
                          <linearGradient id="workGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#3B82F6" stopOpacity={1} />
                            <stop offset="100%" stopColor="#1E40AF" stopOpacity={0.8} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 12, fill: '#6B7280' }}
                          axisLine={{ stroke: '#D1D5DB' }}
                          tickLine={false}
                          interval="preserveStartEnd"
                        />
                        <YAxis
                          tick={{ fontSize: 12, fill: '#6B7280' }}
                          axisLine={false}
                          tickLine={false}
                          width={40}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'rgba(255,255,255,0.95)',
                            border: '1px solid #E5E7EB',
                            borderRadius: '8px',
                            boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)'
                          }}
                          labelStyle={{ color: '#374151', fontWeight: 600 }}
                          itemStyle={{ color: '#6B7280' }}
                        />
                        <Bar dataKey="workHours" name="工时" fill="url(#workGradient)" radius={[4, 4, 0, 0]} />
                        <Line type="monotone" dataKey="overtimeHours" name="加班" stroke="#F59E0B" strokeWidth={2} dot={{ fill: '#F59E0B', strokeWidth: 2 }} activeDot={{ r: 5 }} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>

                  {/* 详细表格 */}
                  <div className="max-h-80 overflow-y-auto border border-gray-200 dark:border-gray-700 rounded-lg">
                    <table className="w-full">
                      <thead className="sticky top-0 bg-gray-100 dark:bg-gray-800">
                        <tr>
                          <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground uppercase">日期</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground uppercase">星期</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground uppercase">班次/规则</th>
                          <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground uppercase">工时</th>
                          <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground uppercase">加班(h)</th>
                          <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground uppercase">状态</th>
                        </tr>
                      </thead>
                      <tbody>
                        {userDetails.map((record, index) => (
                          <tr key={index} className="border-b border-gray-100 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                            <td className="px-3 py-2 font-mono text-sm dark:text-gray-200">{record.clockInDate}</td>
                            <td className="px-3 py-2 text-sm dark:text-gray-400">{record.dayOfWeek}</td>
                            <td className="px-3 py-2 text-sm dark:text-gray-400">{record.checkInRule || '-'}</td>
                            <td className="px-3 py-2 text-center font-mono font-medium text-blue-600 dark:text-blue-400">
                              {typeof record.workHours === 'number' ? record.workHours.toFixed(1) : '-'}
                            </td>
                            <td className="px-3 py-2 text-center font-mono font-medium text-purple-600 dark:text-purple-400">
                              {typeof record.workOvertime === 'number' && record.workOvertime > 0 ? (record.workOvertime / 60).toFixed(1) : '-'}
                            </td>
                            <td className="px-3 py-2 text-center">
                              {record.isRest === '1' ? (
                                <span className="px-2 py-0.5 rounded text-xs bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400">休息</span>
                              ) : record.isAbsenteeism === '1' ? (
                                <span className="px-2 py-0.5 rounded text-xs bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400">旷工</span>
                              ) : (
                                <div className="flex items-center justify-center gap-1 flex-wrap">
                                  {record.isLate === '1' && <span className="px-2 py-0.5 rounded text-xs bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400">迟到</span>}
                                  {record.isEarly === '1' && <span className="px-2 py-0.5 rounded text-xs bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400">早退</span>}
                                  {record.isOut === '1' && <span className="px-2 py-0.5 rounded text-xs bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">出差</span>}
                                  {record.isLate !== '1' && record.isEarly !== '1' && record.isOut !== '1' && (
                                    <span className="px-2 py-0.5 rounded text-xs bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400">正常</span>
                                  )}
                                </div>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <div className="p-8 text-center text-muted-foreground dark:text-gray-400">
                  暂无打卡数据
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {/* 数据演示弹窗 */}
      {showAnimation && (
        <AnimationModal
          dateRange={dateRange}
          orgName={orgName}
          userName={userName}
          useAdvanced={useAdvanced}
          onClose={() => setShowAnimation(false)}
        />
      )}
    </div>
  )
}

// 数据演示弹窗组件
function AnimationModal({ dateRange, orgName, userName: _userName, useAdvanced, onClose }: { dateRange: RangeValue | null; orgName: string; userName: string; useAdvanced: boolean; onClose: () => void }) {
  const [loading, setLoading] = useState(true)
  const [rawData, setRawData] = useState<{ dates: string[]; data: Record<string, { userName: string; userId: string; orgName: string; workHours: number }[]> } | null>(null)
  const [isPlaying] = useState(true)
  const [isFinished, setIsFinished] = useState(false)
  const chartRef = useRef<HTMLDivElement>(null)
  const chartInst = useRef<echarts.ECharts>()
  const currentValuesRef = useRef<number[]>([])
  const targetValuesRef = useRef<number[]>([])
  const namesRef = useRef<string[]>([])
  const currentIndexRef = useRef(0)
  const animationRef = useRef<number>()
  // 用 ref 跟踪是否已发起过请求，防止 StrictMode 导致的双次请求
  const hasFetchedRef = useRef(false)

  const doFetch = useCallback(async () => {
    if (!dateRange?.start || !dateRange?.end) return

    const formatDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    setLoading(true)
    try {
      // 根据模式选择不同的API接口
      const fetchFn = useAdvanced ? getAdvancedDailyTop20WorkHours : getDailyTop20WorkHours
      const res = await fetchFn({
        startTime: formatDate(dateRange.start),
        endTime: formatDate(dateRange.end),
        ...(orgName ? { orgName } : {})
      })
      setRawData(res as unknown as { dates: string[]; data: Record<string, { userName: string; userId: string; orgName: string; workHours: number }[]> })
    } catch (error) {
      console.error('Failed to fetch animation data:', error)
    } finally {
      setLoading(false)
    }
  }, [dateRange, orgName, useAdvanced])

  // 打开弹窗时获取数据
  useEffect(() => {
    // 防止 StrictMode 导致的双次请求
    if (hasFetchedRef.current) return
    hasFetchedRef.current = true

    setIsFinished(false)
    doFetch()
    return () => {
      animationRef.current && cancelAnimationFrame(animationRef.current)
      chartInst.current?.dispose()
      chartInst.current = undefined
    }
  }, [doFetch])

  // 初始化图表
  useEffect(() => {
    if (!chartRef.current || !rawData || rawData.dates.length === 0) return

    if (!chartInst.current) {
      chartInst.current = echarts.init(chartRef.current)
    }

    const firstDate = rawData.dates[0]
    const firstDayData = rawData.data[firstDate] || []
    const sortedData = [...firstDayData].sort((a, b) => b.workHours - a.workHours).slice(0, 15)

    currentValuesRef.current = sortedData.map(() => 0)
    targetValuesRef.current = sortedData.map(d => d.workHours)
    namesRef.current = sortedData.map(d => d.userName)
    currentIndexRef.current = 0

    chartInst.current.setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 120, right: 40, top: 20, bottom: 40 },
      xAxis: {
        type: 'value', name: '工时(h)', nameLocation: 'middle', nameGap: 25,
        axisLine: { lineStyle: { color: '#D1D5DB' } },
        axisLabel: { color: '#6B7280' },
        splitLine: { lineStyle: { type: 'dashed', color: '#E5E7EB' } }
      },
      yAxis: {
        type: 'category', data: namesRef.current, inverse: true,
        animationDuration: 300, animationDurationUpdate: 500,
        max: 14,
        axisLine: { lineStyle: { color: '#D1D5DB' } },
        axisLabel: { color: '#6B7280' }
      },
      series: [{
        type: 'bar', data: currentValuesRef.current, realtimeSort: true,
        label: { show: true, position: 'right', valueAnimation: true, formatter: (p: { value: number }) => p.value.toFixed(1) },
        itemStyle: { color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [{ offset: 0, color: '#10B981' }, { offset: 1, color: '#3B82F6' }]) },
        barWidth: '60%'
      }],
      animationDuration: 0, animationDurationUpdate: 500,
      animationEasing: 'linear', animationEasingUpdate: 'linear'
    })

    const animate = () => {
      if (!chartInst.current || !rawData) return
      const len = rawData.dates.length
      const idx = currentIndexRef.current

      // 如果已经是最后一天，不再继续动画
      if (idx >= len - 1) {
        setIsFinished(true)
        return
      }

      const nextIdx = idx + 1
      const nextDate = rawData.dates[nextIdx]
      const nextDayData = rawData.data[nextDate] || []
      const nextSorted = [...nextDayData].sort((a, b) => b.workHours - a.workHours).slice(0, 15)
      const nextNames = nextSorted.map(d => d.userName)
      const nextValues = nextSorted.map(d => d.workHours)

      namesRef.current = nextNames

      // 确保数组长度固定为15
      while (targetValuesRef.current.length < 15) targetValuesRef.current.push(0)
      while (currentValuesRef.current.length < 15) currentValuesRef.current.push(0)

      // 更新目标值
      const maxLen = Math.min(nextValues.length, 15)
      for (let i = 0; i < 15; i++) {
        targetValuesRef.current[i] = i < maxLen ? nextValues[i] : 0
      }

      // 插值动画
      const lerpFactor = 0.08
      let hasMoved = false
      for (let i = 0; i < 15; i++) {
        const diff = targetValuesRef.current[i] - currentValuesRef.current[i]
        if (Math.abs(diff) > 0.1) {
          currentValuesRef.current[i] += diff * lerpFactor
          hasMoved = true
        } else {
          // 差值很小时直接等于目标值，避免精度损失
          currentValuesRef.current[i] = targetValuesRef.current[i]
        }
      }
      chartInst.current.setOption({ yAxis: { data: namesRef.current }, series: [{ data: [...currentValuesRef.current] }] })

      // 如果动画完成，切换到下一天；否则继续当前天的动画
      if (!hasMoved) {
        currentIndexRef.current = nextIdx
      }
      animationRef.current = requestAnimationFrame(animate)
    }
    animationRef.current = requestAnimationFrame(animate)
    return () => { animationRef.current && cancelAnimationFrame(animationRef.current) }
  }, [rawData])

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
        className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-5xl w-full max-h-[95vh] overflow-hidden"
        onClick={e => e.stopPropagation()}>
        <div className="p-4 border-b border-border/20 dark:border-gray-700 flex items-center justify-between">
          <h3 className="font-bold dark:text-white">工时动态排名 - 数据演示 {useAdvanced ? '(高级模式)' : '(普通模式)'}</h3>
          <div className="flex items-center gap-4">
            {rawData && <span className="text-sm text-muted-foreground dark:text-gray-400">累计天数: {rawData.dates.length}天</span>}
            <span className="text-sm text-muted-foreground dark:text-gray-400">{isFinished ? '已结束' : (isPlaying ? '播放中' : '已暂停')}</span>
            <Button variant="ghost" size="sm" onClick={onClose}>关闭</Button>
          </div>
        </div>
        <div className="p-4">
          {loading ? (
            <div className="flex items-center justify-center h-[500px]"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
          ) : rawData && rawData.dates.length > 0 ? (
            <>
              <div ref={chartRef} className="h-[500px]" />
            </>
          ) : (
            <div className="flex items-center justify-center h-[500px] text-muted-foreground dark:text-gray-400">暂无数据</div>
          )}
        </div>
      </motion.div>
    </div>
  )
}
