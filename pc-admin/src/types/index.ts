// API 通用响应类型
export interface ApiResponse<T = unknown> {
  Code: number
  Message: string
  Response?: T
}

export interface PageResponse<T = unknown> {
  rows: T[]
  total: number
}

// 分页参数
export interface PaginationParams {
  page: number
  pageSize: number
}

// 日期范围
export interface DateRange {
  startDate: string
  endDate: string
}

// 用户信息
export interface User {
  userId: string
  userName: string
  orgName: string
}

// 考勤记录
export interface AttendanceRecord {
  clockInDate: string
  dayOfWeek: string
  checkInRule: string
  workHours: number
  workOvertime: number
  isRest: string
  isAbsenteeism: string
  isLate: string
  isEarly: string
  isOut: string
}

// 工时统计数据
export interface WorkHoursStats {
  userId: string
  userName: string
  orgName: string
  totalWorkHours: number
  workRank: number
  totalOvertime: number
  overtimeRank: number
}

// 加班记录
export interface OvertimeRecord {
  userId: string
  orgId: string
  orderNo: string
  workOvertimeType: string
  planStartTime: string
  planEndTime: string
  planWorkOvertimeHour: number
  startTime?: string
  endTime?: string
  workOvertimeHour?: number
  planIsPass: string
  isPass?: string
  subjectMatter: string
  approvalUserId: string
}

// 调休记录
export interface LeaveRecord {
  userName: string
  orgName: string
  sn: string
  leaveType: string
  leaveStartTime: string
  leaveEndTime: string
  leaveHours: number
  txTime: number
  status: string
  job: string
  leaveReason: string
}

// 考勤异常
export interface AttendanceAbnormal {
  userId: string
  userName: string
  orgId: string
  orgName: string
  missingCardDays: number
  earlyLeaveDays: number
  lateAndEarlyLeaveDays: number
  fieldLateDays: number
  fieldEarlyLeaveDays: number
  supplementCardDays: number
  compensatoryLeaveDays: number
  totalLeaveDays: number
  totalAbnormalDays: number
}

// 日报/周报
export interface WorkReport {
  systemName: string
  groupName: string
  className: string
  userName: string
  status: number
  goWorks: { time: string; clockInStatusName: string }[]
  offWorks: { time: string; clockInStatusName: string }[]
  overtime: { overTime: number }
  leaderStatus: string
  submitTime: number
  // 周报额外字段
  goWorkDays?: number
  outDays?: number
  leaveDays?: number
}

// 每日Top20工时数据
export interface DailyTop20Item {
  userName: string
  userId: string
  orgName: string
  workHours: number
}

export interface DailyTop20Response {
  dates: string[]
  data: Record<string, DailyTop20Item[]>
}
