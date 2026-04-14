import { api } from './request'
import type { OvertimeRecord } from '@/types'

// 加班计划查询
export async function queryOvertimePlan(params: {
  index: number
  size: number
  startDate?: string
  endDate?: string
  departmentName?: string
  applicantName?: string
  status?: string
}) {
  return api.post<{
    rows: OvertimeRecord[]
    total: number
  }>('/api/Overtime/QueryOvertimePlan', params)
}

// 取消加班自动申请
export async function cancelOverTimeWork(data: {
  date: string
  contractunit: string
  start: string
  end: string
  duration: string
  status: string
}) {
  return api.post<{ Code: number; Message: string }>('/api/AttendanceRecord/CancelOverTimeWork', data)
}

// 恢复加班自动申请
export async function restoreOverTimeWork(data: {
  date: string
  contractunit: string
  start: string
  end: string
  duration: string
  status: string
}) {
  return api.post<{
    Code: number
    Message: string
    overStartTime: string
    overEndTime: string
    totalHours: number
  }>('/api/AttendanceRecord/RestoreOverTimeWork', data)
}
