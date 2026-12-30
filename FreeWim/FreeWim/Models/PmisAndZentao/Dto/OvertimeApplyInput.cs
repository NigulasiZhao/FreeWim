namespace FreeWim.Models.PmisAndZentao.Dto;

/// <summary>
/// 加班申请/撤销 入参
/// </summary>
public class OvertimeApplyInput
{
    /// <summary>加班日期</summary>
    public DateTime? WorkDate { get; set; }

    /// <summary>指定禅道任务ID，为空时由后端按规则自动挑选</summary>
    public int? TaskId { get; set; }
}
