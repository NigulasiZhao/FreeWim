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

// 查询BPM流程实例详情
export async function getBpmInstanceDetail(businessKey: string) {
  return api.get<Array<{
    id?: string
    variables?: {
      $$formHtmlId?: {
        value?: string
      }
      [key: string]: unknown
    }
    [key: string]: unknown
  }>>('/api/PmisAndZentao/GetBpmInstanceDetail', { businessKey })
}

// 查询BPM流程审批历史
export async function getBpmInstanceHistory(id: string, formHtmlId: string) {
  return api.get<Array<{
    task?: {
      activityName?: string
      assignee?: string
      endTime?: number
      endDate?: string
      activityId?: string
    }
    comments?: Array<{
      message?: string
      user?: string
      createTime?: string
    }>
  }>>('/api/PmisAndZentao/GetBpmInstanceHistory', { id, formHtmlId })
}

// 取消加班自动申请（workDate 为空时默认当天）
export async function cancelOverTimeWork(workDate?: string) {
  const url = workDate
    ? `/api/AttendanceRecord/CancelOverTimeWork?workDate=${workDate}`
    : '/api/AttendanceRecord/CancelOverTimeWork'
  return api.post<{ rowsCount: number; message?: string }>(url)
}

// 恢复加班自动申请（workDate 为空时默认当天）
export async function restoreOverTimeWork(workDate?: string) {
  const url = workDate
    ? `/api/AttendanceRecord/RestoreOverTimeWork?workDate=${workDate}`
    : '/api/AttendanceRecord/RestoreOverTimeWork'
  return api.post<{
    rowsCount: number
    overStartTime: string
    overEndTime: string
    totalHours: number
    message?: string
  }>(url)
}
