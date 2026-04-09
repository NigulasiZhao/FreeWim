import { api } from './request'
import type { LeaveRecord } from '@/types'

// 调休申请查询
export async function queryLeaveApply(params: {
  index: number
  size: number
  startDate?: string
  endDate?: string
  departmentName?: string
  applicantName?: string
  status?: string
}) {
  return api.post<{
    rows: LeaveRecord[]
    total: number
  }>('/api/Leave/QueryLeaveApply', params)
}
