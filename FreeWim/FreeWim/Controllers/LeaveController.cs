using FreeWim.Services;
using Microsoft.AspNetCore.Mvc;
using FreeWim.Models.PmisAndZentao.Dto;
using Newtonsoft.Json.Linq;

namespace FreeWim.Controllers;

[ApiController]
[Route("api/[controller]/[action]")]
public class LeaveController(PmisService pmisService) : Controller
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
    public async Task<IActionResult> QueryLeaveHoursStat([FromBody] LeaveQueryRequest query)
    {
        try
        {
            query.Size= 9999;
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

            if (rows == null || rows.Count == 0)
            {
                // 返回空数据结构
                var emptyRows = new List<object>();
                return Json(new { Code = 0, Message = "OK", Response = new { rows = emptyRows, total = 0 } });
            }

            // 筛选 COMPLETED 记录
            var completedRows = rows.Where(r => r["hddev_proc_status"]?.ToString() == "COMPLETED").ToList();

            // 按 user_name 分组汇总各类型请假时长
            var grouped = completedRows
                .GroupBy(r => r["user_name"]?.ToString() ?? "")
                .Select(g =>
                {
                    var dict = new Dictionary<string, object>
                    {
                        ["user_name"] = g.Key
                    };

                    // 初始化各请假类型列（使用英文名）
                    foreach (var lt in leaveTypes)
                    {
                        dict[lt.Value] = 0.0;
                    }

                    // 累加各类型请假时长
                    foreach (var r in g)
                    {
                        var leaveType = r["leave_type$$text"]?.ToString() ?? "";
                        if (leaveTypes.TryGetValue(leaveType, out var enName))
                        {
                            var current = (double)(dict.GetValueOrDefault(enName) ?? 0.0);
                            var add = double.Parse(r["leave_hours"]?.ToString() ?? "0");
                            dict[enName] = current + add;
                        }
                    }

                    // 计算该用户的合计
                    var total = leaveTypes.Values.Sum(name => (double)(dict.GetValueOrDefault(name) ?? 0.0));
                    dict["total_hours"] = total;

                    return (Dictionary<string, object>)dict;
                })
                .OrderByDescending(x => x.GetValueOrDefault("total_hours"))
                .ToList();

            return Json(new { Code = 0, Message = "OK", Response = new { rows = grouped, total = grouped.Count } });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { Code = 500, ex.Message });
        }
    }
}
