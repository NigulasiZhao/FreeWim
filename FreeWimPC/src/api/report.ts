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

// 部门使用情况
export async function getOrgPage(params: {
  startTime: string
  endTime: string
  orgIds: string[]
}) {
  return api.post<{ rows: unknown[] }>('/api/PmisAndZentao/orgPage', params)
}

// 人员使用情况
export async function getPersonPage(params: {
  startTime: string
  endTime: string
  orgIds: string[]
}) {
  return api.post<{ rows: unknown[] }>('/api/PmisAndZentao/personPage', params)
}

// PMIS工时
export async function getPmisWorkTime(params: {
  startDate: string
  endDate: string
  orderField?: string
}) {
  return api.post<{ records: unknown[] }>('/api/PmisAndZentao/QueryPmisWorkTime', params)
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
