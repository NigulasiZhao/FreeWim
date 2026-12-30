using System.Data;
using System.Globalization;
using Dapper;
using FreeWim.Models.PmisAndZentao;
using FreeWim.Models.PmisAndZentao.Dto;
using FreeWim.Models.Attendance;
using FreeWim.Utils;
using Microsoft.Extensions.AI;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Npgsql;
using JsonSerializer = System.Text.Json.JsonSerializer;
using System.Text.Json;

namespace FreeWim.Services;

public class PmisService(IConfiguration configuration, ILogger<ZentaoService> logger, PushMessageService pushMessageService, TokenService tokenService, IChatClient chatClient)
{
    /// <summary>
    /// 查询日报列表
    /// </summary>
    /// <returns></returns>
    public JObject QueryMyByDate()
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>();
        var httpHelper = new HttpRequestHelper();
        var postResponse = httpHelper.PostAsync(pmisInfo!.Url + "/unioa/job/userWork/queryMy", new
        {
            index = 1,
            size = 30,
            conditions = new object[] { },
            order = new object[] { },
            data = new
            {
                status = (object)null!,
                hasFile = (object)null!,
                time = new object[] { }
            }
        }, new Dictionary<string, string> { { "authorization", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
        var json = JObject.Parse(postResponse.Content.ReadAsStringAsync().Result);
        //var result = JsonSerializer.Deserialize<QueryMyByDateOutput>(postResponse.Content.ReadAsStringAsync().Result);
        return json;
    }

    /// <summary>
    /// 查询加班申请
    /// </summary>
    /// <param name="query"></param>
    /// <returns></returns>
    public async Task<JObject> QueryOvertimePlan(OvertimeQueryRequest query)
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var token = tokenService.GetTokenAsync();

        var conditions = new List<object>
        {
            new
            {
                Field = "plan_start_time",
                Value = new[]
                {
                    query.StartDate?.ToString("yyyy-MM-dd 00:00:00") ?? "2020-01-01 00:00:00",
                    query.EndDate?.ToString("yyyy-MM-dd 23:59:59") ?? "2099-12-31 23:59:59"
                },
                Operate = "between",
                Relation = "and"
            }
        };

        if (!string.IsNullOrEmpty(query.DepartmentName))
        {
            conditions.Add(new
            {
                Field = "org_id$$text",
                Value = query.DepartmentName,
                Operate = "=",
                Relation = "and"
            });
        }

        if (!string.IsNullOrEmpty(query.ApplicantName))
        {
            conditions.Add(new
            {
                Field = "user_id$$text",
                Value = query.ApplicantName,
                Operate = "=",
                Relation = "and"
            });
        }

        if (!string.IsNullOrEmpty(query.Status))
        {
            var parts = query.Status.Split(':');
            if (parts.Length == 2)
            {
                conditions.Add(new
                {
                    Field = parts[0],
                    Value = parts[1],
                    Operate = "=",
                    Relation = "and"
                });
            }
        }

        var payload = new
        {
            index = query.Index,
            size = query.Size,
            conditions,
            order = new[]
            {
                new { Field = "work_date", Type = -1 },
                new { Field = "plan_start_time", Type = -1 }
            },
            conditionsSql = new object[] { }
        };

        var httpHelper = new HttpRequestHelper();
        var response = await httpHelper.PostAsync(
            $"{pmisInfo.Url}/hddev/form/formobjectdata/oa_workovertime_plan_apply:21/query.json",
            payload,
            new Dictionary<string, string>
            {
                { "token", token ?? string.Empty },
                { "uniwaterUtoken", token ?? string.Empty }
            }
        );

        var content = await response.Content.ReadAsStringAsync();
        return JObject.Parse(content);
    }

    public void RestDayOvertimeReminder()
    {
        try
        {
            using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
            var tomorrow = DateTime.Now.Date.AddDays(1);
            var rule = dbConnection.Query<string>($@"select checkinrule from public.attendancerecordday 
                                                     where to_char(attendancedate,'yyyy-MM-dd') = '{tomorrow:yyyy-MM-dd}'").FirstOrDefault();
            if (rule is not "休息") return;

            var sql = $@"
                WITH ConstantGroups AS (
                    SELECT 
                        attendancedate::date AS attendancedate,
                        attendancedate::date - (ROW_NUMBER() OVER (ORDER BY attendancedate))::int AS grp
                    FROM public.attendancerecordday
                    WHERE checkinrule = '休息'
                ),
                TargetGroup AS (
                    SELECT grp
                    FROM ConstantGroups
                    WHERE attendancedate::date = '{tomorrow:yyyy-MM-dd}'::date
                )
                SELECT MAX(attendancedate) AS end_date
                FROM ConstantGroups
                WHERE grp = (SELECT grp FROM TargetGroup)";
            var lastRestDay = dbConnection.Query<DateTime?>(sql).FirstOrDefault() ?? tomorrow;
            var startTime = new DateTime(lastRestDay.Year, lastRestDay.Month, lastRestDay.Day, 00, 00, 00);
            var endTime = new DateTime(lastRestDay.Year, lastRestDay.Month, lastRestDay.Day, 23, 59, 59);

            var listOfPersonnel = configuration.GetSection("ListOfPersonnel").Get<List<ListOfPersonnel>>() ?? [];
            var result = QueryOvertimePlan(new OvertimeQueryRequest
            {
                StartDate = startTime,
                EndDate = endTime,
                Index = 1,
                Size = 1000
            }).Result;

            var rows = result["Response"]?["rows"] as JArray;
            if (rows == null || rows.Count == 0) return;
            var nameMap = listOfPersonnel
                .Where(p => !string.IsNullOrEmpty(p.RealName))
                .ToDictionary(p => p.RealName!, p => p.FlowerName ?? p.RealName);

            var lines = new List<string>();
            foreach (var row in rows)
            {
                var realName = row["user_id$$text"]?.ToString() ?? string.Empty;
                if (!nameMap.ContainsKey(realName)) continue;
                var start = row["plan_start_time"]?.ToString() ?? "";
                var end = row["plan_end_time"]?.ToString() ?? "";
                if (!string.IsNullOrEmpty(start)) start = start.Replace("T", " ");
                if (!string.IsNullOrEmpty(end)) end = end.Replace("T", " ");
                var flowerName = nameMap[realName];
                lines.Add($"{flowerName} {start} ~ {end}");
            }
            if (lines.Count == 0) return;

            var msg = string.Join("\n", lines);
            pushMessageService.Push("休息日加班提醒", msg, PushMessageService.PushIcon.OverTime);
        }
        catch (Exception e)
        {
            pushMessageService.Push("休息日加班提醒异常", e.Message, PushMessageService.PushIcon.Alert);
        }
    }

    /// <summary>
    /// 根据日期及用户ID获取每日工作计划明细
    /// </summary>
    /// <param name="fillDate"></param>
    /// <param name="userId"></param>
    /// <returns></returns>
    public JObject QueryWorkDetailByDate(string fillDate, string userId)
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>();
        var httpHelper = new HttpRequestHelper();
        var getResponse = httpHelper.GetAsync(pmisInfo!.Url + $"/unioa/job/userWork/getByDateAndUserId?fillDate={fillDate}&userId={userId}&type=0",
            new Dictionary<string, string> { { "authorization", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
        var json = JObject.Parse(getResponse.Content.ReadAsStringAsync().Result);
        //var result = JsonSerializer.Deserialize<GetByDateAndUserIdResponse>(getResponse.Content.ReadAsStringAsync().Result);
        return json;
    }

    /// <summary>
    /// 根据日期及用户ID获取每日工作计划明细（不传 type）
    /// </summary>
    /// <param name="fillDate"></param>
    /// <param name="userId"></param>
    /// <returns></returns>
    public JObject QueryWorkDetailByDateNoType(string fillDate, string userId)
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>();
        var httpHelper = new HttpRequestHelper();
        var getResponse = httpHelper.GetAsync(pmisInfo!.Url + $"/unioa/job/userWork/getByDateAndUserId?fillDate={fillDate}&userId={userId}",
            new Dictionary<string, string> { { "authorization", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
        var json = JObject.Parse(getResponse.Content.ReadAsStringAsync().Result);
        return json;
    }

    /// <summary>
    /// 获取指定组（pid）下的所有人员信息
    /// </summary>
    /// <param name="pid">人员组ID，如 67（管网产品组）</param>
    /// <returns>人员列表（id/name/orgName...）</returns>
    public JArray QueryGroupUsers(string pid)
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var token = tokenService.GetTokenAsync() ?? string.Empty;
        var httpHelper = new HttpRequestHelper();
        var response = httpHelper.PostAsync($"{pmisInfo.Url}/sys/user/groupOfUser.json?=",
            new { pid },
            new Dictionary<string, string>
            {
                { "tenant-id", pmisInfo.App ?? string.Empty },
                { "token", token },
                { "uniwaterUtoken", token }
            }).Result;
        var json = JObject.Parse(response.Content.ReadAsStringAsync().Result);
        return json["Response"] as JArray ?? [];
    }

    /// <summary>
    /// 按日期查询组内所有人员的日报摘要：
    /// 先调 groupOfUser.json 取人员，再逐人拼 userId 调 getByDateAndUserId，组装返回
    /// </summary>
    /// <param name="fillDate">yyyy-MM-dd</param>
    /// <param name="pid">人员组ID</param>
    public async Task<List<DailyReportSummaryItem>> QueryDailyReportSummary(string fillDate, string pid)
    {
        var users = QueryGroupUsers(pid)
            .OfType<JObject>()
            .Where(u => u["type"]?.ToString() == "user" || u["type"] == null)
            .ToList();

        using var semaphore = new SemaphoreSlim(8);
        var tasks = users.Select(async user =>
        {
            await semaphore.WaitAsync();
            try
            {
                var item = new DailyReportSummaryItem
                {
                    UserId = user["id"]?.ToString() ?? string.Empty,
                    UserName = user["name"]?.ToString() ?? string.Empty,
                    OrgName = user["orgName"]?.ToString() ?? string.Empty,
                    FillDate = fillDate
                };
                if (string.IsNullOrEmpty(item.UserId)) return item;

                try
                {
                    // 单人查询失败不阻塞整体
                    var body = await Task.Run(() => QueryWorkDetailByDateNoType(fillDate, item.UserId));
                    if (body["Code"]?.ToString() == "0" && body["Response"] is JObject resp)
                    {
                        item.HaveData = resp["haveData"]?.Value<bool>() ?? false;
                        item.Status = resp["status"]?.Value<int?>() ?? 0;
                        item.SubmitTime = resp["submitTime"]?.Value<long?>();
                        item.RestDay = resp["restDay"]?.Value<bool>() ?? false;
                        item.Overtime = double.TryParse(resp["overtime"]?["overTime"]?.ToString(), out var ot) ? ot : 0;
                        item.Submitted = item.HaveData && item.Status == 1;

                        if (resp["goWorks"] is JArray goWorks && goWorks.Count > 0)
                        {
                            item.GoTime = goWorks[0]["time"]?.ToString() ?? string.Empty;
                            item.GoStatus = goWorks[0]["clockInStatusName"]?.ToString() ?? string.Empty;
                        }
                        if (resp["offWorks"] is JArray offWorks && offWorks.Count > 0)
                        {
                            var last = offWorks.OfType<JObject>().Last();
                            item.OffTime = last["time"]?.ToString() ?? string.Empty;
                            item.OffStatus = last["clockInStatusName"]?.ToString() ?? string.Empty;
                        }
                    }
                }
                catch
                {
                    // 忽略单人异常
                }

                return item;
            }
            finally
            {
                semaphore.Release();
            }
        });

        var results = await Task.WhenAll(tasks);
        return results.ToList();
    }

    /// <summary>
    /// 按周查询组内所有人员的周报摘要（上班/出差/请假天数、加班、是否提交等）
    /// </summary>
    /// <param name="beginDate">该周周一 yyyy-MM-dd</param>
    /// <param name="endDate">该周周日 yyyy-MM-dd</param>
    /// <param name="pid">人员组ID</param>
    public async Task<List<WeeklyReportSummaryItem>> QueryWeeklyReportSummary(string beginDate, string endDate, string pid)
    {
        var users = QueryGroupUsers(pid)
            .OfType<JObject>()
            .Where(u => u["type"]?.ToString() == "user" || u["type"] == null)
            .ToList();

        using var semaphore = new SemaphoreSlim(8);
        var tasks = users.Select(async user =>
        {
            await semaphore.WaitAsync();
            try
            {
                var item = new WeeklyReportSummaryItem
                {
                    UserId = user["id"]?.ToString() ?? string.Empty,
                    UserName = user["name"]?.ToString() ?? string.Empty,
                    OrgName = user["orgName"]?.ToString() ?? string.Empty,
                    BeginDate = beginDate,
                    EndDate = endDate
                };
                if (string.IsNullOrEmpty(item.UserId)) return item;

                try
                {
                    // 单人周报查询失败不阻塞整体
                    var weekInfo = new WeekDayInfo { StartOfWeek = beginDate, EndOfWeek = endDate };
                    var body = await Task.Run(() => QueryWorkByWeek(weekInfo, item.UserId));
                    if (body["Code"]?.ToString() != "0" || body["Response"] is not JObject resp) return item;

                    item.HaveData = resp["haveData"]?.Value<bool>() ?? false;
                    item.Status = resp["status"]?.Value<int?>() ?? 0;
                    item.SubmitTime = resp["submitTime"]?.Value<long?>();
                    item.FillWeek = resp["fillWeek"]?.ToString() ?? string.Empty;
                    item.WorkSummary = resp["workSummary"]?.ToString() ?? string.Empty;
                    item.Submitted = item.HaveData && item.Status == 1;
                    item.GoWorkDays = double.TryParse(resp["goWorkDays"]?.ToString(), out var gw) ? gw : 0;
                    item.OutDays = double.TryParse(resp["outDays"]?.ToString(), out var od) ? od : 0;
                    item.LeaveDays = double.TryParse(resp["leaveDays"]?.ToString(), out var ld) ? ld : 0;
                    item.Overtime = double.TryParse(resp["overtime"]?.ToString(), out var ot) ? ot : 0;
                }
                catch
                {
                    // 忽略单人异常
                }

                return item;
            }
            finally
            {
                semaphore.Release();
            }
        });

        var results = await Task.WhenAll(tasks);
        return results.ToList();
    }

    /// <summary>
    /// 提交工作日报
    /// </summary>
    /// <param name="fillDate"></param>
    /// <param name="userId"></param>
    public PMISInsertResponse CommitWorkLogByDate(string fillDate, string userId)
    {
        /*
         * target:衡量目标
         * planFinishAct:计划完成成果
         * realJob:实际从事工作与成果
         * responsibility:所属职责
         * workType:工作分类     planfinishact   realjob
         */
        try
        {
            var attempt = 0;
            using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
            var finishCount = 0;
            var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
            var httpHelper = new HttpRequestHelper();
            var workLogBody = QueryWorkDetailByDate(fillDate, userId);
            while (int.Parse(workLogBody["Code"]?.ToString() ?? string.Empty) != 0 || !bool.Parse(workLogBody["Success"]?.ToString() ?? string.Empty))
                try
                {
                    if (attempt >= 20)
                    {
                        pushMessageService.Push("提交日报异常", "多次尝试获取今日工作内容失败", PushMessageService.PushIcon.Alert);
                        break;
                    }

                    attempt++;
                    workLogBody = QueryWorkDetailByDate(fillDate, userId);
                }
                catch (Exception)
                {
                    // ignored
                }

            workLogBody["Response"]!["status"] = 1;
            if (workLogBody["Response"]?["details"] is JArray dataArray)
            {
                var ztTaskIds = dataArray
                    .Select(item => item["ztTaskId"]?.ToString())
                    .Where(idStr => int.TryParse(idStr, out _)) // 过滤无效值
                    .Select(idStr => int.Parse(idStr!)) // 安全解析为 int
                    .Distinct()
                    .ToArray();
                var zenTaoList = dbConnection.Query(@"select id,target,planfinishact,realjob from public.zentaotask WHERE ID = ANY(:id)", new { id = ztTaskIds })
                    .ToDictionary(row => (string)row.id.ToString(), row => new
                    {
                        Target = (string)row.target,
                        PlanFinishAct = (string)row.planfinishact,
                        RealJob = (string)row.realjob
                    });
                foreach (var jToken in dataArray)
                {
                    var item = (JObject)jToken;
                    item["target"] = zenTaoList.ContainsKey(jToken["ztTaskId"]?.ToString() ?? string.Empty) ? zenTaoList[jToken["ztTaskId"]?.ToString() ?? string.Empty].Target : item["description"];
                    item["planFinishAct"] = zenTaoList.ContainsKey(jToken["ztTaskId"]?.ToString() ?? string.Empty)
                        ? zenTaoList[jToken["ztTaskId"]?.ToString() ?? string.Empty].PlanFinishAct
                        : item["description"];
                    item["responsibility"] = pmisInfo.WorkContent;
                    item["workType"] = pmisInfo.WorkType;
                    item["realJob"] = zenTaoList.ContainsKey(jToken["ztTaskId"]?.ToString() ?? string.Empty) ? zenTaoList[jToken["ztTaskId"]?.ToString() ?? string.Empty].RealJob : item["description"];
                    finishCount++;
                }
            }

            var res = workLogBody["Response"]?.ToString(Formatting.None);
            var postRespone = httpHelper.PostAsyncStringBody(pmisInfo?.Url + "/unioa/job/userWork/insert", workLogBody["Response"]?.ToString(Formatting.None),
                    new Dictionary<string, string> { { "authorization", tokenService.GetTokenAsync() ?? string.Empty } })
                .Result;
            var result = JsonSerializer.Deserialize<PMISInsertResponse>(postRespone.Content.ReadAsStringAsync().Result);
            if (result is { Success: true }) pushMessageService.Push("日报", $"{DateTime.Now:yyyy-MM-dd}已发送\n今日完成" + finishCount + " 条任务", PushMessageService.PushIcon.Note);
            else pushMessageService.Push("日报错误", postRespone.Content.ReadAsStringAsync().Result, PushMessageService.PushIcon.Alert);
            return result ?? new PMISInsertResponse();
        }
        catch (Exception e)
        {
            pushMessageService.Push("提交日报异常", e.Message, PushMessageService.PushIcon.Alert);
            logger.LogError("提交日报异常:" + e.Message);
            return new PMISInsertResponse();
        }
    }

    /// <summary>
    /// 通过项目编码获取PMIS项目信息
    /// </summary>
    /// <param name="projectCode"></param>
    /// <returns></returns>
    public ProjectInfo GetProjectInfo(string projectCode)
    {
        var projectInfo = new ProjectInfo();
        var httpHelper = new HttpRequestHelper();
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var requestObject = new
        {
            index = 1,
            size = 99999,
            conditions = new[]
                {
                    new
                    {
                        Field = "type",
                        Value = "project",
                        Operate = "=",
                        Relation = "and"
                    },
                    new
                    {
                        Field = "id",
                        Value = projectCode,
                        Operate = "=",
                        Relation = "and"
                    }
                },
            order = Array.Empty<object>()
        };
        var postRespone = httpHelper.PostAsync(pmisInfo.Url + "/unioa/projectPlan/listProject", requestObject,
                new Dictionary<string, string> { { "authorization", tokenService.GetTokenAsync() ?? string.Empty } })
            .Result;
        var projectJson = JObject.Parse(postRespone.Content.ReadAsStringAsync().Result);
        if (projectJson["Response"] != null)
            if (projectJson["Response"]?["rows"] is JArray { Count: > 0 } dataArray)
            {
                var jToken = dataArray.First();
                projectInfo.contract_id = jToken["id"]!.ToString();
                projectInfo.contract_unit = jToken["contractUnit"]!.ToString();
                projectInfo.project_name = jToken["name"]!.ToString();
                projectInfo.pmsprojectname = jToken["name"]!.ToString();

                // 根据contract_unit获取cus_id
                if (!string.IsNullOrEmpty(projectInfo.contract_unit))
                {
                    var cusRequestObject = new
                    {
                        url = "https://pms.hddznet.com/PmsAPI/WorkOrderFlowAPI.asmx/GetCustomerLst",
                        body = new { CusName = projectInfo.contract_unit },
                        headers = new Dictionary<string, string> { { "Content-Type", "text/plain" } }
                    };
                    var cusResponse = httpHelper.PostAsync(pmisInfo.Url + "/hddev/sys/sysinterface/externalInterface/post", cusRequestObject,
                            new Dictionary<string, string>
                            {
                                { "token", tokenService.GetTokenAsync() ?? string.Empty },
                                { "uniwaterUtoken", tokenService.GetTokenAsync() ?? string.Empty }
                            })
                        .Result;
                    var cusJson = JObject.Parse(cusResponse.Content.ReadAsStringAsync().Result);
                    if (cusJson["Response"] is JArray { Count: > 0 } cusDataArray)
                    {
                        // 从模糊搜索结果中找到CusName完全匹配的记录
                        var matchedCus = cusDataArray.FirstOrDefault(c =>
                            string.Equals(c["CusName"]?.ToString(), projectInfo.contract_unit, StringComparison.OrdinalIgnoreCase));
                        if (matchedCus != null)
                        {
                            projectInfo.cus_id = matchedCus["Id"]?.ToString();
                            projectInfo.contract_unit = matchedCus["CusName"]?.ToString();
                        }
                    }

                    // 根据cus_id和contract_id获取项目编号
                    if (!string.IsNullOrEmpty(projectInfo.cus_id) && !string.IsNullOrEmpty(projectInfo.contract_id))
                    {
                        var cusKey = decimal.TryParse(projectInfo.cus_id, out var cusIdVal) ? cusIdVal : (decimal?)null;
                        if (cusKey.HasValue)
                        {
                            var projectNoRequest = new
                            {
                                url = "https://pms.hddznet.com/PmsAPI/WorkOrderFlowAPI.asmx/GetPMSXiangMuNumberForCusId",
                                body = new { CusKey = cusKey.Value, DataType = "xiangmu", ProjectNo = projectInfo.contract_id },
                                headers = new Dictionary<string, string> { { "Content-Type", "text/plain" } }
                            };
                            var projectNoResponse = httpHelper.PostAsync(pmisInfo.Url + "/hddev/sys/sysinterface/externalInterface/post", projectNoRequest,
                                    new Dictionary<string, string>
                                    {
                                        { "token", tokenService.GetTokenAsync() ?? string.Empty },
                                        { "uniwaterUtoken", tokenService.GetTokenAsync() ?? string.Empty }
                                    })
                                .Result;
                            var projectNoJson = JObject.Parse(projectNoResponse.Content.ReadAsStringAsync().Result);
                            if (projectNoJson["Response"] is JArray { Count: > 0 } projectNoDataArray)
                            {
                                var projectNoItem = projectNoDataArray.First();
                                projectInfo.order_no = projectNoItem["ProjectNo"]?.ToString();
                                projectInfo.contract_id = projectNoItem["ProjectNo"]?.ToString();
                                projectInfo.project_name = projectNoItem["ProjectName"]?.ToString();
                            }
                            else
                            {
                                // Response为空时，用FZB再获取一次
                                var retryRequest = new
                                {
                                    url = "https://pms.hddznet.com/PmsAPI/WorkOrderFlowAPI.asmx/GetPMSXiangMuNumberForCusId",
                                    body = new { CusKey = cusKey.Value, DataType = "xiangmu", ProjectNo = "FZB" },
                                    headers = new Dictionary<string, string> { { "Content-Type", "text/plain" } }
                                };
                                var retryResponse = httpHelper.PostAsync(pmisInfo.Url + "/hddev/sys/sysinterface/externalInterface/post", retryRequest,
                                        new Dictionary<string, string>
                                        {
                                            { "token", tokenService.GetTokenAsync() ?? string.Empty },
                                            { "uniwaterUtoken", tokenService.GetTokenAsync() ?? string.Empty }
                                        })
                                    .Result;
                                var retryJson = JObject.Parse(retryResponse.Content.ReadAsStringAsync().Result);
                                if (retryJson["Response"] is JArray { Count: > 0 } retryDataArray)
                                {
                                    var retryItem = retryDataArray.First();
                                    projectInfo.order_no = retryItem["ProjectNo"]?.ToString();
                                    projectInfo.contract_id = retryItem["ProjectNo"]?.ToString();
                                    projectInfo.project_name = retryItem["ProjectName"]?.ToString();
                                }
                            }
                        }
                    }
                }
            }

        return projectInfo;
    }

    /// <summary>
    /// 创建加班第一步
    /// </summary>
    /// <param name="projectInfo"></param>
    /// <param name="orderNo"></param>
    /// <returns></returns> 
    public string OvertimeWork_Insert(ProjectInfo projectInfo, string orderNo, string Content, bool isDayRest, DateTime workDate)
    {
        var id = string.Empty;
        var httpHelper = new HttpRequestHelper();
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var PlanStartDate = isDayRest
            ? workDate.ToString("yyyy-MM-dd") + (string.IsNullOrEmpty(pmisInfo.WeekOverStartTime) ? " 07:00:00" : " " + pmisInfo.WeekOverStartTime)
            : workDate.ToString("yyyy-MM-dd") + " " + pmisInfo.OverStartTime;
        var PlanEndDate = isDayRest
            ? workDate.ToString("yyyy-MM-dd") + (string.IsNullOrEmpty(pmisInfo.WeekOverEndTime) ? " 19:30:00" : " " + pmisInfo.WeekOverEndTime)
            : workDate.ToString("yyyy-MM-dd") + " " + pmisInfo.OverEndTime;
        var requestObject = new Dictionary<string, object?>
        {
            { "child_groups", new object[] { } },
            { "contract_id", projectInfo.contract_id },
            { "contract_unit", projectInfo.contract_unit },
            { "cus_id", projectInfo.cus_id },
            { "notice_id", null },
            { "order_no", orderNo },
            { "org_id", "67" },
            { "org_id$$text", "管网产品组" },
            { "plan_end_time", PlanEndDate },
            { "plan_start_time", PlanStartDate },
            {
                "plan_work_overtime_hour",
                (DateTime.Parse(PlanEndDate) - DateTime.Parse(PlanStartDate)).TotalHours
            },
            { "pms_pushed", "0" },
            { "position", "1" },
            { "position$$text", "公司" },
            { "product_name", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? "GIS管网地理系统" : "" } , // null 明确声明
            { "product_name$$text", "" },
            { "project_name", projectInfo.project_name },
            { "reason", "1" },
            { "reason$$text", "上线支撑" },
            { "remark", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? DateTime.Now.Year.ToString() + "年度计划" : "" },
            { "subject_matter", Content },
            { "user_id", pmisInfo.UserId },
            { "user_id$$text", pmisInfo.UserName },
            { "user_sn", pmisInfo.UserAccount },
            { "work_date", workDate.ToString("yyyy-MM-dd") },
            { "work_overtime_type", isDayRest ? "2" : "1" },
            { "work_overtime_type$$text", isDayRest ? "周末" : "延时加班" },
            { "work_type", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? "3" : "1" },
            { "work_type$$text", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? "产品开发/测试/设计" : "项目开发/测试/设计" }
        };
        var json = JsonConvert.SerializeObject(requestObject, Formatting.Indented);
        var postRespone = httpHelper.PostAsync(pmisInfo.Url + "/hddev/form/formobjectdata/oa_workovertime_plan_apply:22/insert.json", requestObject,
                new Dictionary<string, string> { { "token", tokenService.GetTokenAsync() ?? string.Empty }, { "uniwaterutoken", tokenService.GetTokenAsync() ?? string.Empty } })
            .Result;
        var projectJson = JObject.Parse(postRespone.Content.ReadAsStringAsync().Result);
        if (projectJson["Response"] == null) return id;
        if (projectJson["Response"]!["id"] != null)
            id = projectJson["Response"]!["id"]!.ToString();

        return id;
    }

    /// <summary>
    /// 创建加班第二步
    /// </summary>
    /// <param name="projectInfo"></param>
    /// <param name="id"></param>
    /// <param name="orderNo"></param>
    /// <returns></returns>
    public string OvertimeWork_CreateOrder(ProjectInfo projectInfo, string id, string orderNo, string Content, bool isDayRest, DateTime workDate)
    {
        var ProcessId = string.Empty;
        var httpHelper = new HttpRequestHelper();
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var PlanStartDate = isDayRest
            ? workDate.ToString("yyyy-MM-dd") + (string.IsNullOrEmpty(pmisInfo.WeekOverStartTime) ? " 07:00:00" : " " + pmisInfo.WeekOverStartTime)
            : workDate.ToString("yyyy-MM-dd") + " " + pmisInfo.OverStartTime;
        var PlanEndDate = isDayRest
            ? workDate.ToString("yyyy-MM-dd") + (string.IsNullOrEmpty(pmisInfo.WeekOverEndTime) ? " 19:30:00" : " " + pmisInfo.WeekOverEndTime)
            : workDate.ToString("yyyy-MM-dd") + " " + pmisInfo.OverEndTime;
        var requestObject = new Dictionary<string, object?>
        {
            { "", "" },
            { "$$formHtmlId", isDayRest ? "6e670a6f51474a53914aad6ec75521b1" : "393c194b7384423299e61b02ac6c6d9d" },
            { "$$objectPK", "id" },
            { "$$saveFields", "" },
            { "$$saveType", "N" },
            { "child_groups", new object[] { } },
            { "contract_id", projectInfo.contract_id },
            { "contract_unit", projectInfo.contract_unit },
            { "creator_duty", null },
            { "creator_gid", "67" },
            { "creator_gnm", "管网产品组" },
            { "creator_id", pmisInfo.UserId },
            { "creator_mobile", pmisInfo.UserMobile },
            { "creator_nm", pmisInfo.UserName },
            { "creator_sn", pmisInfo.UserAccount },
            { "cus_id", projectInfo.cus_id },
            { "id", id },
            { "notice_id", null },
            { "order_no", orderNo },
            { "org_id", "67" },
            { "org_id$$text", "管网产品组" },
            { "plan_end_time", PlanEndDate },
            { "plan_start_time", PlanStartDate },
            {
                "plan_work_overtime_hour",
                (DateTime.Parse(PlanEndDate) - DateTime.Parse(PlanStartDate)).TotalHours
            },
            { "pms_pushed", "0" },
            { "position", "1" },
            { "position$$text", "公司" },
            { "product_name", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? "GIS管网地理系统" : "" }, // null 明确声明
            { "product_name$$text", "" },
            { "project_name", projectInfo.project_name },
            { "reason", "1" },
            { "reason$$text", "上线支撑" },
            { "remark", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? DateTime.Now.Year.ToString() + "年度计划" : "" },
            { "subject_matter", Content },
            { "user_id", pmisInfo.UserId },
            { "user_id$$text", pmisInfo.UserName },
            { "user_sn", pmisInfo.UserAccount },
            { "work_date", DateTime.Now.ToString("yyyy-MM-dd") },
            { "work_overtime_type", isDayRest ? "2" : "1" },
            { "work_overtime_type$$text", isDayRest ? "周末" : "延时加班" },
            { "work_type", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? "3" : "1" },
            { "work_type$$text", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? "产品开发/测试/设计" : "项目开发/测试/设计" }
        };

        var json = JsonConvert.SerializeObject(requestObject, Formatting.Indented);
        var postRespone = httpHelper.PostAsync(pmisInfo.Url + "/bpm/customize-api/jiaban_test/create-order2", requestObject,
                new Dictionary<string, string> { { "token", tokenService.GetTokenAsync() ?? string.Empty }, { "uniwaterutoken", tokenService.GetTokenAsync() ?? string.Empty } })
            .Result;
        var projectJson = JObject.Parse(postRespone.Content.ReadAsStringAsync().Result);
        if (projectJson["Response"] == null) return id;
        if (projectJson["Response"]!["id"] != null)
            ProcessId = projectJson["Response"]!["id"]!.ToString();

        return ProcessId;
    }

    /// <summary>
    /// 查询工单
    /// </summary>
    /// <param name="id"></param>
    /// <returns></returns>
    public JObject OvertimeWork_Query(string id)
    {
        //var id = string.Empty;
        var httpHelper = new HttpRequestHelper();
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var requestObject = new
        {
            conditions = new[]
            {
                new
                {
                    Field = "id",
                    Value = id,
                    Operate = "=",
                    Relation = "and"
                }
            },
            order = new object[] { },
            index = 1,
            size = 20000
        };

        var json = JsonConvert.SerializeObject(requestObject, Formatting.Indented);
        var postRespone = httpHelper.PostAsync(pmisInfo.Url + "/hddev/form/formobjectdata/oa_workovertime_plan_apply:22/query.json", requestObject,
                new Dictionary<string, string> { { "token", tokenService.GetTokenAsync() ?? string.Empty }, { "uniwaterutoken", tokenService.GetTokenAsync() ?? string.Empty } })
            .Result;
        var projectJson = JObject.Parse(postRespone.Content.ReadAsStringAsync().Result);
        return projectJson;
    }

    /// <summary>
    /// 创建加班第三步
    /// </summary>
    /// <param name="projectInfo"></param>
    /// <param name="id"></param>
    /// <param name="orderNo"></param>
    /// <param name="processId"></param>
    /// <returns></returns>
    public JObject OvertimeWork_Update(ProjectInfo projectInfo, string id, string orderNo, string processId, string Content, bool isDayRest, DateTime workDate)
    {
        //var id = string.Empty;
        var processInfo = OvertimeWork_Query(id);
        var httpHelper = new HttpRequestHelper();
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var PlanStartDate = isDayRest
            ? workDate.ToString("yyyy-MM-dd") + (string.IsNullOrEmpty(pmisInfo.WeekOverStartTime) ? " 07:00:00" : " " + pmisInfo.WeekOverStartTime)
            : workDate.ToString("yyyy-MM-dd") + " " + pmisInfo.OverStartTime;
        var PlanEndDate = isDayRest
            ? workDate.ToString("yyyy-MM-dd") + (string.IsNullOrEmpty(pmisInfo.WeekOverEndTime) ? " 19:30:00" : " " + pmisInfo.WeekOverEndTime)
            : workDate.ToString("yyyy-MM-dd") + " " + pmisInfo.OverEndTime;
        var requestObject = new Dictionary<string, object?>
        {
            { "", "" },
            { "$$createProcessFlag", 1 },
            { "$$createProcessId", processId },
            { "child_groups", new object[] { } },
            { "contract_id", projectInfo.contract_id },
            { "contract_unit", projectInfo.contract_unit },
            { "cus_id", projectInfo.cus_id },
            { "hddev_business_key", processInfo["Response"]?["rows"]?[0]?["hddev_business_key"]?.ToString() ?? "" },
            { "hddev_proc_status", processInfo["Response"]?["rows"]?[0]?["hddev_proc_status"]?.ToString() ?? "" },
            { "hddev_proc_task", processInfo["Response"]?["rows"]?[0]?["hddev_proc_task"]?.ToString() ?? "" },
            { "hddev_proc_task_code", processInfo["Response"]?["rows"]?[0]?["hddev_proc_task_code"]?.ToString() ?? "" },
            { "id", id },
            { "notice_id", null },
            { "order_no", orderNo },
            { "org_id", "67" },
            { "org_id$$text", "管网产品组" },
            { "plan_end_time", PlanEndDate },
            { "plan_start_time", PlanStartDate },
            {
                "plan_work_overtime_hour",
                (DateTime.Parse(PlanEndDate) - DateTime.Parse(PlanStartDate)).TotalHours
            },
            { "pms_pushed", "0" },
            { "position", "1" },
            { "position$$text", "公司" },
            { "product_name", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? "GIS管网地理系统" : "" },
            { "product_name$$text", "" },
            { "project_name", projectInfo.project_name },
            { "reason", "1" },
            { "reason$$text", "上线支撑" },
            { "remark", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? DateTime.Now.Year.ToString() + "年度计划" : "" },
            { "subject_matter", Content },
            { "user_id", pmisInfo.UserId },
            { "user_id$$text", pmisInfo.UserName },
            { "user_sn", pmisInfo.UserAccount },
            { "work_date", workDate.ToString("yyyy-MM-dd") },
            { "work_overtime_type", isDayRest ? "2" : "1" },
            { "work_overtime_type$$text", isDayRest ? "周末" : "延时加班" },
            { "work_type", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? "3" : "1" },
            { "work_type$$text", string.IsNullOrEmpty(projectInfo.contract_id) && string.IsNullOrEmpty(projectInfo.contract_unit) ? "产品开发/测试/设计" : "项目开发/测试/设计" }
        };
        var json = JsonConvert.SerializeObject(requestObject, Formatting.Indented);
        var postRespone = httpHelper.PostAsync(pmisInfo.Url + "/hddev/form/formobjectdata/oa_workovertime_plan_apply:22/update.json", requestObject,
                new Dictionary<string, string> { { "token", tokenService.GetTokenAsync() ?? string.Empty }, { "uniwaterutoken", tokenService.GetTokenAsync() ?? string.Empty } })
            .Result;
        var projectJson = JObject.Parse(postRespone.Content.ReadAsStringAsync().Result);
        return projectJson;
    }

    /// <summary>
    /// 查询周报列表
    /// </summary>
    /// <returns></returns>
    public JObject QueryMyByWeek()
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var httpHelper = new HttpRequestHelper();
        var postResponse = httpHelper.PostAsync(pmisInfo.Url + "/unioa/job/weekWork/queryMy", new
        {
            index = 1,
            size = 30,
            conditions = new object[] { },
            order = new object[] { },
            data = new
            {
                status = (string?)null,
                hasFile = (string?)null,
                timeList = new[]
                {
                    DateTime.Now.AddDays(-7).ToString("yyyy-MM-dd"),
                    DateTime.Now.AddDays(7).ToString("yyyy-MM-dd")
                },
                beginDate = DateTime.Now.AddDays(-7).ToString("yyyy-MM-dd"),
                endDate = DateTime.Now.AddDays(7).ToString("yyyy-MM-dd")
            }
        }, new Dictionary<string, string> { { "authorization", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
        var json = JObject.Parse(postResponse.Content.ReadAsStringAsync().Result);
        return json;
    }

    /// <summary>
    /// 根据日期及用户ID获取每周工作计划明细
    /// </summary>
    /// <param name="weekDayInfo"></param>
    /// <returns></returns>
    public JObject QueryWorkDetailByWeek(WeekDayInfo weekDayInfo, string? userId = null)
    {
        PMISInfo pmisInfo;
        pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var httpHelper = new HttpRequestHelper();
        var getResponse = httpHelper.PostAsync(pmisInfo.Url + $"/unioa/job/userWork/queryMyCommit", new
        {
            index = 1,
            size = 9999,
            conditions = new object[] { },
            order = new object[] { },
            data = new
            {
                beginDate = weekDayInfo.StartOfWeek,
                endDate = weekDayInfo.EndOfWeek,
                userId = userId ?? pmisInfo.UserId
            }
        },
            new Dictionary<string, string> { { "authorization", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
        var json = JObject.Parse(getResponse.Content.ReadAsStringAsync().Result);
        return json;
    }

    /// <summary>
    /// 根据日期及用户ID获取周报提交参数
    /// </summary>
    /// <param name="weekDayInfo"></param>
    /// <returns></returns>
    public JObject QueryWorkByWeek(WeekDayInfo weekDayInfo, string? userId = null)
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var httpHelper = new HttpRequestHelper();
        var getResponse = httpHelper.GetAsync(pmisInfo.Url + $"/unioa/job/weekWork/getByDateAndUserId?fillDate={weekDayInfo.StartOfWeek}&userId={userId ?? pmisInfo.UserId}",
            new Dictionary<string, string> { { "authorization", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
        var json = JObject.Parse(getResponse.Content.ReadAsStringAsync().Result);
        return json;
    }

    /// <summary>
    /// 提交工作周报
    /// </summary>
    /// <param name="weekDayInfo"></param>
    /// <returns></returns>
    public PMISInsertResponse CommitWorkLogByWeek(WeekDayInfo weekDayInfo)
    {
        var result = new PMISInsertResponse { Success = false };
        try
        {
            var finishCount = 0;
            var httpHelper = new HttpRequestHelper();
            var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
            using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
            var repeat = false;
            //判断是否已提交过周报
            var weekList = QueryMyByWeek();
            if (bool.Parse(weekList["Success"]?.ToString()!))
                if (weekList["Response"]!["rows"] is JArray dataArray)
                    foreach (var jToken in dataArray)
                    {
                        var item = (JObject)jToken;
                        if (item["fillWeek"]!.ToString() == DateTime.Now.Year + "-" + weekDayInfo.WeekNumber.ToString().PadLeft(2, '0'))
                        {
                            repeat = true;
                            break;
                        }
                    }

            if (!repeat)
            {
                //组装本周工作内容
                var workContent = string.Empty;
                var workDetail = QueryWorkDetailByWeek(weekDayInfo);
                if (bool.Parse(workDetail["Success"]?.ToString()!))
                    if (workDetail["Response"]!["rows"] is JArray dataArray)
                    {
                        finishCount = dataArray.Count;
                        var ztTaskIds = dataArray
                            .Select(item => item["ztTaskId"]?.ToString())
                            .Where(idStr => int.TryParse(idStr, out _)) // 过滤无效值
                            .Select(idStr => int.Parse(idStr!)) // 安全解析为 int
                            .Distinct()
                            .ToArray();
                        var zenTaoList = dbConnection.Query(@"select id,executionname from public.zentaotask WHERE ID = ANY(:id)", new { id = ztTaskIds })
                            .ToDictionary(row => (string)row.id.ToString(), row => (string?)row.executionname ?? "");
                        foreach (var workItem in dataArray)
                            if (zenTaoList.ContainsKey(workItem["ztTaskId"]?.ToString() ?? string.Empty))
                                workContent += zenTaoList[workItem["ztTaskId"]?.ToString() ?? string.Empty] + "工作内容：" + workItem["taskName"] + "," + workItem["description"] + ";";
                            else
                                workContent += workItem["taskName"] + "," + workItem["description"] + ";";
                    }

                if (!string.IsNullOrEmpty(workContent))
                {
                    //deepseek润色工作总结
                    var chatOptions = new ChatOptions { Tools = [] };
                    var chatHistory = new List<ChatMessage>
                    {
                        new(ChatRole.System, pmisInfo.WeekPrompt),
                        new(ChatRole.User, workContent)
                    };
                    var deepSeekRes = chatClient.GetResponseAsync(chatHistory, chatOptions).Result;
                    var deepSeekContent = deepSeekRes.Text;
                    if (!string.IsNullOrEmpty(deepSeekContent))
                    {
                        var workByWeek = QueryWorkByWeek(weekDayInfo);
                        if (bool.Parse(workByWeek["Success"]?.ToString()!))
                        {
                            var workWeekBody = workByWeek["Response"];
                            if (workWeekBody != null)
                            {
                                workWeekBody["status"] = 1;
                                workWeekBody["workSummary"] = deepSeekContent;
                                workWeekBody["recipientId"] = "6332da1056a7b316e0574816";
                                workWeekBody["recipientName"] = "陈云";
                                workWeekBody["details"] = new JArray(new object[] { });
                                var postRespone = httpHelper.PostAsyncStringBody(pmisInfo?.Url + "/unioa/job/weekWork/insertDailyCommunication", workWeekBody.ToString(Formatting.None),
                                        new Dictionary<string, string> { { "authorization", tokenService.GetTokenAsync() ?? string.Empty } })
                                    .Result;
                                result = JsonSerializer.Deserialize<PMISInsertResponse>(postRespone.Content.ReadAsStringAsync().Result);
                                if (result is { Success: true }) pushMessageService.Push("周报", $"第{weekDayInfo.WeekNumber}周周报已发送\n本周完成" + finishCount + " 条任务", PushMessageService.PushIcon.Note);
                                else pushMessageService.Push("周报错误:", postRespone.Content.ReadAsStringAsync().Result, PushMessageService.PushIcon.Alert);
                            }

                            return result ?? new PMISInsertResponse();
                        }
                    }
                }
            }

            return result;
        }
        catch (Exception e)
        {
            pushMessageService.Push("周报异常:", e.Message, PushMessageService.PushIcon.Alert);
            logger.LogError("周报异常:" + e.Message);
            return result ?? new PMISInsertResponse();
        }
    }

    /// <summary>
    /// 获取当前是第几周，以及周一和周日的日期
    /// 一周从周一开始到周日结束
    /// 使用ISO 8601标准：基于周四确定周所属年份，确保同一周内所有日期返回相同的周数
    /// </summary>
    /// <returns></returns>
    public WeekDayInfo GetWeekDayInfo()
    {
        var currentDate = DateTime.Now;
        var ci = new CultureInfo("zh-CN");

        // 计算本周的开始日期（周一）
        var dayOfWeek = (int)currentDate.DayOfWeek;
        // 处理周日的特殊情况：周日的DayOfWeek是0，需要退回到本周一
        var daysFromMonday = dayOfWeek == 0 ? -6 : -(dayOfWeek - 1);
        var startOfWeek = currentDate.AddDays(daysFromMonday); // 周一
        var endOfWeek = startOfWeek.AddDays(6); // 周日

        // 使用本周的周四来计算周数，确保整周使用统一的周数
        // 根据ISO 8601标准，周四所在的年份决定了这一周属于哪一年
        // 例如：2025-12-29至2026-01-04这一周，周四是2026-01-01，所以这周是2026年第1周
        var thursday = startOfWeek.AddDays(3); // 周四
        var weekNumber = ci.Calendar.GetWeekOfYear(thursday, CalendarWeekRule.FirstFourDayWeek, DayOfWeek.Monday);

        var info = new WeekDayInfo();
        info.WeekNumber = weekNumber;
        info.StartOfWeek = startOfWeek.ToString("yyyy-MM-dd");
        info.EndOfWeek = endOfWeek.ToString("yyyy-MM-dd");
        return info;
    }

    /// <summary>
    /// 提交实际加班申请，并返回获取实际待审核加班列表
    /// </summary>
    /// <returns></returns>
    public JArray RealOverTimeList()
    {
        using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
        var existautocheckin =
            dbConnection.Query<int>($"SELECT COUNT(0) FROM public.autocheckinrecord WHERE to_char(clockintime,'yyyy-MM-dd') = '{DateTime.Now:yyyy-MM-dd}' and clockinstate = 0 ").First();
        if (existautocheckin > 0) return new JArray();
        var projectCode = string.Empty;
        var fieldMap = new JObject
        {
            ["_next_assignee"] = "下一步处理人员",
            ["$$countersign"] = "会签人员",
            ["id"] = "主键id",
            ["user_sn"] = "申请人工号",
            ["pms_pushed"] = "pms推送状态 0 未推送 1 推送成功 -1 推送失败",
            ["work_date"] = "加班日期",
            ["plan_start_time"] = "计划加班开始时间",
            ["plan_end_time"] = "计划加班结束时间",
            ["start_time"] = "考勤加班开始时间",
            ["end_time"] = "考勤加班结束时间",
            ["work_overtime_hour"] = "加班时长（小时）",
            ["work_overtime_hour_sub"] = "减小时数（小时）",
            ["realtime"] = "最终时长（小时",
            ["real_subject_matter"] = "实际加班内容",
            ["plan_is_pass"] = "是否通过",
            ["plan_approval_opinion"] = "审批意见",
            ["approval_user_id"] = "审批人id",
            ["approval_user_sn"] = "审批人工号",
            ["user_id"] = "申请人",
            ["org_id"] = "所属部门",
            ["work_overtime_type"] = "加班类型",
            ["work_type"] = "工作类型",
            ["contract_id"] = "合同编号",
            ["contract_unit"] = "合同单位",
            ["project_name"] = "项目名称",
            ["product_name"] = "产品名称",
            ["position"] = "加班地点",
            ["plan_work_overtime_hour"] = "计划加班时长（小时）",
            ["subject_matter"] = "加班事由",
            ["reason"] = "加班原因",
            ["order_no"] = "任务单号",
            ["remark"] = "备注"
        };
        var chatOptions = new ChatOptions { Tools = [] };
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var httpHelper = new HttpRequestHelper();
        //获取所有待处理的实际加班列表
        var postResponse = httpHelper.PostAsync(
            pmisInfo.Url + $@"/bpm/customize-api/task/query?uniwater_utoken={tokenService.GetTokenAsync()}&HDSN={pmisInfo.UserAccount}&orderState=todo&user={pmisInfo.UserId}&index=1&size=30", new
            {
            }, new Dictionary<string, string> { { "authorization", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
        var jsonArr = JArray.Parse(postResponse.Content.ReadAsStringAsync().Result);
        var results = new JArray();
        foreach (var item in jsonArr)
        {
            var obj = item as JObject;
            if (obj == null) continue;
            if (string.IsNullOrEmpty(obj["instance"]?["id"]?.ToString()) || string.IsNullOrEmpty(obj["task"]?["id"]?.ToString())) continue;
            var result = new JObject
            {
                ["_instance"] = obj["instance"]
            };
            //将variables展开铺平
            var variables = obj["variables"] as JObject;
            if (variables != null)
                foreach (var prop in variables.Properties())
                    result[prop.Name] = prop.Value?["value"] ?? JValue.CreateNull();

            if (!string.IsNullOrEmpty(result["id"]?.ToString()))
                projectCode = dbConnection.Query<string>($@"select contract_id  from public.overtimerecord where orderid = '{result["id"]?.ToString()}';").FirstOrDefault();

            //获取当前加班申请的实际工时，如果实际加班时长不足1小时，则跳出处理
            var overTimeResponse = httpHelper.PostAsync(
                pmisInfo.Url + $@"/hd-oa/api/oaWorkOvertime/getWorkOvertimeData", new
                {
                    workDate = DateTime.Parse(result["plan_start_time"]?.ToString()!).ToString("yyyy-MM-dd"),
                    userId = pmisInfo.UserId
                }, new Dictionary<string, string> { { "uniwater_utoken", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
            var overTimeResult = JObject.Parse(overTimeResponse.Content.ReadAsStringAsync().Result);
            if (!bool.Parse(overTimeResult["success"]?.ToString() ?? string.Empty)) continue;
            if (string.IsNullOrEmpty(overTimeResult["data"]?["startTime"]?.ToString()) || string.IsNullOrEmpty(overTimeResult["data"]?["endTime"]?.ToString())) continue;
            //endTime不一定是最晚的下班时间，若allDayResult中有更晚的打卡记录，则取最晚的作为下班时间
            var overTimeData = overTimeResult["data"] as JObject;
            DateTime? latestClockOut = null;
            if (overTimeData?["allDayResult"] is JArray allDayResult)
                foreach (var clockItem in allDayResult)
                    if (DateTime.TryParse(clockItem?.ToString(), out var clockTime) && (latestClockOut == null || clockTime > latestClockOut))
                        latestClockOut = clockTime;
            if (latestClockOut != null && latestClockOut != DateTime.Parse(overTimeData?["endTime"]?.ToString() ?? string.Empty))
                if (latestClockOut.Value > DateTime.Parse(overTimeResult["data"]?["endTime"]?.ToString() ?? string.Empty))
                    overTimeData!["endTime"] = latestClockOut.Value.ToString("yyyy-MM-dd HH:mm:ss", CultureInfo.InvariantCulture);
            var overTimeHours = Math.Floor((DateTime.Parse(overTimeResult["data"]?["endTime"]?.ToString() ?? string.Empty) -
                                            DateTime.Parse(overTimeResult["data"]?["startTime"]?.ToString() ?? string.Empty)).TotalHours * 2) / 2;
            if (overTimeHours < 1)
            {
                //不是今天的单子，并且没有加班时长，则作废申请单
                if (DateTime.Parse(result["plan_start_time"]?.ToString()!).ToString("yyyy-MM-dd") != DateTime.Now.ToString("yyyy-MM-dd"))
                {
                    var intervalDays = (DateTime.Now - DateTime.Parse(result["plan_start_time"]?.ToString() ?? string.Empty)).Days;
                    if (intervalDays > 2)
                    {
                        var cancelResponse = httpHelper.PostAsync(
                            pmisInfo.Url + $@"/bpm/customize-api/{obj["task"]?["id"]?.ToString()}/cancel", new
                            {
                                complete_id = pmisInfo.UserId,
                                complete_nm = pmisInfo.UserName,
                                isRecover = 0,
                                message = "1",
                                type = "error"
                            }, new Dictionary<string, string> { { "uniwaterutoken", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
                        var cancelResult = JObject.Parse(cancelResponse.Content.ReadAsStringAsync().Result);
                        if (int.Parse(cancelResult["Code"]?.ToString() ?? string.Empty) != 0 || cancelResult["Message"]?.ToString().ToLower() != "ok") continue;
                        dbConnection.Execute($@"update
                                        	public.overtimerecord
                                        set
                                        	real_start_time = '{overTimeResult["data"]?["startTime"]?.ToString()}',
                                        	real_end_time = '{overTimeResult["data"]?["endTime"]?.ToString()}',
                                        	real_work_overtime_hour = {overTimeHours}
                                        where
                                        	work_date = '{DateTime.Parse(result["plan_start_time"]?.ToString()!):yyyy-MM-dd}';");
                        pushMessageService.Push("实际加班", DateTime.Parse(result["plan_start_time"]?.ToString()!).ToString("yyyy-MM-dd") + " 加班时长不足1小时已作废\n", PushMessageService.PushIcon.OverTime);
                    }
                }
            }
            else
            {
                if (DateTime.Parse(result["plan_start_time"]?.ToString()!).ToString("yyyy-MM-dd") == DateTime.Now.ToString("yyyy-MM-dd"))
                {
                    var HaveWorkHours = dbConnection
                        .Query<int>($"SELECT COUNT(0) FROM public.attendancerecordday WHERE to_char(attendancedate,'yyyy-MM-dd') = '{DateTime.Now:yyyy-MM-dd}' and workhours > 0 ").First();
                    if (HaveWorkHours <= 0)
                        continue;
                }

                //获取实际加班下一步处理人相关信息
                var realApplyResponse = httpHelper.PostAsync(
                    pmisInfo.Url + $@"/hddev/form/formobjectdata/oa_work_overtime_real_apply:13/detail.json", new
                    {
                        id = result["id"]?.ToString()
                    }, new Dictionary<string, string> { { "uniwater_utoken", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
                var realApplyResult = JObject.Parse(realApplyResponse.Content.ReadAsStringAsync().Result);
                if (int.Parse(realApplyResult["Code"]?.ToString() ?? string.Empty) != 0 || realApplyResult["Message"]?.ToString().ToLower() != "ok") continue;
                //获取$$formHtmlId参数信息
                var historyResponse = httpHelper.GetAsync(
                    pmisInfo.Url + $@"/bpm/customize-api/instance/{obj["instance"]?["id"]?.ToString()}/history?formHtmlId={result["$$formHtmlId"]?.ToString()}&noSubformField=1",
                    new Dictionary<string, string> { { "uniwater_utoken", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
                if (!historyResponse.IsSuccessStatusCode) continue;
                var historyjsonArray = JArray.Parse(historyResponse.Content.ReadAsStringAsync().Result);
                var targetTaskId = realApplyResult["Response"]?["hddev_proc_task_code"]?.ToString();
                string? outFormId = null;
                foreach (var historyitem in historyjsonArray)
                {
                    var taskId = historyitem["task"]?["id"]?.ToString();
                    if (!string.IsNullOrEmpty(taskId) && targetTaskId != null && taskId.Contains(targetTaskId))
                    {
                        var initFormPropertyStr = historyitem["extensionProperties"]?["initFormProperty"]?.ToString();
                        if (!string.IsNullOrEmpty(initFormPropertyStr))
                            try
                            {
                                var initFormJson = JObject.Parse(initFormPropertyStr);
                                outFormId = initFormJson["outFormId"]?.ToString();
                            }
                            catch (Exception)
                            {
                                continue;
                            }

                        break;
                    }
                }

                //提交实际加班参数补全
                result["$$formHtmlId"] = outFormId;
                result["$$assignee"] = realApplyResult["Response"]?["approval_user_id"]?.ToString();
                result["$$assignee_nm"] = realApplyResult["Response"]?["approval_user_id$$text"]?.ToString();
                result["hddev_proc_task"] = realApplyResult["Response"]?["hddev_proc_task"]?.ToString();
                result["hddev_proc_task_code"] = realApplyResult["Response"]?["hddev_proc_task_code"]?.ToString();
                result["complete_id"] = pmisInfo.UserId;
                result["complete_sn"] = pmisInfo.UserAccount;
                result["complete_mobile"] = pmisInfo.UserMobile;
                result["complete_nm"] = pmisInfo.UserName;
                result["_automatic"] = JValue.CreateNull();
                result["$$fieldMap"] = fieldMap;

                //deepseek润色工作总结
                var chatHistory = new List<ChatMessage>
                {
                    new(ChatRole.System, "帮我根据计划加班事由生成一个实际加班理由，尽量不脱离原有语义进行重写，不要出现任何表述(实际加班理由：)，直接输出结果，字数控制在100字以内"),
                    new(ChatRole.User, "计划加班事由:" + result["subject_matter"])
                };
                var deepSeekRes = chatClient.GetResponseAsync(chatHistory, chatOptions).Result;
                var deepSeekContent = deepSeekRes.Text;
                if (string.IsNullOrEmpty(deepSeekContent)) continue;

                result["_next_assignee"] = realApplyResult["Response"]?["approval_user_id"]?.ToString();
                result["$$countersign"] = JValue.CreateNull();
                result["approval_opinion"] = JValue.CreateNull();
                result["is_production"] = JValue.CreateNull();
                result["work_overtime_hour_sub"] = 0;
                result["real_subject_matter"] = deepSeekContent;
                result["is_pass"] = JValue.CreateNull();
                result["realtime"] = overTimeHours;
                result["child_groups_name"] = JValue.CreateNull();
                result["end_time"] = overTimeResult["data"]?["endTime"]?.ToString();
                result["pms_pushed_result"] = JValue.CreateNull();
                result["product_name"] = string.IsNullOrEmpty(projectCode) ? "GIS管网地理系统" : "";
                result["work_overtime_hour"] = overTimeHours;
                result["start_time"] = overTimeResult["data"]?["startTime"]?.ToString();
                result["hddev_business_key"] = result["business_key"];
                result["start_time$$text"] = overTimeResult["data"]?["startTime"]?.ToString();
                result["end_time$$text"] = overTimeResult["data"]?["endTime"]?.ToString();

                var nextDeptTaskLimitResponse = httpHelper.GetAsync(
                    pmisInfo.Url + $@"/bpm/customize-api/task/{obj["task"]?["id"]?.ToString()}/getNextDeptTaskLimit?deptId=67", null,
                    new Dictionary<string, string> { { "uniwaterutoken", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
                var nextDeptTaskLimitResult = JObject.Parse(nextDeptTaskLimitResponse.Content.ReadAsStringAsync().Result);
                if (int.Parse(nextDeptTaskLimitResult["Code"]?.ToString() ?? string.Empty) != 0 || nextDeptTaskLimitResult["Message"]?.ToString().ToLower() != "ok") continue;
                var suspendedResponse = httpHelper.PostAsync(
                    pmisInfo.Url + $@"/bpm/customize-api/{obj["instance"]?["id"]?.ToString()}/suspended?taskId=", new
                    {
                        suspended = false,
                        message = "",
                        filePath = "",
                        tagId = "",
                        comment = false,
                        type = "",
                        nextAssignee = "",
                        bpmSuspendedReminder = (object)null!
                    },
                    new Dictionary<string, string> { { "uniwaterutoken", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
                var suspendedResult = JObject.Parse(suspendedResponse.Content.ReadAsStringAsync().Result);
                if (int.Parse(suspendedResult["Code"]?.ToString() ?? string.Empty) != 0 || suspendedResult["Message"]?.ToString().ToLower() != "ok") continue;

                var completeResponse = httpHelper.PostAsyncStringBody(
                    pmisInfo.Url + $@"/bpm/customize-api/{obj["task"]?["id"]?.ToString()}/complete", result.ToString(Formatting.Indented),
                    new Dictionary<string, string> { { "uniwaterutoken", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
                var completeResult = JObject.Parse(completeResponse.Content.ReadAsStringAsync().Result);
                if (int.Parse(completeResult["Code"]?.ToString() ?? string.Empty) != 0 || completeResult["Message"]?.ToString().ToLower() != "ok") continue;
                dbConnection.Execute($@"update
                                        	public.overtimerecord
                                        set
                                        	real_start_time = '{overTimeResult["data"]?["startTime"]?.ToString()}',
                                        	real_end_time = '{overTimeResult["data"]?["endTime"]?.ToString()}',
                                        	real_work_overtime_hour = {overTimeHours}
                                        where
                                        	work_date = '{DateTime.Parse(result["plan_start_time"]?.ToString()!).ToString("yyyy-MM-dd")}';");
                pushMessageService.Push("实际加班", DateTime.Parse(result["plan_start_time"]?.ToString()!).ToString("yyyy-MM-dd") + " 实际加班申请已提交\n加班时长：" + overTimeHours + " 小时",
                    PushMessageService.PushIcon.OverTime);
                results.Add(result);
            }
        }

        return results;
    }

    /// <summary>
    /// 根据日期获取考勤数量
    /// </summary>
    /// <param name="clockInDate"></param>
    /// <returns></returns>
    public int GetTodayClockInDetail(string clockInDate)
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var httpHelper = new HttpRequestHelper();
        var getResponse = httpHelper.GetAsync(pmisInfo.Url + $"/app/hd-oa/api/oaUserClockInRecord/todayClockInDetail?clockInDate={clockInDate}&detailStatus=1",
                new Dictionary<string, string>
                    { { "authorization", tokenService.GetTokenAsync() ?? string.Empty }, { "appid", pmisInfo.AppId ?? string.Empty }, { "app", pmisInfo.App ?? string.Empty } })
            .Result;
        var json = JObject.Parse(getResponse.Content.ReadAsStringAsync().Result);
        // 安全地取出 detailList
        var detailList = json["data"]?["detailList"] as JArray;
        var count = 0;
        if (detailList == null) return count;
        foreach (var item in detailList) count = detailList.Count;

        return count;
    }


    public List<OaWorkoverTimeOutput> GetOaWorkoverTime(string startTime = "", string endTime = "")
    {
        if (string.IsNullOrEmpty(startTime))
            startTime = new DateTime(DateTime.Now.Year, DateTime.Now.Month, 26).AddMonths(-1).ToString("yyyy-MM-dd");

        if (string.IsNullOrEmpty(endTime))
            endTime = new DateTime(DateTime.Now.Year, DateTime.Now.Month, 25).ToString("yyyy-MM-dd");

        using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
        var result = dbConnection.Query<OaWorkoverTimeOutput>($@"
            WITH CalculatedOvertime AS (
                SELECT DISTINCT ON (a.attendancedate::date)
                    a.clockintime,
                    CASE
                        WHEN EXTRACT(EPOCH FROM (a.clockintime::time - '17:30:00'::time)) / 3600 < 1 THEN 0
                        ELSE FLOOR((EXTRACT(EPOCH FROM (a.clockintime::time - '17:30:00'::time)) / 3600) * 2) / 2
                    END AS overtime_hours
                FROM public.attendancerecorddaydetail a
                LEFT JOIN public.attendancerecordday b ON a.attendancedate = b.attendancedate
                WHERE a.clockintype = '1'
                    AND b.checkinrule <> '休息'
                    AND a.attendancedate >= '{startTime}'
                    AND a.attendancedate <= '{endTime}'
                ORDER BY a.attendancedate::date, a.clockintime DESC
            )
            SELECT
                to_char(clockintime, 'yyyy-MM-dd') AS attendancedate,
                overtime_hours AS realtime,
                CASE
                    WHEN clockintime::time > '19:30:00' THEN 15
                    ELSE 0
                END AS amount
            FROM CalculatedOvertime
            ORDER BY attendancedate ASC").ToList();

        return result;
    }

    public List<OaWorkoverTimeOutput> ExportOaWorkoverTime(string startTime = "", string endTime = "")
    {
        if (string.IsNullOrEmpty(startTime))
            startTime = new DateTime(DateTime.Now.Year, DateTime.Now.Month, 26).AddMonths(-1).ToString("yyyy-MM-dd");

        if (string.IsNullOrEmpty(endTime))
            endTime = new DateTime(DateTime.Now.Year, DateTime.Now.Month, 25).ToString("yyyy-MM-dd");

        var workovertimeresult = new Dictionary<string, double>();
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var httpHelper = new HttpRequestHelper();
        var postResponse = httpHelper.PostAsync(pmisInfo.Url + $"/hddev/form/formobjectdata/oa_workovertime_plan_apply:15/query.json", new
        {
            index = 1,
            size = 30,
            conditions = new object[]
                {
                    new
                    {
                        Field = "start_time",
                        Value = new[] { $"{startTime} 00:00:00", $"{endTime} 23:59:59" },
                        Operate = "between",
                        Relation = "and"
                    },
                    new
                    {
                        Field = "user_id",
                        Value = pmisInfo.UserId,
                        Operate = "=",
                        Relation = "and"
                    }
                },
            order = new object[]
                {
                    new
                    {
                        Field = "work_date",
                        Type = -1
                    },
                    new
                    {
                        Field = "start_time",
                        Type = -1
                    }
                },
            conditionsSql = new string[] { }
        },
            new Dictionary<string, string> { { "token", tokenService.GetTokenAsync() ?? string.Empty }, { "uniwaterUtoken", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
        var json = JObject.Parse(postResponse.Content.ReadAsStringAsync().Result);
        // 安全地取出 detailList
        var detailList = json["Response"]?["rows"] as JArray;
        if (detailList != null)
            foreach (var historyitem in detailList)
            {
                var workDate = historyitem["work_date"]?.ToString();
                var realtime = historyitem["realtime"]?.ToString();
                if (!string.IsNullOrEmpty(workDate) && !string.IsNullOrEmpty(realtime))
                    if (!workovertimeresult.ContainsKey(workDate))
                        workovertimeresult.Add(workDate, double.Parse(realtime));
            }

        using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
        var AttendancedateList = dbConnection.Query<OaWorkoverTimeOutput>($@"select
                                                                                	to_char(ar.attendancedate ,'yyyy-mm-dd') as attendancedate,
                                                                                	o.real_work_overtime_hour 
                                                                                from
                                                                                	public.attendancerecordday ar
                                                                                left join overtimerecord o on to_char(ar.attendancedate ,'yyyy-mm-dd') = o.work_date 
                                                                                where
                                                                                	ar.attendancedate >= '{startTime}'
                                                                                	and ar.attendancedate <= '{endTime}'
                                                                                	and ar.checkinrule <> '休息'
                                                                                order by
                                                                                	ar.attendancedate asc").ToList();
        var result = AttendancedateList.AsParallel().Select(item =>
        {
            if (item.Attendancedate != null && workovertimeresult.ContainsKey(item.Attendancedate))
            {
                item.Realtime = workovertimeresult[item.Attendancedate];
                item.Amount = workovertimeresult[item.Attendancedate] >= 2 ? 15 : 0;
            }

            return item;
        }).ToList();
        return result;
    }
    /// <summary>
    /// 自动提交加班申请
    /// 每30分钟一次，每日10：00至20：30内执行，如果当时不为休息日，且加班记录表内没有当时加班信息，则通过查询禅道任务表，并按照剩余工时倒序排列第一次条，按照该条任务内容，通过deepseek生成加班事由提交加班申请；申请成功后会进行推送通知
    /// </summary>
    public void CommitOvertimeWork()
    {
        try
        {
            //var projectInfo = new ProjectInfo();
            var workStart = new TimeSpan(10, 0, 0);
            var workEnd = new TimeSpan(20, 30, 0);
            if (DateTime.Now.TimeOfDay < workStart || DateTime.Now.TimeOfDay > workEnd) return;
            var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>();
            using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);

            var zentaoList = dbConnection.Query<CommitOvertimeWorkOutput>($@"SELECT DISTINCT ON (a.eststarted::date)
                                                                                    b.checkinrule,
                                                                                    b.attendancedate,
                                                                                    CASE
                                                                                        WHEN b.checkinrule = '休息' THEN 1
                                                                                        ELSE 0
                                                                                    END AS isnextdayrest,
                                                                                    a.id,
                                                                                    a.project,
                                                                                    a.taskname,
                                                                                    a.taskdesc,
                                                                                    a.projectcode,
                                                                                    a.eststarted,
                                                                                    a.ExecutionName,
                                                                                    a.projectname,
                                                                                    a.isPriority,
                                                                                    a.estimate
                                                                                FROM public.zentaotask a
                                                                                LEFT JOIN public.attendancerecordday b
                                                                                    ON a.eststarted::date = b.attendancedate::date
                                                                                WHERE a.eststarted >= '{DateTime.Now:yyyy-MM-dd} 00:00:00'
                                                                                  AND a.taskstatus = 'wait'
                                                                                ORDER BY
                                                                                    a.eststarted::date ASC,
                                                                                    CASE WHEN COALESCE(a.isPriority, 0) = 1 THEN 0 ELSE 1 END ASC,
                                                                                    a.estimate ASC NULLS LAST,
                                                                                    a.id ASC").ToList();
            var isDayRest = false;
            var ApplicationDate = DateTime.Now;
            foreach (var zentaoInfo in zentaoList)
            {
                isDayRest = zentaoInfo.CheckInRule == "休息";
                ApplicationDate = zentaoInfo.EstStarted;
                if (zentaoInfo.EstStarted.Date != DateTime.Now.Date)
                    if (zentaoInfo.IsNextDayRest != 1)
                        break;
                if (zentaoInfo.CheckInRule != "休息")
                {
                    //查询工作日是否打卡上班
                    var clockinCount = dbConnection
                        .Query<int>($@"SELECT COUNT(0) FROM public.attendancerecorddaydetail WHERE clockintype= '0' AND TO_CHAR(clockintime,'yyyy-MM-dd') = '{ApplicationDate:yyyy-MM-dd}'")
                        .FirstOrDefault();
                    if (clockinCount == 0) continue;
                }

                //查询是否已提交加班申请
                var hasOvertime = dbConnection.Query<int>($@"select count(0) from  public.overtimerecord where work_date = '{ApplicationDate:yyyy-MM-dd}'").FirstOrDefault();
                if (hasOvertime != 0) continue;
                #region 加班合同号，加班理由生成
                var projectInfo = dbConnection
                        .Query<ProjectInfo>($@"SELECT 
                                               contract_id,
                                               contract_unit,
                                               project_name,
                                               cus_id,
                                               order_no,
                                               pms_project_name as pmsprojectname,
                                               work_content as WorkContent
                                        FROM public.zentaotaskcontractinfo where zentao_task_id = {zentaoInfo.Id}")
                        .FirstOrDefault();
                if (projectInfo == null) continue;
                #endregion
                if (string.IsNullOrEmpty(projectInfo.WorkContent)) continue;
                var insertId = OvertimeWork_Insert(projectInfo, zentaoInfo.Id.ToString(), projectInfo.WorkContent, isDayRest, ApplicationDate);
                if (string.IsNullOrEmpty(insertId)) continue;
                var processId = OvertimeWork_CreateOrder(projectInfo, insertId, zentaoInfo.Id.ToString(), projectInfo.WorkContent, isDayRest, ApplicationDate);
                if (!string.IsNullOrEmpty(processId))
                {
                    var updateResult = OvertimeWork_Update(projectInfo, insertId, zentaoInfo.Id.ToString(), processId, projectInfo.WorkContent, isDayRest, ApplicationDate);
                    if (updateResult["Response"] != null)
                    {
                        pushMessageService.Push("加班申请", ApplicationDate.ToString("yyyy-MM-dd") + " 加班申请已提交\n加班事由：" + projectInfo.WorkContent, PushMessageService.PushIcon.OverTime);
                        dbConnection.Execute($@"
                                      insert
                                      	into
                                      	public.overtimerecord
                                      (id,
                                      	plan_start_time,
                                      	plan_end_time,
                                      	plan_work_overtime_hour,
                                      	contract_id,
                                      	contract_unit,
                                      	project_name,
                                      	work_date,
                                      	subject_matter,
                                      	orderid)
                                      values('{Guid.NewGuid().ToString()}',
                                      '{updateResult["Response"]?["plan_start_time"]}',
                                      '{updateResult["Response"]?["plan_end_time"]}',
                                      {updateResult["Response"]?["plan_work_overtime_hour"]},
                                      '{updateResult["Response"]?["contract_id"]}',
                                      '{updateResult["Response"]?["contract_unit"]}',
                                      '{updateResult["Response"]?["project_name"]}',
                                      '{ApplicationDate.ToString("yyyy-MM-dd")}',
                                      '{updateResult["Response"]?["subject_matter"]}',
                                      '{updateResult["Response"]?["id"]}');");
                        dbConnection.Execute($@"
                                      UPDATE public.zentaotask
                                                SET isPriority = 2
                                                WHERE id = {zentaoInfo.Id};");
                    }
                }
            }
        }
        catch (Exception e)
        {
            pushMessageService.Push("加班申请异常", e.Message, PushMessageService.PushIcon.Alert);
        }
    }

    /// <summary>
    /// 是否禁用真实的加班提交（开发/演练环境用）。
    /// DisableScheduledJobs 关闭定时任务，DisableOvertimeSubmit 关闭对 PMIS 的真实提交。
    /// </summary>
    public bool OvertimeSubmitDisabled => configuration.GetValue<bool>("DisableOvertimeSubmit", false);

    /// <summary>
    /// 手动提交指定日期的加班申请（页面「申请」按钮使用）
    /// 选任务规则：同一日期内 ispriority = 1 的优先，其次剩余工时(timeleft)最多的，最后预估工时最小的
    /// </summary>
    /// <param name="workDate">加班日期</param>
    /// <param name="taskId">指定禅道任务ID，为空时按规则自动挑选</param>
    /// <returns>提交结果</returns>
    public object ApplyOvertimeWork(DateTime workDate, int? taskId = null)
    {
        var date = workDate.Date;
        var dateStr = date.ToString("yyyy-MM-dd");
        try
        {
            var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
            using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);

            if (date < DateTime.Today) return new { success = false, message = "只能申请今天及之后的加班" };

            // 已提交过（计划开始时间非空）的日期不允许重复申请
            var applied = dbConnection
                .Query<int>($@"SELECT COUNT(0) FROM public.overtimerecord WHERE work_date = '{dateStr}' AND plan_start_time IS NOT NULL;")
                .FirstOrDefault();
            if (applied != 0) return new { success = false, message = $"{dateStr} 已提交过加班申请" };

            // 清掉历史的「已取消」标记行，避免状态判断与自动任务跳过逻辑冲突
            dbConnection.Execute($@"DELETE FROM public.overtimerecord WHERE work_date = '{dateStr}' AND plan_start_time IS NULL;");

            // 选任务：优先标记优先，其次剩余工时最多
            var task = dbConnection.Query<OvertimeApplyTaskOutput>($@"
                SELECT a.id AS ""Id"",
                       a.taskname AS ""TaskName"",
                       a.eststarted AS ""EstStarted"",
                       COALESCE(b.checkinrule, '') AS ""CheckInRule""
                FROM public.zentaotask a
                    LEFT JOIN public.attendancerecordday b ON a.eststarted::date = b.attendancedate::date
                WHERE a.eststarted::date = '{dateStr}'
                  AND a.taskstatus IN ('wait', 'doing')
                  {(taskId.HasValue ? $"AND a.id = {taskId.Value}" : "")}
                ORDER BY CASE WHEN COALESCE(a.ispriority, 0) = 1 THEN 0 ELSE 1 END ASC,
                         a.timeleft DESC NULLS LAST,
                         a.estimate ASC NULLS LAST,
                         a.id ASC
                LIMIT 1;").FirstOrDefault();
            if (task == null) return new { success = false, message = $"{dateStr} 没有可申请的任务（任务状态需为进行中）" };

            // 项目的合同信息
            var projectInfo = dbConnection
                .Query<ProjectInfo>($@"SELECT contract_id,
                                             contract_unit,
                                             project_name,
                                             cus_id,
                                             order_no,
                                             pms_project_name as pmsprojectname,
                                             work_content as WorkContent
                                      FROM public.zentaotaskcontractinfo
                                      WHERE zentao_task_id = {task.Id};")
                .FirstOrDefault();
            if (projectInfo == null) return new { success = false, message = $"任务 #{task.Id} 缺少项目信息，无法申请" };
            if (string.IsNullOrWhiteSpace(projectInfo.WorkContent))
                return new { success = false, message = $"任务 #{task.Id} 缺少工作内容，请先补充工作内容再申请" };

            var isDayRest = task.CheckInRule == "休息";

            // 演练模式：不调用 PMIS，只落本地记录，避免开发环境误往生产提单
            if (OvertimeSubmitDisabled)
            {
                var planStart = $"{dateStr} {pmisInfo.OverStartTime}";
                var planEnd = $"{dateStr} {pmisInfo.OverEndTime}";
                var planHours = 2;
                if (DateTime.TryParse(planStart, out var ps) && DateTime.TryParse(planEnd, out var pe))
                    planHours = (int)(pe - ps).TotalHours;
                dbConnection.Execute($@"
                    INSERT INTO public.overtimerecord
                        (id, plan_start_time, plan_end_time, plan_work_overtime_hour, contract_id, contract_unit,
                         project_name, work_date, subject_matter, orderid)
                    VALUES('{Guid.NewGuid()}',
                           '{planStart}',
                           '{planEnd}',
                           {planHours},
                           '{projectInfo.contract_id}',
                           '{projectInfo.contract_unit}',
                           '{projectInfo.project_name}',
                           '{dateStr}',
                           '{projectInfo.WorkContent}',
                           'DRYRUN-{Guid.NewGuid():N}');");
                dbConnection.Execute($@"UPDATE public.zentaotask SET isPriority = 2 WHERE id = {task.Id};");
                return new
                {
                    success = true,
                    dryRun = true,
                    message = $"{dateStr} 加班申请演练完成（演练模式：未提交 PMIS）",
                    taskId = task.Id,
                    taskName = task.TaskName,
                    orderId = "DRYRUN"
                };
            }

            var insertId = OvertimeWork_Insert(projectInfo, task.Id.ToString(), projectInfo.WorkContent!, isDayRest, date);
            if (string.IsNullOrEmpty(insertId)) return new { success = false, message = "PMIS 创建加班申请失败（第一步）" };
            var processId = OvertimeWork_CreateOrder(projectInfo, insertId, task.Id.ToString(), projectInfo.WorkContent!, isDayRest, date);
            if (string.IsNullOrEmpty(processId)) return new { success = false, message = "PMIS 创建加班流程失败（第二步）" };
            var updateResult = OvertimeWork_Update(projectInfo, insertId, task.Id.ToString(), processId, projectInfo.WorkContent!, isDayRest, date);
            if (updateResult["Response"] == null) return new { success = false, message = "PMIS 提交加班申请失败（第三步）" };

            var response = updateResult["Response"]!;
            dbConnection.Execute($@"
                INSERT INTO public.overtimerecord
                    (id,
                     plan_start_time,
                     plan_end_time,
                     plan_work_overtime_hour,
                     contract_id,
                     contract_unit,
                     project_name,
                     work_date,
                     subject_matter,
                     orderid)
                VALUES('{Guid.NewGuid()}',
                       '{response["plan_start_time"]}',
                       '{response["plan_end_time"]}',
                       {response["plan_work_overtime_hour"]},
                       '{response["contract_id"]}',
                       '{response["contract_unit"]}',
                       '{response["project_name"]}',
                       '{dateStr}',
                       '{response["subject_matter"]}',
                       '{response["id"]}');");
            dbConnection.Execute($@"UPDATE public.zentaotask SET isPriority = 2 WHERE id = {task.Id};");

            pushMessageService.Push("加班申请", dateStr + " 加班申请已提交\n加班事由：" + projectInfo.WorkContent, PushMessageService.PushIcon.OverTime);

            return new
            {
                success = true,
                message = $"{dateStr} 加班申请已提交",
                taskId = task.Id,
                taskName = task.TaskName,
                orderId = response["id"]?.ToString()
            };
        }
        catch (Exception e)
        {
            return new { success = false, message = "提交失败: " + e.Message };
        }
    }

    /// <summary>
    /// 撤销 PMIS 上已提交的加班申请单（作废流程待办任务）
    /// </summary>
    /// <param name="workDate">加班日期</param>
    /// <returns>撤销结果</returns>
    public object WithdrawOvertimeWork(DateTime workDate)
    {
        var date = workDate.Date;
        var dateStr = date.ToString("yyyy-MM-dd");
        try
        {
            var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
            using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
            var httpHelper = new HttpRequestHelper();

            // 本地已提交的加班申请记录
            var record = dbConnection.Query<OvertimeRecordOutput>($@"
                SELECT id AS ""Id"",
                       orderid AS ""OrderId""
                FROM public.overtimerecord
                WHERE work_date = '{dateStr}' AND plan_start_time IS NOT NULL
                ORDER BY plan_start_time DESC
                LIMIT 1;").FirstOrDefault();
            if (record == null || string.IsNullOrEmpty(record.OrderId))
                return new { success = false, message = $"{dateStr} 没有已提交的加班申请" };

            // 演练模式：没有真正的 PMIS 单子，只清本地记录
            if (OvertimeSubmitDisabled)
            {
                dbConnection.Execute($@"UPDATE public.overtimerecord
                                          SET plan_start_time = NULL,
                                              plan_end_time = NULL,
                                              plan_work_overtime_hour = NULL,
                                              subject_matter = NULL
                                          WHERE work_date = '{dateStr}' AND plan_start_time IS NOT NULL;");
                dbConnection.Execute($@"UPDATE public.zentaotask SET isPriority = 1 WHERE isPriority = 2 AND eststarted::date = '{dateStr}';");
                return new { success = true, dryRun = true, message = $"{dateStr} 加班申请已撤销（演练模式：未调用 PMIS）" };
            }

            // 从加班申请单里取业务键
            var formJson = OvertimeWork_Query(record.OrderId);
            var businessKey = formJson["Response"]?["rows"]?.FirstOrDefault()?["hddev_business_key"]?.ToString();
            if (string.IsNullOrEmpty(businessKey))
                return new { success = false, message = $"{dateStr} 的加班申请单在 PMIS 中未找到，可能已被删除，无法撤销" };

            // 按业务键查当前流程任务。待办在审批人名下，不能只查「我的待办」
            var instanceResponse = httpHelper.PostAsync(
                pmisInfo.Url + $@"/bpm/customize-api/instance/query2?businessKey={businessKey}&index=1&size=50&noSubformField=",
                new
                {
                },
                new Dictionary<string, string> { { "uniwaterutoken", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
            var instances = JArray.Parse(instanceResponse.Content.ReadAsStringAsync().Result);
            string? taskId = null;
            foreach (var item in instances)
            {
                var obj = item as JObject;
                if (obj == null) continue;
                if (!string.Equals(obj["state"]?.ToString(), "ACTIVE", StringComparison.OrdinalIgnoreCase)) continue;
                var taskPersons = obj["taskPersons"] as JArray;
                if (taskPersons == null) continue;
                var person = taskPersons.FirstOrDefault() as JObject;
                taskId = person?["taskId"]?.ToString();
                if (!string.IsNullOrEmpty(taskId)) break;
            }
            if (string.IsNullOrEmpty(taskId))
                return new { success = false, message = $"{dateStr} 的加班申请已审批完成或已结束，无法撤销" };

            // 撤销（作废）流程任务
            var cancelResponse = httpHelper.PostAsync(
                pmisInfo.Url + $@"/bpm/customize-api/{taskId}/cancel", new
                {
                    complete_id = pmisInfo.UserId,
                    complete_nm = pmisInfo.UserName,
                    isRecover = 0,
                    message = "1",
                    type = "error"
                }, new Dictionary<string, string> { { "uniwaterutoken", tokenService.GetTokenAsync() ?? string.Empty } }).Result;
            var cancelResult = JObject.Parse(cancelResponse.Content.ReadAsStringAsync().Result);
            if (!int.TryParse(cancelResult["Code"]?.ToString() ?? string.Empty, out var cancelCode) || cancelCode != 0
                || cancelResult["Message"]?.ToString().ToLower() != "ok")
                return new { success = false, message = "PMIS 撤销失败: " + (cancelResult["Message"]?.ToString() ?? cancelResult.ToString()) };

            // 本地记录置为「已取消」（计划时间置空即代表已取消），并把选用的任务恢复为可再次申请
            dbConnection.Execute($@"UPDATE public.overtimerecord
                                      SET plan_start_time = NULL,
                                          plan_end_time = NULL,
                                          plan_work_overtime_hour = NULL,
                                          subject_matter = NULL
                                      WHERE work_date = '{dateStr}' AND plan_start_time IS NOT NULL;");
            dbConnection.Execute($@"UPDATE public.zentaotask SET isPriority = 1 WHERE isPriority = 2 AND eststarted::date = '{dateStr}';");

            pushMessageService.Push("加班撤销", dateStr + " 加班申请已撤销", PushMessageService.PushIcon.OverTime);

            return new { success = true, message = $"{dateStr} 加班申请已撤销" };
        }
        catch (Exception e)
        {
            return new { success = false, message = "撤销失败: " + e.Message };
        }
    }

    /// <summary>
    /// 餐补提醒
    /// 每月24，25，26号14点执行
    /// </summary>
    public void MealAllowanceReminder()
    {
        var startTime = new DateTime(DateTime.Now.Year, DateTime.Now.Month, 26).AddMonths(-1).ToString("yyyy-MM-dd");
        var endTime = new DateTime(DateTime.Now.Year, DateTime.Now.Month, 25).ToString("yyyy-MM-dd");
        var result = GetOaWorkoverTime(startTime, endTime);
        if (result.Any(e => e.Realtime >= 2))
            pushMessageService.Push("餐补提醒",
                DateTime.Parse(endTime).ToString("yyyy年MM月") + ",你居然有" + result.Count(e => e.Realtime >= 2) + "天加班超过2小时,最后只换来" + result.Where(e => e.Realtime >= 2).Sum(e => e.Amount) +
                "元餐补。请尽快填写餐补,不然这点钱也没了。",
                PushMessageService.PushIcon.Amount);
    }

    /// <summary>
    /// 查询调休申请
    /// </summary>
    /// <param name="query"></param>
    /// <returns></returns>
    public async Task<JObject> QueryLeaveApply(LeaveQueryRequest query)
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var token = tokenService.GetTokenAsync();

        var conditions = new List<object>
        {
            new
            {
                Field = "leave_start_time",
                Value = new[]
                {
                    query.StartDate?.ToString("yyyy-MM-dd 00:00:00") ?? "2020-01-01 00:00:00",
                    query.EndDate?.ToString("yyyy-MM-dd 23:59:59") ?? "2099-12-31 23:59:59"
                },
                Operate = "between",
                Relation = "and"
            }
        };

        if (!string.IsNullOrEmpty(query.DepartmentName))
        {
            conditions.Add(new
            {
                Field = "org_name",
                Value = query.DepartmentName,
                Operate = "like",
                Relation = "and"
            });
        }

        if (!string.IsNullOrEmpty(query.ApplicantName))
        {
            conditions.Add(new
            {
                Field = "user_name",
                Value = query.ApplicantName,
                Operate = "like",
                Relation = "and"
            });
        }

        if (!string.IsNullOrEmpty(query.Status))
        {
            conditions.Add(new
            {
                Field = "hddev_proc_status",
                Value = query.Status,
                Operate = "=",
                Relation = "and"
            });
        }

        var payload = new
        {
            index = query.Index,
            size = query.Size,
            conditions,
            order = new[]
            {
                new { Field = "leave_start_time", Type = -1 },new { Field = "start_time", Type = -1 }
            }
        };

        var httpHelper = new HttpRequestHelper();
        var response = await httpHelper.PostAsync(
            $"{pmisInfo.Url}/hddev/form/formobjectdata/oa_leave:47/query.json",
            payload,
            new Dictionary<string, string>
            {
                { "token", token ?? string.Empty },
                { "uniwaterUtoken", token ?? string.Empty }
            }
        );

        var content = await response.Content.ReadAsStringAsync();
        return JObject.Parse(content);
    }

    /// <summary>
    /// 查询BPM流程实例详情
    /// </summary>
    public async Task<JsonElement> GetBpmInstanceDetailAsync(string businessKey)
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var token = tokenService.GetTokenAsync();

        var httpHelper = new HttpRequestHelper();
        var response = await httpHelper.PostAsync(
            $"{pmisInfo.Url}/bpm/customize-api/instance/query2?businessKey={businessKey}&index=1&size=50&noSubformField=",
            new { },
            new Dictionary<string, string>
            {
                { "uniwaterUtoken", token ?? string.Empty }
            }
        );

        var content = await response.Content.ReadAsStringAsync();
        //JsonDocument.Parse(content).RootElement.Clone()
        return JsonDocument.Parse(content).RootElement.Clone();
    }

    /// <summary>
    /// 查询BPM流程审批历史
    /// </summary>
    public async Task<JsonElement> GetBpmInstanceHistoryAsync(string id, string formHtmlId)
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
        var token = tokenService.GetTokenAsync();

        var httpHelper = new HttpRequestHelper();
        var response = await httpHelper.GetAsync(
            $"{pmisInfo.Url}/bpm/customize-api/instance/{id}/history?formHtmlId={formHtmlId}&noSubformField=",
            new Dictionary<string, string>
            {
                { "uniwaterUtoken", token ?? string.Empty }
            }
        );

        var content = await response.Content.ReadAsStringAsync();
        return JsonDocument.Parse(content).RootElement.Clone();
    }
}
