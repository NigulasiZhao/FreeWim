import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Clock, History, CalendarCheck, CheckCircle, ArrowUp, ArrowDown, AlertCircle } from 'lucide-react'
import * as echarts from 'echarts'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { cancelOverTimeWork, restoreOverTimeWork } from '@/api/overtime'
import { cn, formatNumber } from '@/lib/utils'
import { GitHubCalendar } from '@/components/ui/GitHubCalendar'

// 简单Toast提示组件
function Toast({ message, type, onClose }: { message: string; type: 'success' | 'error'; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 2000)
    return () => clearTimeout(t)
  }, [onClose])
  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 ${
        type === 'success'
          ? 'bg-green-500 text-white'
          : 'bg-red-500 text-white'
      }`}
    >
      {type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
      <span className="font-medium">{message}</span>
    </motion.div>
  )
}

interface BoardData {
  header: {
    thismonth: number
    lastmonth: number
    thisvslastpercent: number
    lastvsbeforelastpercent: number
  }
  avgWorkHours: {
    thismonth: number
    lastmonth: number
  }
  avgOverTime: {
    thismonth: number
    lastmonth: number
  }
  monthTrend: {
    labels: string[]
    thisMonth: number[]
    lastMonth: number[]
  }
  monthBar: {
    months: string[]
    totals: number[]
    overtimes: number[]
  }
  dailyData: {
    dates: string[]
    totals: number[]
    overtimes: number[]
    fullDates?: string[]
  }
  checkIn: {
    dates: string[]
    times: string[]
  }
  checkOut: {
    dates: string[]
    times: string[]
  }
  yearlyCompare: {
    months: string[]
    thisYear: number[]
    lastYear: number[]
  }
  punchHeatmap: [string, number][]
  overTimeRecord: {
    date: string
    contractunit: string
    start: string
    end: string
    duration: number
    status: string
  }[]
}

export function DashboardPage() {
  const [data, setData] = useState<BoardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [cancelingIndex, setCancelingIndex] = useState<number | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  const monthlyChartRef = useRef<HTMLDivElement>(null)
  const sixMonthsChartRef = useRef<HTMLDivElement>(null)
  const checkInOutChartRef = useRef<HTMLDivElement>(null)
  const heatmapChartRef = useRef<HTMLDivElement>(null)
  const scatterChartRef = useRef<HTMLDivElement>(null)
  const monthlyChartInst = useRef<echarts.ECharts>()
  const sixMonthsChartInst = useRef<echarts.ECharts>()
  const checkInOutChartInst = useRef<echarts.ECharts>()
  const heatmapChartInst = useRef<echarts.ECharts>()
  const scatterChartInst = useRef<echarts.ECharts>()
  const initialFetchCalled = useRef(false)

  useEffect(() => {
    if (initialFetchCalled.current) return
    initialFetchCalled.current = true
    fetchData()
    return () => {
      monthlyChartInst.current?.dispose()
      sixMonthsChartInst.current?.dispose()
      checkInOutChartInst.current?.dispose()
      heatmapChartInst.current?.dispose()
    }
  }, [])

  useEffect(() => {
    if (data && !loading) {
      initCharts()
    }
  }, [data, loading])

  const fetchData = async () => {
    try {
      const res = await fetch('/api/AttendanceRecord/GetBoardData')
      const result = await res.json()
      setData(result)
    } catch (error) {
      console.error('Failed to fetch data:', error)
    } finally {
      setLoading(false)
    }
  }

  const initCharts = () => {
    if (!data) return

    // Monthly Trend Chart
    if (monthlyChartRef.current) {
      monthlyChartInst.current?.dispose()
      monthlyChartInst.current = echarts.init(monthlyChartRef.current)
      monthlyChartInst.current.setOption({
        tooltip: { trigger: 'axis' },
        legend: { data: ['本月工时', '上月工时'], top: 0 },
        grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
        xAxis: { type: 'category', data: data.monthTrend.labels },
        yAxis: { type: 'value', name: '工时(小时)' },
        series: [
          {
            name: '本月工时',
            type: 'line',
            data: data.monthTrend.thisMonth,
            smooth: true,
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: 'rgba(59, 130, 246, 0.3)' },
                { offset: 1, color: 'rgba(59, 130, 246, 0)' }
              ])
            },
            lineStyle: { width: 3, color: '#3B82F6' },
            itemStyle: { color: '#3B82F6' }
          },
          {
            name: '上月工时',
            type: 'line',
            data: data.monthTrend.lastMonth,
            smooth: true,
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: 'rgba(139, 92, 246, 0.3)' },
                { offset: 1, color: 'rgba(139, 92, 246, 0)' }
              ])
            },
            lineStyle: { width: 3, color: '#8B5CF6' },
            itemStyle: { color: '#8B5CF6' }
          }
        ]
      })
    }

    // Six Months Chart
    if (sixMonthsChartRef.current) {
      sixMonthsChartInst.current?.dispose()
      sixMonthsChartInst.current = echarts.init(sixMonthsChartRef.current)
      sixMonthsChartInst.current.setOption({
        tooltip: { trigger: 'axis' },
        legend: { data: ['总工时', '非工作时间工时'], top: 0 },
        grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
        xAxis: { type: 'category', data: data.monthBar.months },
        yAxis: { type: 'value', name: '工时(小时)' },
        series: [
          {
            name: '总工时',
            type: 'line',
            data: data.monthBar.totals,
            smooth: true,
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: 'rgba(59, 130, 246, 0.3)' },
                { offset: 1, color: 'rgba(59, 130, 246, 0)' }
              ])
            },
            lineStyle: { width: 3, color: '#3B82F6' },
            itemStyle: { color: '#3B82F6' }
          },
          {
            name: '非工作时间工时',
            type: 'line',
            data: data.monthBar.overtimes,
            smooth: true,
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: 'rgba(139, 92, 246, 0.3)' },
                { offset: 1, color: 'rgba(139, 92, 246, 0)' }
              ])
            },
            lineStyle: { width: 3, color: '#8B5CF6' },
            itemStyle: { color: '#8B5CF6' }
          }
        ]
      })
    }

    // Check In/Out Time Chart
    if (checkInOutChartRef.current) {
      checkInOutChartInst.current?.dispose()
      checkInOutChartInst.current = echarts.init(checkInOutChartRef.current)
      const timeToNumber = (timeStr: string) => {
        if (!timeStr || !timeStr.includes(':')) return null
        const [h, m] = timeStr.split(':').map(Number)
        if (isNaN(h) || isNaN(m)) return null
        return h + m / 60
      }
      checkInOutChartInst.current.setOption({
        tooltip: {
          trigger: 'axis',
          formatter: (params: { axisValue: string; marker: string; seriesName: string; value: [string, number | null] }[]) => {
            let result = params[0].axisValue + '<br/>'
            params.forEach(p => {
              const timeVal = Array.isArray(p.value) ? p.value[1] : p.value
              if (timeVal === null || timeVal === undefined) {
                result += `${p.marker} ${p.seriesName}: -<br/>`
              } else {
                const hours = Math.floor(timeVal)
                const minutes = Math.round((timeVal - hours) * 60)
                const timeStr = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`
                result += `${p.marker} ${p.seriesName}: ${timeStr}<br/>`
              }
            })
            return result
          }
        },
        legend: { data: ['上班打卡', '下班打卡'], top: 0 },
        grid: { left: '3%', right: '4%', bottom: '15%', containLabel: true },
        xAxis: {
          type: 'category',
          data: data.checkIn.dates,
          axisLabel: { interval: 2, rotate: 30 }
        },
        yAxis: {
          type: 'value',
          min: 6,
          max: 24,
          interval: 3,
          axisLabel: {
            formatter: (value: number) => {
              const hours = Math.floor(value)
              const minutes = Math.round((value - hours) * 60)
              return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`
            }
          }
        },
        series: [
          {
            name: '上班打卡',
            type: 'line',
            data: data.checkIn.dates.map((d, i) => [d, timeToNumber(data.checkIn.times[i])]),
            smooth: true,
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: 'rgba(59, 130, 246, 0.3)' },
                { offset: 1, color: 'rgba(59, 130, 246, 0)' }
              ])
            },
            lineStyle: { width: 3, color: '#3B82F6' },
            itemStyle: { color: '#3B82F6' },
            showSymbol: true
          },
          {
            name: '下班打卡',
            type: 'line',
            data: data.checkOut.dates.map((d, i) => [d, timeToNumber(data.checkOut.times[i])]),
            smooth: true,
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: 'rgba(139, 92, 246, 0.3)' },
                { offset: 1, color: 'rgba(139, 92, 246, 0)' }
              ])
            },
            lineStyle: { width: 3, color: '#8B5CF6' },
            itemStyle: { color: '#8B5CF6' },
            showSymbol: true
          }
        ]
      })
    }

    // 近12个月 vs 1年前的近12个月
    if (heatmapChartRef.current && data.yearlyCompare) {
      heatmapChartInst.current?.dispose()
      heatmapChartInst.current = echarts.init(heatmapChartRef.current)
      heatmapChartInst.current.setOption({
        tooltip: {
          trigger: 'axis',
          formatter: (params: { seriesName: string; value: number; dataIndex: number; marker: string }[]) => {
            let result = `${data.yearlyCompare.months[params[0].dataIndex]}<br/>`
            params.forEach(p => {
              result += `${p.marker} ${p.seriesName}: ${p.value.toFixed(1)}h<br/>`
            })
            return result
          }
        },
        legend: { data: ['近12月', '1年前同期'], top: 0 },
        grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
        xAxis: { type: 'category', data: data.yearlyCompare.months },
        yAxis: { type: 'value', name: '工时(h)' },
        series: [
          {
            name: '近12月',
            type: 'line',
            data: data.yearlyCompare.thisYear,
            smooth: true,
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: 'rgba(59, 130, 246, 0.3)' },
                { offset: 1, color: 'rgba(59, 130, 246, 0)' }
              ])
            },
            lineStyle: { width: 3, color: '#3B82F6' },
            itemStyle: { color: '#3B82F6' }
          },
          {
            name: '1年前同期',
            type: 'line',
            data: data.yearlyCompare.lastYear,
            smooth: true,
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: 'rgba(139, 92, 246, 0.3)' },
                { offset: 1, color: 'rgba(139, 92, 246, 0)' }
              ])
            },
            lineStyle: { width: 3, color: '#8B5CF6' },
            itemStyle: { color: '#8B5CF6' }
          }
        ]
      })
    }

    // 整体工时分布散点图
    if (scatterChartRef.current && data.dailyData) {
      scatterChartInst.current?.dispose()
      scatterChartInst.current = echarts.init(scatterChartRef.current)
      // 过滤掉工时为0的数据
      const filteredData = data.dailyData.dates
        .map((date, i) => ({
          date,
          total: data.dailyData.totals[i] || 0,
          fullDate: data.dailyData.fullDates?.[i] || date
        }))
        .filter(d => d.total > 0)

      const scatterData = filteredData.map(d => [d.date, d.total])
      const fullDates = filteredData.map(d => d.fullDate)

      scatterChartInst.current.setOption({
        tooltip: {
          trigger: 'item',
          formatter: (params: any) => {
            const fullDate = fullDates[params.dataIndex] || params.value[0]
            return `${fullDate}<br/>工时: ${params.value[1].toFixed(1)}h`
          }
        },
        xAxis: {
          type: 'category',
          name: '日期',
          nameLocation: 'middle',
          nameGap: 25,
          data: filteredData.map(d => d.date),
          axisLine: { lineStyle: { color: '#D1D5DB' } },
          axisLabel: { color: '#6B7280', rotate: 45, interval: Math.floor(filteredData.length / 10) },
          splitLine: { show: false }
        },
        yAxis: {
          type: 'value',
          name: '工时(h)',
          nameLocation: 'middle',
          nameGap: 40,
          min: 7,
          max: 14,
          splitLine: { lineStyle: { type: 'dashed', color: '#E5E7EB' } },
          axisLine: { lineStyle: { color: '#D1D5DB' } },
          axisLabel: { color: '#6B7280' }
        },
        series: [{
          name: '工时分布',
          type: 'scatter',
          symbolSize: 8,
          data: scatterData,
          itemStyle: {
            color: '#3B82F6'
          },
          emphasis: {
            itemStyle: {
              color: '#60A5FA'
            },
            scale: 1.5
          }
        }],
        grid: {
          left: 60,
          right: 20,
          top: 20,
          bottom: 80
        }
      })
    }
  }

  const handleResize = () => {
    monthlyChartInst.current?.resize()
    sixMonthsChartInst.current?.resize()
    checkInOutChartInst.current?.resize()
    heatmapChartInst.current?.resize()
    scatterChartInst.current?.resize()
  }

  const handleCancel = async () => {
    if (cancelingIndex !== null) return
    setCancelingIndex(0)
    try {
      const res: any = await cancelOverTimeWork()
      // 返回 {"rowsCount":1} 表示成功
      if (res && res.rowsCount >= 0) {
        setToast({ message: '取消成功', type: 'success' })
        fetchData()
      } else {
        setToast({ message: '取消失败', type: 'error' })
      }
    } catch (e) {
      console.error('取消失败:', e)
      setToast({ message: '取消失败', type: 'error' })
    } finally {
      setCancelingIndex(null)
    }
  }

  const handleRestore = async () => {
    if (cancelingIndex !== null) return
    setCancelingIndex(0)
    try {
      const res: any = await restoreOverTimeWork()
      // 返回 {"rowsCount":1,"overStartTime":"17:30",...} 表示成功
      if (res && res.rowsCount >= 0) {
        setToast({ message: '恢复成功', type: 'success' })
        fetchData()
      } else {
        setToast({ message: '恢复失败', type: 'error' })
      }
    } catch (e) {
      console.error('恢复失败:', e)
      setToast({ message: '恢复失败', type: 'error' })
    } finally {
      setCancelingIndex(null)
    }
  }

  useEffect(() => {
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground">
        数据加载失败
      </div>
    )
  }

  return (
    <>
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      <div className="h-full overflow-auto px-24 py-4 space-y-4">
      {/* 统计卡片 - 一行四个 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground truncate dark:text-gray-400">本月累计工时</p>
              <p className="text-2xl font-bold mt-1 dark:text-white">{formatNumber(data.header.thismonth, 1)}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center flex-shrink-0">
              <Clock className="w-4 h-4 text-white" />
            </div>
          </div>
          <div className="flex items-center gap-1 mt-2 text-xs">
            {data.header.thisvslastpercent >= 0 ? (
              <ArrowUp className="w-3 h-3 text-green-600 dark:text-green-400" />
            ) : (
              <ArrowDown className="w-3 h-3 text-red-600 dark:text-red-400" />
            )}
            <span className={cn('font-medium', data.header.thisvslastpercent >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
              {Math.abs(data.header.thisvslastpercent).toFixed(1)}%
            </span>
            <span className="text-muted-foreground dark:text-gray-500 ml-1">较上月</span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground truncate dark:text-gray-400">上月累计工时</p>
              <p className="text-2xl font-bold mt-1 dark:text-white">{formatNumber(data.header.lastmonth, 1)}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
              <History className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
          </div>
          <div className="flex items-center gap-1 mt-2 text-xs">
            {data.header.lastvsbeforelastpercent >= 0 ? (
              <ArrowUp className="w-3 h-3 text-green-600 dark:text-green-400" />
            ) : (
              <ArrowDown className="w-3 h-3 text-red-600 dark:text-red-400" />
            )}
            <span className={cn('font-medium', data.header.lastvsbeforelastpercent >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
              {Math.abs(data.header.lastvsbeforelastpercent).toFixed(1)}%
            </span>
            <span className="text-muted-foreground dark:text-gray-500 ml-1">较上上月</span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground truncate dark:text-gray-400">日均工时</p>
              <p className="text-2xl font-bold mt-1 dark:text-white">{formatNumber(data.avgWorkHours.thismonth, 2)}</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-green-100 dark:bg-green-900/30 flex items-center justify-center flex-shrink-0">
              <CalendarCheck className="w-4 h-4 text-green-600 dark:text-green-400" />
            </div>
          </div>
          <div className="flex items-center gap-1 mt-2 text-xs">
            {(data.avgWorkHours.thismonth - data.avgWorkHours.lastmonth) >= 0 ? (
              <ArrowUp className="w-3 h-3 text-green-600 dark:text-green-400" />
            ) : (
              <ArrowDown className="w-3 h-3 text-red-600 dark:text-red-400" />
            )}
            <span className={cn('font-medium', (data.avgWorkHours.thismonth - data.avgWorkHours.lastmonth) >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
              {Math.abs(data.avgWorkHours.thismonth - data.avgWorkHours.lastmonth).toFixed(2)}h
            </span>
            <span className="text-muted-foreground dark:text-gray-500 ml-1">较上月</span>
          </div>
        </Card>

        <Card className="p-4">
          <div className="flex items-start justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground truncate dark:text-gray-400">本月加班率</p>
              <p className="text-2xl font-bold mt-1 dark:text-white">{formatNumber(data.avgOverTime.thismonth, 1)}%</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center flex-shrink-0">
              <CheckCircle className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            </div>
          </div>
          <div className="flex items-center gap-1 mt-2 text-xs">
            {(data.avgOverTime.thismonth - data.avgOverTime.lastmonth) >= 0 ? (
              <ArrowUp className="w-3 h-3 text-green-600 dark:text-green-400" />
            ) : (
              <ArrowDown className="w-3 h-3 text-red-600 dark:text-red-400" />
            )}
            <span className={cn('font-medium', (data.avgOverTime.thismonth - data.avgOverTime.lastmonth) >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
              {Math.abs(data.avgOverTime.thismonth - data.avgOverTime.lastmonth).toFixed(1)}%
            </span>
            <span className="text-muted-foreground dark:text-gray-500 ml-1">较上月</span>
          </div>
        </Card>
      </div>


      {/* 图表区块 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-6 dark:bg-gray-800/50">
          <h3 className="text-xl font-bold mb-4 dark:text-white">本月与上月累计工时趋势</h3>
          <div ref={monthlyChartRef} className="h-[400px]" />
        </Card>

        <Card className="p-6 dark:bg-gray-800/50">
          <h3 className="text-xl font-bold mb-4 dark:text-white">近12个月工时对比</h3>
          <div ref={heatmapChartRef} className="h-[400px]" />
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-6 dark:bg-gray-800/50">
          <h3 className="text-xl font-bold mb-4 dark:text-white">近6个月工时总趋势</h3>
          <div ref={sixMonthsChartRef} className="h-[400px]" />
        </Card>

        <Card className="p-6 dark:bg-gray-800/50">
          <h3 className="text-xl font-bold mb-4 dark:text-white">打卡时间趋势</h3>
          <div ref={checkInOutChartRef} className="h-[400px]" />
        </Card>
      </div>

      {/* 工时分布 + 近一年工时热力图 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="p-6 dark:bg-gray-800/50">
          <h3 className="text-xl font-bold mb-4 dark:text-white">工时分布</h3>
          <div ref={scatterChartRef} className="h-[400px]" />
        </Card>

        <Card className="p-6 dark:bg-gray-800/50 flex flex-col">
          <h3 className="text-xl font-bold mb-4 dark:text-white">近一年工时热力图</h3>
          <div className="flex-1 flex items-center justify-center">
            <GitHubCalendar
              data={data.punchHeatmap.map(([date, count]) => ({ date, count }))}
              colors={["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"]}
              unit="小时"
            />
          </div>
          <div className="mt-4 justify-center flex gap-1.5 text-xs items-center">
            <span className="text-gray-500 dark:text-gray-400">少</span>
            {["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"].map((color, index) => (
              <div key={index} className="w-3 h-3 rounded-sm" style={{ backgroundColor: color }} />
            ))}
            <span className="text-gray-500 dark:text-gray-400">多</span>
          </div>
        </Card>
      </div>

      {/* 加班记录 - 独立区块 */}
      <Card className="overflow-hidden dark:bg-gray-800/50">
        <h3 className="text-xl font-bold px-6 py-4 border-b border-border/20 dark:border-gray-700">加班申请记录</h3>
        {/* Table Header */}
        <div className="grid grid-cols-7 gap-4 px-6 py-3 text-xs font-medium text-muted-foreground/70 uppercase tracking-wide bg-muted/15 dark:bg-gray-900/50 border-b border-border/20 dark:border-gray-700">
          <div className="dark:text-gray-300">日期</div>
          <div className="dark:text-gray-300">所属项目</div>
          <div className="dark:text-gray-300">开始时间</div>
          <div className="dark:text-gray-300">结束时间</div>
          <div className="text-center dark:text-gray-300">时长(h)</div>
          <div className="text-center dark:text-gray-300">状态</div>
          <div className="text-center dark:text-gray-300">操作</div>
        </div>
        {/* Table Rows */}
        <motion.div
          initial="hidden"
          animate="visible"
          variants={{
            visible: { transition: { staggerChildren: 0.05 } }
          }}
        >
          {data.overTimeRecord.map((record, index) => (
            <motion.div
              key={index}
              variants={{
                hidden: { opacity: 0, y: 10 },
                visible: { opacity: 1, y: 0 }
              }}
              className={`grid grid-cols-7 gap-4 px-6 py-3 hover:bg-muted/30 dark:hover:bg-gray-700/50 transition-colors ${
                index < data.overTimeRecord.length - 1 ? 'border-b border-border/20 dark:border-gray-700' : ''
              }`}
            >
              <div className="font-mono text-sm flex items-center dark:text-gray-200">{record.date}</div>
              <div className="flex items-center truncate dark:text-gray-300">{record.contractunit || '-'}</div>
              <div className="font-mono text-sm flex items-center dark:text-gray-300">{record.start || '-'}</div>
              <div className="font-mono text-sm flex items-center dark:text-gray-300">{record.end || '-'}</div>
              <div className="text-center font-mono font-medium flex items-center justify-center dark:text-gray-200">
                {record.duration || 0}
              </div>
              <div className="flex items-center justify-center">
                <span className={`px-2 py-1 rounded-lg text-xs font-medium border ${
                  record.status === '已申请'
                    ? 'bg-green-50 text-green-600 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800/30'
                    : record.status === '待申请'
                    ? 'bg-yellow-50 text-yellow-600 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-400 dark:border-yellow-800/30'
                    : 'bg-gray-50 text-gray-600 border-gray-200 dark:bg-gray-900/20 dark:text-gray-400 dark:border-gray-800/30'
                }`}>
                  {record.status}
                </span>
              </div>
              <div className="flex items-center justify-center gap-2">
                {record.status === '待申请' && (
                  <Button variant="destructive" size="sm" className="h-7 text-xs" onClick={handleCancel} disabled={cancelingIndex !== null}>
                    {cancelingIndex !== null ? '取消中...' : '取消'}
                  </Button>
                )}
                {record.status === '未申请' && record.date === new Date().toISOString().slice(0, 10) && (
                  <Button size="sm" className="h-7 text-xs" onClick={handleRestore} disabled={cancelingIndex !== null}>
                    恢复
                  </Button>
                )}
              </div>
            </motion.div>
          ))}
        </motion.div>
      </Card>
    </div>
    </>
  )
}
