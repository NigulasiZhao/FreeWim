namespace FreeWim.Models.PmisAndZentao.Dto;

/// <summary>
/// 按日期查询组内人员日报摘要的入参
/// </summary>
public class DailyReportSummaryInput
{
    /// <summary>查询日期 yyyy-MM-dd，默认当天</summary>
    public string? FillDate { get; set; }

    /// <summary>人员组ID（pid），默认管网产品组 67</summary>
    public string? Pid { get; set; }
}

/// <summary>
/// 单人单日日报摘要（列表行）
/// </summary>
public class DailyReportSummaryItem
{
    public string UserId { get; set; } = string.Empty;
    public string UserName { get; set; } = string.Empty;
    public string OrgName { get; set; } = string.Empty;
    public string FillDate { get; set; } = string.Empty;

    /// <summary>上班时间 HH:mm:ss</summary>
    public string GoTime { get; set; } = string.Empty;

    /// <summary>上班打卡状态（正常/迟到/缺卡...）</summary>
    public string GoStatus { get; set; } = string.Empty;

    /// <summary>下班时间 HH:mm:ss</summary>
    public string OffTime { get; set; } = string.Empty;

    /// <summary>下班打卡状态</summary>
    public string OffStatus { get; set; } = string.Empty;

    /// <summary>加班小时数</summary>
    public double Overtime { get; set; }

    /// <summary>PMIS 是否存在当天日报数据</summary>
    public bool HaveData { get; set; }

    /// <summary>是否已提交日报</summary>
    public bool Submitted { get; set; }

    /// <summary>PMIS 日报状态（1=已上报）</summary>
    public int Status { get; set; }

    /// <summary>提交时间（Unix 秒）</summary>
    public long? SubmitTime { get; set; }

    /// <summary>是否休息日</summary>
    public bool RestDay { get; set; }
}
