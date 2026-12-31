import React, { useState, useCallback, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Search, FileText, Loader2, X, Bot, Download } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Calendar, RangeValue } from '@/components/ui/calendar'
import { toast } from '@/components/ui/feedback'

interface TaskItem {
  project: string
  module: string
  requirement: string
  function: string
  testDate: string
}

interface ApiResponse {
  success: boolean
  originalCount: number
  data: TaskItem[] | string
  rawAiResponse?: string
  message?: string
}

const StatusBadge = ({ value }: { value: string }) => {
  if (!value || value === '待补充') {
    return <span className="px-2 py-0.5 rounded text-xs bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400">待补充</span>
  }
  return <span className="text-gray-700 dark:text-gray-200">{value}</span>
}

export function ZentaoTaskTestPage() {
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [data, setData] = useState<TaskItem[]>([])
  const [rawResponse, setRawResponse] = useState<string>('')
  const [dateRange, setDateRange] = useState<RangeValue | null>(null)
  const [showRaw, setShowRaw] = useState(false)
  const [originalCount, setOriginalCount] = useState(0)

  const fetchData = useCallback(async () => {
    if (!dateRange?.start || !dateRange?.end) return

    setLoading(true)
    setLoaded(false)

    const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

    try {
      const url = `/api/ZentaoTask/QueryZentaoTasksWithAiAnalysis?startDate=${fmt(dateRange.start)}&endDate=${fmt(dateRange.end)}`
      const res = await fetch(url)
      const result: ApiResponse = await res.json()

      if (result.success) {
        setOriginalCount(result.originalCount)
        if (Array.isArray(result.data)) {
          setData(result.data)
        } else if (typeof result.data === 'string') {
          // 尝试解析JSON字符串
          try {
            const parsed = JSON.parse(result.data)
            setData(Array.isArray(parsed) ? parsed : [])
          } catch {
            setData([])
          }
        }
        setRawResponse(result.rawAiResponse || '')
      } else {
        setData([])
        setRawResponse(result.message || '请求失败')
      }
    } catch (e) {
      console.error('Failed to fetch:', e)
      setData([])
      setRawResponse('请求失败: ' + (e as Error).message)
    } finally {
      setLoading(false)
      setLoaded(true)
    }
  }, [dateRange])

  // 默认本周并自动查询
  useEffect(() => {
    const now = new Date()
    const dayOfWeek = now.getDay() || 7 // 周日为0，转为7
    const monday = new Date(now)
    monday.setDate(now.getDate() - dayOfWeek + 1)
    const sunday = new Date(monday)
    sunday.setDate(monday.getDate() + 6)
    setDateRange({ start: monday, end: sunday })
  }, [])

  // 日期设置后自动查询
  useEffect(() => {
    if (dateRange?.start && dateRange?.end) {
      fetchData()
    }
  }, [dateRange])

  const handleSearch = () => {
    fetchData()
  }

  const [exporting, setExporting] = useState(false)

  const exportToExcel = async () => {
    if (data.length === 0) return

    setExporting(true)
    try {
      const res = await fetch('/api/ZentaoTask/ExportToExcel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(data),
      })

      if (!res.ok) {
        throw new Error('导出失败')
      }

      // 获取文件名
      const contentDisposition = res.headers.get('content-disposition')
      let fileName = `工单提测_${new Date().toISOString().slice(0, 10)}.xlsx`
      if (contentDisposition) {
        const fileNameMatch = contentDisposition.match(/filename\*?=(?:UTF-8'')?([^;\n]*)/i)
        if (fileNameMatch) {
          fileName = decodeURIComponent(fileNameMatch[1].replace(/['"]/g, ''))
        }
      }

      // 下载文件
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = fileName
      link.click()
      URL.revokeObjectURL(url)
    } catch (e) {
      console.error('Export failed:', e)
      toast.error('导出失败: ' + (e as Error).message)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="space-y-4 px-24 py-4">
      {/* 搜索区域 */}
      <Card className="p-4 dark:bg-gray-800/50">
        <div className="flex flex-wrap items-center gap-4">
          <Calendar value={dateRange} onChange={setDateRange} />
          <Button onClick={handleSearch} size="sm" disabled={loading || !dateRange?.start || !dateRange?.end}>
            {loading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Search className="w-3 h-3 mr-1" />}
            查询
          </Button>
          {data.length > 0 && (
            <Button onClick={exportToExcel} size="sm" variant="outline" disabled={exporting}>
              {exporting ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Download className="w-3 h-3 mr-1" />}
              导出Excel
            </Button>
          )}
          {rawResponse && (
            <Button onClick={() => setShowRaw(!showRaw)} size="sm" variant="ghost">
              <Bot className="w-3 h-3 mr-1" />
              {showRaw ? '隐藏AI响应' : '查看AI响应'}
            </Button>
          )}
        </div>
      </Card>

      {/* AI原始响应 */}
      <AnimatePresence>
        {showRaw && rawResponse && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
          >
            <Card className="p-4 dark:bg-gray-800/50">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300">AI 原始响应</h3>
                <Button onClick={() => setShowRaw(false)} size="sm" variant="ghost" className="h-6 w-6 p-0">
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <pre className="text-xs text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-900 p-3 rounded-lg overflow-auto max-h-60">
                {rawResponse}
              </pre>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 数据统计 */}
      {loaded && (
        <div className="flex items-center gap-4 text-sm text-gray-500 dark:text-gray-400">
          <span>原始任务数: {originalCount}</span>
          <span>AI分析结果: {data.length} 条</span>
        </div>
      )}

      {/* 数据表格 */}
      <Card className="overflow-hidden bg-gradient-to-br from-blue-100 via-purple-100/50 to-pink-100/50 dark:from-gray-800 dark:via-purple-900/40 dark:to-pink-900/40 border border-blue-200/50 dark:border-purple-700/50">
        {!loaded ? (
          <div className="flex flex-col items-center justify-center py-16">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-100 to-purple-100 dark:from-gray-700 dark:to-purple-900 flex items-center justify-center mb-4">
              <FileText className="w-8 h-8 text-blue-500" />
            </div>
            <p className="text-sm font-light text-gray-500 dark:text-gray-400">选择日期范围后点击查询</p>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-10 h-10 animate-spin text-primary" />
            <span className="ml-3 text-gray-500">AI正在分析任务数据...</span>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto bg-white/40 dark:bg-gray-800/40">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gradient-to-r from-blue-100 to-purple-100/50 dark:from-gray-700/50 dark:to-purple-900/50 border-b border-blue-200/30 dark:border-purple-800/30">
                    {['序号', '项目', '模块', '需求', '功能', '提测日期'].map(h => (
                      <th key={h} className="px-4 py-3.5 text-center text-xs font-medium text-muted-foreground dark:text-gray-400 uppercase bg-transparent">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.map((item, i) => (
                    <motion.tr
                      key={i}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i * 0.03, 0.5) }}
                      className="group bg-transparent hover:bg-white/50 dark:hover:bg-gray-700/50 transition-all duration-200 border-b border-gray-100/30 dark:border-gray-700/20"
                    >
                      <td className="px-4 py-3 text-center text-gray-500 dark:text-gray-400">
                        {i + 1}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-block px-2 py-1 rounded-md bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 font-medium text-xs">
                          {item.project || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-block px-2 py-1 rounded-md bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 text-xs">
                          {item.module || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-left max-w-xs">
                        <div className="text-gray-700 dark:text-gray-200 text-xs line-clamp-2">
                          <StatusBadge value={item.requirement} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-left max-w-xs">
                        <div className="text-gray-700 dark:text-gray-200 text-xs line-clamp-2">
                          <StatusBadge value={item.function} />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-block px-2 py-1 rounded-full bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 font-mono text-xs">
                          {item.testDate || '-'}
                        </span>
                      </td>
                    </motion.tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.length === 0 && (
              <div className="flex flex-col items-center justify-center py-16">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-gray-100 to-gray-200 dark:from-gray-700 dark:to-gray-600 flex items-center justify-center mb-4">
                  <FileText className="w-8 h-8 text-gray-400" />
                </div>
                <p className="text-sm font-light text-gray-400 dark:text-gray-500">AI未返回有效数据</p>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  )
}
