namespace FreeWim.Models.PmisAndZentao.Dto;

/// <summary>
/// 按周查询组内人员周报摘要的入参
/// </summary>
public class WeeklyReportSummaryInput
{
    /// <summary>该周的周一 yyyy-MM-dd</summary>
    public string? BeginDate { get; set; }

    /// <summary>该周的周日 yyyy-MM-dd</summary>
    public string? EndDate { get; set; }

    /// <summary>人员组ID（pid），默认管网产品组 67</summary>
    public string? Pid { get; set; }
}

/// <summary>
/// 单人单周周报摘要（列表行）
/// </summary>
public class WeeklyReportSummaryItem
{
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string OrgName { get; set; } = string.Empty;

    /// <summary>周一</summary>
    public string BeginDate { get; set; } = string.Empty;

    /// <summary>周日</summary>
    public string EndDate { get; set; } = string.Empty;

    /// <summary>周标识，如 2026-48</summary>
    public string FillWeek { get; set; } = string.Empty;

    /// <summary>上班天数</summary>
    public double GoWorkDays { get; set; }

    /// <summary>出差天数</summary>
    public double OutDays { get; set; }

    /// <summary>请假天数</summary>
    public double LeaveDays { get; set; }

    /// <summary>加班小时</summary>
    public double Overtime { get; set; }

    /// <summary>PMIS 是否存在该周周报数据</summary>
    public bool HaveData { get; set; }

    /// <summary>是否已提交周报</summary>
    public bool Submitted { get; set; }

    /// <summary>PMIS 周报状态（1=已上报）</summary>
    public int Status { get; set; }

    /// <summary>提交时间（Unix 秒）</summary>
    public long? SubmitTime { get; set; }

    /// <summary>本周工作总结（含本周工作/下周计划）</summary>
    public string WorkSummary { get; set; } = string.Empty;
}
