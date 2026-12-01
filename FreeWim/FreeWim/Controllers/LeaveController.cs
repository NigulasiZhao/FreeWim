using FreeWim.Services;
using Microsoft.AspNetCore.Mvc;
using FreeWim.Models.PmisAndZentao.Dto;
using FreeWim.Models.Attendance.Dto;
using Newtonsoft.Json.Linq;

namespace FreeWim.Controllers;

[ApiController]
[Route("api/[controller]/[action]")]
public class LeaveController(PmisService pmisService, AttendanceService attendanceService) : Controller
{
    [HttpPost]
    public async Task<IActionResult> QueryLeaveApply([FromBody] LeaveQueryRequest query)
    {
        try
        {
            var result = await pmisService.QueryLeaveApply(query);
            return Content(result.ToString(), "application/json");
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { Code = 500, ex.Message });
        }
    }

    [HttpPost]
    public async Task<IActionResult> QueryLeaveStatAbnormal([FromBody] LeaveQueryRequest query)
    {
        try
        {
            query.Size = 9999;
            var result = await pmisService.QueryLeaveApply(query);
            var rows = result["Response"]?["rows"] as JArray;

            // 固定的请假类型列 (英文名: 调休compensatedLeave, 事假personalLeave, 病假sickLeave, 婚假marriageLeave, 丧假bereavement, 产假maternityLeave, 产检假prenatalCheckup, 陪产假paternityLeave, 哺乳假nursingLeave, 路程假travelLeave)
            var leaveTypes = new Dictionary<string, string>
            {
                ["调休"] = "compensatedLeave",
                ["事假"] = "personalLeave",
                ["病假"] = "sickLeave",
                ["婚假"] = "marriageLeave",
                ["丧假"] = "bereavement",
                ["产假"] = "maternityLeave",
                ["产检假"] = "prenatalCheckup",
                ["陪产假"] = "paternityLeave",
                ["哺乳假"] = "nursingLeave",
                ["路程假"] = "travelLeave"
            };

            // 按 user_name 聚合各类型请假小时数（仅 COMPLETED 记录）
            var leaveAgg = new Dictionary<string, Dictionary<string, double>>(StringComparer.OrdinalIgnoreCase);
            var completedRows = (rows ?? new JArray())
                .Where(r => r["hddev_proc_status"]?.ToString() == "COMPLETED");
            foreach (var r in completedRows)
            {
                var name = r["user_name"]?.ToString() ?? "";
                if (string.IsNullOrEmpty(name)) continue;

                if (!leaveAgg.TryGetValue(name, out var agg))
                {
                    agg = new Dictionary<string, double>();
                    foreach (var enName in leaveTypes.Values) agg[enName] = 0;
                    leaveAgg[name] = agg;
                }

                var leaveType = r["leave_type$$text"]?.ToString() ?? "";
                if (leaveTypes.TryGetValue(leaveType, out var enName2))
                {
                    agg[enName2] += double.Parse(r["leave_hours"]?.ToString() ?? "0");
                }
            }

            // 考勤异常天数（缺卡/早退/补卡），复用考勤异常汇总服务
            var abnormalDict = new Dictionary<string, AttendanceAbnormalSummaryOutput>(StringComparer.OrdinalIgnoreCase);
            var abnormalList = attendanceService.GetAttendanceAbnormalSummary(new AttendanceAbnormalSummaryInput
            {
                StartTime = query.StartDate?.ToString("yyyy-MM-dd"),
                EndTime = query.EndDate?.ToString("yyyy-MM-dd"),
                OrgName = query.DepartmentName,
                UserName = query.ApplicantName,
                Page = 1,
                Rows = 99999
            });
            foreach (var a in abnormalList)
            {
                if (!string.IsNullOrEmpty(a.UserName)) abnormalDict[a.UserName] = a;
            }

            // 按 user_name 取并集合并（有请假无异常、有异常无请假的人都保留）
            const double hoursPerDay = 7.5;
            var merged = leaveAgg.Keys
                .Union(abnormalDict.Keys, StringComparer.OrdinalIgnoreCase)
                .Select(name =>
                {
                    var dict = new Dictionary<string, object> { ["user_name"] = name };

                    leaveAgg.TryGetValue(name, out var agg);
                    var leaveDays = 0.0;
                    foreach (var enName in leaveTypes.Values)
                    {
                        // 小时转天：7.5小时/天，四舍五入保留两位小数
                        var days = Math.Round((agg?.GetValueOrDefault(enName) ?? 0) / hoursPerDay, 2);
                        dict[enName] = days;
                        leaveDays += days;
                    }

                    abnormalDict.TryGetValue(name, out var abnormal);
                    var missingCardDays = abnormal?.MissingCardDays ?? 0;
                    var earlyLeaveDays = abnormal?.EarlyLeaveDays ?? 0;
                    var supplementCardDays = abnormal?.SupplementCardDays ?? 0;
                    dict["missingCardDays"] = missingCardDays;
                    dict["earlyLeaveDays"] = earlyLeaveDays;
                    dict["supplementCardDays"] = supplementCardDays;

                    // 合计 = 各类型请假天数 + 缺卡 + 早退 + 补卡
                    dict["total_days"] = Math.Round(leaveDays + missingCardDays + earlyLeaveDays + supplementCardDays, 2);

                    return dict;
                })
                .OrderByDescending(x => (double)x["total_days"])
                .ThenBy(x => x["user_name"]?.ToString(), StringComparer.Ordinal)
                .ToList();

            return Json(new { Code = 0, Message = "OK", Response = new { rows = merged, total = merged.Count } });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { Code = 500, ex.Message });
        }
    }
}
