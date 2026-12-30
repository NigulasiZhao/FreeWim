import { api } from './request'

// 禅道任务加班申请列表项
export interface ZentaoTaskApplyItem {
  id: number
  taskName: string | null
  estimate: number | null
  timeLeft: number | null
  taskStatus: string | null
  estStarted: string | null
  deadline: string | null
  taskDesc: string | null
  target: string | null
  planFinishAct: string | null
  realJob: string | null
  isPriority: number | null
  zentaoTaskContractInfoId: string | null
  contractId: string | null
  contractUnit: string | null
  projectName: string | null
  cusId: string | null
  orderNo: string | null
  pmsProjectName: string | null
  workContent: string | null
  applicationStatus: string | null
}

export interface SaveResult {
  success: boolean
  message: string
}

// 按开始日期分组的统计行（含组内任务明细）
export interface ZentaoTaskApplyGroup {
  estStarted: string | null
  taskCount: number
  totalEstimate: number
  totalTimeLeft: number
  applicationStatus: string | null
  tasks: ZentaoTaskApplyItem[]
}

// 分组统计查询结果
export interface ZentaoTaskApplyGroupResult {
  total: number
  summary: {
    taskcount: number
    totalestimate: number
    totaltimeleft: number
  }
  rows: ZentaoTaskApplyGroup[]
}

// 查询禅道任务加班申请列表（日期范围按 eststarted 过滤，分页）
export async function queryOvertimeApplyTasks(params?: {
  startDate?: string
  endDate?: string
  index?: number
  size?: number
}) {
  const query: Record<string, string> = {}
  if (params?.startDate) query.startDate = params.startDate
  if (params?.endDate) query.endDate = params.endDate
  if (params?.index) query.index = String(params.index)
  if (params?.size) query.size = String(params.size)
  return api.get<ZentaoTaskApplyItem[]>(
    '/api/ZentaoTask/QueryOvertimeApplyTasks',
    Object.keys(query).length > 0 ? query : undefined
  )
}

// 按开始日期分组统计（SQL 聚合 + 服务端分页）
export async function queryOvertimeApplyGroups(params?: {
  startDate?: string
  endDate?: string
  index?: number
  size?: number
}) {
  const query: Record<string, string> = {}
  if (params?.startDate) query.startDate = params.startDate
  if (params?.endDate) query.endDate = params.endDate
  if (params?.index) query.index = String(params.index)
  if (params?.size) query.size = String(params.size)
  return api.get<ZentaoTaskApplyGroupResult>(
    '/api/ZentaoTask/QueryOvertimeApplyGroups',
    Object.keys(query).length > 0 ? query : undefined
  )
}

// 更新是否优先申请加班（同一日期仅一条为 1）
export async function updateIsPriority(input: { id: number; isPriority: number }) {
  return api.post<SaveResult>('/api/ZentaoTask/UpdateIsPriority', input)
}

// 更新工作内容（仅未申请加班时可修改）
export async function updateWorkContent(input: { id: string; workContent: string }) {
  return api.post<SaveResult>('/api/ZentaoTask/UpdateWorkContent', input)
}

// 更新衡量目标/计划完成成果/实际从事工作与成果
export async function updateTaskContent(input: {
  id: number
  target: string
  planFinishAct: string
  realJob: string
}) {
  return api.post<SaveResult>('/api/ZentaoTask/UpdateTaskContent', input)
}

// 同步禅道任务（触发 ZentaoService.SynchronizationZentaoTask）
export async function syncZentaoTasks() {
  return api.get<boolean>('/api/PmisAndZentao/GetZentaoTask')
}

// 查询当前是否处于演练模式（true = 不会提交到 PMIS）
export async function getOvertimeSubmitMode() {
  return api.get<{ dryRun: boolean; message: string }>('/api/ZentaoTask/GetOvertimeSubmitMode')
}

// 提交指定日期的加班申请
// 任务由后端自动挑选：优先标记(ispriority=1)优先，其次剩余工时(timeleft)最多的
export async function applyOvertimeWork(workDate: string) {
  return api.post<{
    success: boolean
    message: string
    taskId?: number
    taskName?: string
    orderId?: string
  }>('/api/ZentaoTask/ApplyOvertimeWork', { workDate })
}

// 撤销 PMIS 上已提交的加班申请单
export async function withdrawOvertimeWork(workDate: string) {
  return api.post<{
    success: boolean
    message: string
  }>('/api/ZentaoTask/WithdrawOvertimeWork', { workDate })
}
