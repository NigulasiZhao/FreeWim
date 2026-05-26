import { api } from './request'
import type { WorkHoursStats, AttendanceRecord } from '@/types'

// 工时排行榜 - 普通模式
export async function getRankingOfWorkingHours(params: {
  startTime: string
  endTime: string
  orgName?: string
  userName?: string
  page?: number
  rows?: number
  order?: string
  sort?: 'asc' | 'desc'
}) {
  return api.post<WorkHoursStats[]>('/api/AttendanceRecord/RankingOfWorkingHours', params)
}

// 工时排行榜 - 高级模式
export async function getAdvancedWorkHoursStatistics(params: {
  startTime: string
  endTime: string
  orgName?: string
  userName?: string
  page?: number
  rows?: number
  order?: string
  sort?: 'asc' | 'desc'
}) {
  return api.post<WorkHoursStats[]>('/api/AttendanceRecord/AdvancedWorkHoursStatistics', params)
}

// 用户打卡详情
export async function getUserClockInDetails(params: {
  userId: string
  userName: string
  startTime: string
  endTime: string
}) {
  return api.post<AttendanceRecord[]>('/api/AttendanceRecord/GetUserClockInDetails', params)
}

// 考勤异常汇总
export async function getAttendanceAbnormalSummary(params: {
  startTime: string
  endTime: string
  orgName?: string
  userName?: string
  page?: number
  rows?: number
  order?: string
  sort?: 'asc' | 'desc'
}) {
  return api.post<AttendanceRecord[]>('/api/AttendanceRecord/AttendanceAbnormalSummary', params)
}

// 考勤异常明细
export async function getAttendanceAbnormalDetail(params: {
  startTime: string
  endTime: string
  userId: string
  orgId?: string
  page?: number
  rows?: number
  order?: string
  sort?: 'asc' | 'desc'
}) {
  return api.post<AttendanceRecord[]>('/api/AttendanceRecord/AttendanceAbnormalDetail', params)
}

// 周末加班统计
export async function getWorkingOvertimeOnWeekends(params: {
  startTime: string
  endTime: string
  page?: number
  rows?: number
  order?: string
  sort?: 'asc' | 'desc'
}) {
  return api.post<AttendanceRecord[]>('/api/AttendanceRecord/WorkingOvertimeOnWeekends', params)
}

// 打卡数据面板
export async function getBoardData() {
  return api.get<Record<string, unknown>>('/api/AttendanceRecord/GetBoardData')
}

// 每日Top20工时数据
export async function getDailyTop20WorkHours(params: {
  startTime: string
  endTime: string
  orgName?: string
}, signal?: AbortSignal) {
  return api.get<{
    dates: string[]
    data: Record<string, { userName: string; userId: string; orgName: string; workHours: number }[]>
  }>('/api/AttendanceRecord/GetDailyTop20WorkHours', params, signal)
}

// 高级模式每日Top20工时数据
export async function getAdvancedDailyTop20WorkHours(params: {
  startTime: string
  endTime: string
  orgName?: string
}, signal?: AbortSignal) {
  return api.get<{
    dates: string[]
    data: Record<string, { userName: string; userId: string; orgName: string; workHours: number }[]>
  }>('/api/AttendanceRecord/GetAdvancedDailyTop20WorkHours', params, signal)
}

// 郑州打卡查询
export async function getPunchCardQuery(date: string, sn: string) {
  return api.get<{ items: AttendanceRecord[] }>('/api/AttendanceRecord/PunchCardQuery', { date, sn })
}

// 加班打卡统计
export type OvertimePunchCardItem = {
  userName: string
  pin: string
  [date: string]: number | string
}

export async function getOvertimePunchCardStats(params: {
  startDate: string
  endDate: string
  sn?: string
}) {
  return api.get<{
    dates: string[]
    items: OvertimePunchCardItem[]
  }>('/api/AttendanceRecord/GetOvertimePunchCardStats', params)
}
