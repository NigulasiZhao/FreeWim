namespace FreeWim.Models.PmisAndZentao.Dto;

/// <summary>
/// 加班申请挑选出的禅道任务
/// </summary>
public class OvertimeApplyTaskOutput
{
    public int Id { get; set; }
    public string? TaskName { get; set; }
    public DateTime EstStarted { get; set; }

    /// <summary>当日考勤规则，休息日走周末加班时段</summary>
    public string? CheckInRule { get; set; }
}

/// <summary>
/// 已提交的加班申请本地记录
/// </summary>
public class OvertimeRecordOutput
{
    public string? Id { get; set; }

    /// <summary>PMIS 加班申请单ID</summary>
    public string? OrderId { get; set; }
}
