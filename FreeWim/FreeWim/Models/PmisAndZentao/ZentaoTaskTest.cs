namespace FreeWim.Models.PmisAndZentao;

/// <summary>
/// 禅道任务DTO
/// </summary>
public class ZentaoTaskDto
{
    /// <summary>
    /// 任务id
    /// </summary>
    public int Id { get; set; }

    /// <summary>
    /// 项目id
    /// </summary>
    public int? Project { get; set; }

    /// <summary>
    /// 执行人id
    /// </summary>
    public int? Execution { get; set; }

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
    /// 本人登记工时
    /// </summary>
    public double? Consumed { get; set; }

    /// <summary>
    /// 登记工时
    /// </summary>
    public double? RegisterHours { get; set; }

    /// <summary>
    /// 任务状态
    /// </summary>
    public string? TaskStatus { get; set; }

    /// <summary>
    /// 开始日期
    /// </summary>
    public DateTime? EstStarted { get; set; }

    /// <summary>
    /// 截止日期
    /// </summary>
    public DateTime? Deadline { get; set; }

    /// <summary>
    /// 任务说明
    /// </summary>
    public string? TaskDesc { get; set; }

    /// <summary>
    /// 派单人
    /// </summary>
    public string? OpenedBy { get; set; }

    /// <summary>
    /// 派单日期
    /// </summary>
    public DateTime? OpenedDate { get; set; }

    /// <summary>
    /// 期望日期
    /// </summary>
    public DateTime? QiWangRiQi { get; set; }

    /// <summary>
    /// 项目名称
    /// </summary>
    public string? ExecutionName { get; set; }

    /// <summary>
    /// 项目名称带编号
    /// </summary>
    public string? ProjectName { get; set; }

    /// <summary>
    /// 项目编码
    /// </summary>
    public string? ProjectCode { get; set; }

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

/// <summary>
/// AI分析结果DTO
/// </summary>
public class AiTaskResult
{
    /// <summary>
    /// 项目名称
    /// </summary>
    public string? Project { get; set; }

    /// <summary>
    /// 模块名称
    /// </summary>
    public string? Module { get; set; }

    /// <summary>
    /// 需求描述
    /// </summary>
    public string? Requirement { get; set; }

    /// <summary>
    /// 功能描述
    /// </summary>
    public string? Function { get; set; }

    /// <summary>
    /// 提测日期
    /// </summary>
    public string? TestDate { get; set; }
}
