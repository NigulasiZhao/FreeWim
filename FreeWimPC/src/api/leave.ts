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

// 请假统计
export async function queryLeaveHoursStat(params: {
  startDate?: string
  endDate?: string
  departmentName?: string
  applicantName?: string
}) {
  return api.post<{
    rows: LeaveStatItem[]
    total: number
  }>('/api/Leave/QueryLeaveHoursStat', params)
}

export interface LeaveStatItem {
  user_name: string
  compensatedLeave: number      // 调休
  personalLeave: number       // 事假
  sickLeave: number          // 病假
  marriageLeave: number       // 婚假
  bereavement: number        // 丧假
  maternityLeave: number   // 产假
  prenatalCheckup: number   // 产检假
  paternityLeave: number   // 陪产假
  nursingLeave: number     // 哺乳假
  travelLeave: number      // 路程假
  total_hours: number       // 合计
}
