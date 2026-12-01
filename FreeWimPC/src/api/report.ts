import { api } from './request'
import type { WorkReport } from '@/types'

// 日报汇总
export async function getJobUserWorkSum(params: {
  StartDate: string
  EndDate: string
}) {
  return api.post<{
    columns: string[]
    rows: { rows: WorkReport[] }
  }>('/api/PmisAndZentao/QueryJobUserWorkSum', params)
}

// 日报明细
export async function getUserWorkSumDetail(params: {
  CreateDate: string
}) {
  return api.post<{ rows: WorkReport[] }>('/api/PmisAndZentao/QueryUserWorkSumDetail', params)
}

// 周报汇总
export async function getJobUserWorkWeekSum(params: {
  StartDate: string
  EndDate: string
}) {
  return api.post<{
    columns: string[]
    rows: { rows: WorkReport[] }
  }>('/api/PmisAndZentao/QueryJobUserWorkWeekSum', params)
}

// 周报明细
export async function getUserWorkWeekSumDetail(params: {
  WeekStart: string
}) {
  return api.post<{ rows: WorkReport[] }>('/api/PmisAndZentao/QueryUserWorkWeekSumDetail', params)
}

// 导出餐补Excel
export async function exportOaWorkoverTime(startTime: string, endTime: string) {
  const response = await fetch(`/api/PmisAndZentao/ExportOaWorkoverTime?startTime=${startTime}&endTime=${endTime}`, {
    method: 'POST',
  })
  return response.blob()
}

// 餐补查询
export async function getOaWorkoverTime(params: {
  startTime: string
  endTime: string
}) {
  return api.get<MealSubsidyItem[]>(`/api/PmisAndZentao/GetOaWorkoverTime?startTime=${params.startTime}&endTime=${params.endTime}`)
}

export interface MealSubsidyItem {
  attendancedate: string
  realtime: number
  amount: number
}

// ============= 日报（按人查询：组内人员 + 逐人日报） =============

// 按日期查询组内人员日报摘要（上下班时间、是否提交日报）
export async function queryDailyReportSummary(params: {
  fillDate: string
  pid?: string
}) {
  return api.post<{
    rows: DailyReportUserItem[]
    total: number
  }>('/api/PmisAndZentao/QueryDailyReportSummary', params)
}

// 按日期及用户ID查询日报详情
export async function queryDailyReportDetail(params: {
  fillDate: string
  userId: string
}) {
  return api.get<DailyReportDetailResponse | Record<string, unknown>>(
    '/api/PmisAndZentao/QueryDailyReportDetail',
    { fillDate: params.fillDate, userId: params.userId }
  )
}

export interface DailyReportUserItem {
  userId: string
  userName: string
  orgName: string
  fillDate: string
  goTime: string        // 上班时间 HH:mm:ss
  goStatus: string      // 上班打卡状态
  offTime: string       // 下班时间
  offStatus: string     // 下班打卡状态
  overtime: number      // 加班小时
  haveData: boolean     // PMIS 是否有当天日报数据
  submitted: boolean    // 是否已提交日报
  status: number        // PMIS 状态（1=已上报）
  submitTime: number | null  // 提交时间（Unix 秒）
  restDay: boolean      // 是否休息日
}

export interface WorkCommitItem {
  id?: string
  description?: string | null
  target?: string | null          // 衡量目标
  planFinishAct?: string | null   // 计划完成成果
  realJob?: string | null         // 实际从事工作与成果
  taskName?: string | null
  workHours?: number | null
  responsibility?: string | null   // 所属职责
  workType?: string | null        // 工作分类
  planBeginTime?: string | null
  planFinishTime?: string | null
  actTime?: string | null         // 实际完成日期
  customerName?: string | null
  status?: number | null
}

export interface DailyReportDetailResponse {
  id?: string
  userName?: string
  fillDate?: string
  haveData?: boolean
  status?: number
  submitTime?: number | null
  restDay?: boolean
  overtime?: { overTime?: string; timeRange?: string[] } | null
  goWorks?: { time?: string; clockInStatusName?: string }[] | null
  offWorks?: { time?: string; clockInStatusName?: string }[] | null
  details?: WorkCommitItem[] | null
}

// 详情接口在“无日报”时可能返回整个包装体（Response 为 null），做一次归一化
export function normalizeDailyReportDetail(res: unknown): DailyReportDetailResponse | null {
  if (res && typeof res === 'object' &&
      ('fillDate' in res || 'goWorks' in res || 'details' in res)) {
    return res as DailyReportDetailResponse
  }
  return null
}

// ============= 周报（按人查询：组内人员 + 逐人周报） =============

// 按周（周一~周日）查询组内人员周报摘要
export async function queryWeeklyReportSummary(params: {
  beginDate: string
  endDate: string
  pid?: string
}) {
  return api.post<{
    rows: WeeklyReportUserItem[]
    total: number
  }>('/api/PmisAndZentao/QueryWeeklyReportSummary', params)
}

// 按周及用户ID查询周报明细（queryMyCommit）
export async function queryWeeklyReportDetail(params: {
  beginDate: string
  endDate: string
  userId: string
}) {
  return api.get<WeeklyReportDetailResponse | Record<string, unknown>>(
    '/api/PmisAndZentao/QueryWeeklyReportDetail',
    { beginDate: params.beginDate, endDate: params.endDate, userId: params.userId }
  )
}

export interface WeeklyReportUserItem {
  userId: string
  userName: string
  orgName: string
  beginDate: string        // 周一
  endDate: string          // 周日
  fillWeek: string         // 如 2026-48
  goWorkDays: number       // 上班天数
  outDays: number          // 出差天数
  leaveDays: number        // 请假天数
  overtime: number         // 加班小时
  haveData: boolean
  submitted: boolean
  status: number
  submitTime: number | null
  workSummary: string      // 本周工作总结（本周工作/下周计划）
}

export interface WeeklyReportDetailResponse {
  total?: number
  rows?: WorkCommitItem[] | null
}

// 无周报数据时可能返回整个包装体，做一次归一化
export function normalizeWeeklyReportDetail(res: unknown): WeeklyReportDetailResponse | null {
  if (res && typeof res === 'object' && 'rows' in res) {
    return res as WeeklyReportDetailResponse
  }
  return null
}
