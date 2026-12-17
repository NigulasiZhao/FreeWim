namespace FreeWim.Models.PmisAndZentao.Dto;

/// <summary>
/// 禅道任务加班申请查询DTO
/// </summary>
public class ZentaoTaskApplyDto
{
    /// <summary>
    /// 禅道任务ID
    /// </summary>
    public int Id { get; set; }

    /// <summary>
    /// 任务名称
    /// </summary>
    public string? TaskName { get; set; }

    /// <summary>
    /// 预估工时
    /// </summary>
    public double? Estimate { get; set; }

    /// <summary>
    /// 剩余工时
    /// </summary>
    public double? TimeLeft { get; set; }

    /// <summary>
    /// 任务状态
    /// </summary>
    public string? TaskStatus { get; set; }

    /// <summary>
    /// 开始日期
    /// </summary>
    public string? EstStarted { get; set; }

    /// <summary>
    /// 截止日期
    /// </summary>
    public string? Deadline { get; set; }

    /// <summary>
    /// 任务说明
    /// </summary>
    public string? TaskDesc { get; set; }

    /// <summary>
    /// 衡量目标
    /// </summary>
    public string? Target { get; set; }

    /// <summary>
    /// 计划完成成果
    /// </summary>
    public string? PlanFinishAct { get; set; }

    /// <summary>
    /// 实际从事工作与成果
    /// </summary>
    public string? RealJob { get; set; }

    /// <summary>
    /// 是否优先申请加班
    /// </summary>
    public int? IsPriority { get; set; }

    /// <summary>
    /// 加班申请所用项目信息ID（子表主键）
    /// </summary>
    public string? ZentaoTaskContractInfoId { get; set; }

    /// <summary>
    /// 合同 ID
    /// </summary>
    public string? ContractId { get; set; }

    /// <summary>
    /// 合同单位
    /// </summary>
    public string? ContractUnit { get; set; }

    /// <summary>
    /// 项目名称
    /// </summary>
    public string? ProjectName { get; set; }

    /// <summary>
    /// 客户 ID
    /// </summary>
    public string? CusId { get; set; }

    /// <summary>
    /// 订单编号
    /// </summary>
    public string? OrderNo { get; set; }

    /// <summary>
    /// PMS 项目名称
    /// </summary>
    public string? PmsProjectName { get; set; }

    /// <summary>
    /// 工作内容
    /// </summary>
    public string? WorkContent { get; set; }

    /// <summary>
    /// 加班申请状态（已申请/未申请）
    /// </summary>
    public string? ApplicationStatus { get; set; }
}

/// <summary>
/// 禅道任务加班申请按开始日期分组统计DTO
/// </summary>
public class ZentaoTaskApplyGroupDto
{
    /// <summary>
    /// 开始日期
    /// </summary>
    public string? EstStarted { get; set; }

    /// <summary>
    /// 任务数量
    /// </summary>
    public int TaskCount { get; set; }

    /// <summary>
    /// 预估工时合计
    /// </summary>
    public double TotalEstimate { get; set; }

    /// <summary>
    /// 剩余工时合计
    /// </summary>
    public double TotalTimeLeft { get; set; }

    /// <summary>
    /// 申请状态（已申请/已取消/未申请）
    /// </summary>
    public string? ApplicationStatus { get; set; }

    /// <summary>
    /// 组内任务明细
    /// </summary>
    public List<ZentaoTaskApplyDto> Tasks { get; set; } = [];
}

/// <summary>
/// 更新是否优先申请加班入参
/// </summary>
public class UpdateIsPriorityInput
{
    /// <summary>
    /// 禅道任务ID
    /// </summary>
    public int Id { get; set; }

    /// <summary>
    /// 是否优先申请加班（1 是 / 0 否）
    /// </summary>
    public int IsPriority { get; set; }
}

/// <summary>
/// 更新工作内容入参
/// </summary>
public class UpdateWorkContentInput
{
    /// <summary>
    /// 加班申请所用项目信息ID（zentaotaskcontractinfo.id）
    /// </summary>
    public string Id { get; set; } = string.Empty;

    /// <summary>
    /// 工作内容
    /// </summary>
    public string? WorkContent { get; set; }
}

/// <summary>
/// 更新衡量目标/计划完成成果/实际从事工作入参
/// </summary>
public class UpdateTaskContentInput
{
    /// <summary>
    /// 禅道任务ID
    /// </summary>
    public int Id { get; set; }

    /// <summary>
    /// 衡量目标
    /// </summary>
    public string? Target { get; set; }

    /// <summary>
    /// 计划完成成果
    /// </summary>
    public string? PlanFinishAct { get; set; }

    /// <summary>
    /// 实际从事工作与成果
    /// </summary>
    public string? RealJob { get; set; }
}
