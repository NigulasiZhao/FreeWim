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

// 请假统计（含考勤异常天数，请假时长按 7.5 小时/天 换算为天）
export async function queryLeaveStatAbnormal(params: {
  startDate?: string
  endDate?: string
  departmentName?: string
  applicantName?: string
}) {
  return api.post<{
    rows: LeaveStatItem[]
    total: number
  }>('/api/Leave/QueryLeaveStatAbnormal', params)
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
  missingCardDays: number    // 缺卡天数
  earlyLeaveDays: number     // 早退天数
  supplementCardDays: number // 补卡天数
  total_days: number       // 合计（天）
}
