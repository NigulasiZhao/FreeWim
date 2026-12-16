using System.Data;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Unicode;
using Dapper;
using FreeWim.Models.PmisAndZentao;
using FreeWim.Models.PmisAndZentao.Dto;
using FreeWim.Utils;
using Microsoft.Extensions.AI;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Npgsql;
using JsonSerializer = System.Text.Json.JsonSerializer;

namespace FreeWim.Services;

public class ZentaoService(IConfiguration configuration, ILogger<ZentaoService> logger, PushMessageService pushMessageService, IChatClient chatClient, PmisService pmisService)
{
    /// <summary>
    /// 获取禅道token
    /// C:\Windows\System32\Microsoft\Microsoft Storage Spaces TMP\MicrosoftSoftwareShadowCopy
    /// </summary>
    /// <returns></returns>
    public string GetZentaoToken()
    {
        var zentaoInfo = configuration.GetSection("ZentaoInfo").Get<ZentaoInfo>()!;
        var httpHelper = new HttpRequestHelper();
        var postResponse = httpHelper.PostAsync(zentaoInfo.Url + "/api.php/v1/tokens", new
        {
            account = zentaoInfo.Account,
            password = zentaoInfo.Password
        }).Result;
        var json = postResponse.Content.ReadAsStringAsync().Result;
        var doc = JsonDocument.Parse(json);
        var token = doc.RootElement.GetProperty("token").GetString();
        return token ?? string.Empty;
    }

    /// <summary>
    /// 获取禅道任务
    /// </summary>
    /// <returns></returns>
    public JObject GetZentaoTask()
    {
        var zentaoInfo = configuration.GetSection("ZentaoInfo").Get<ZentaoInfo>()!;
        var zentaoToken = GetZentaoToken();
        var httpHelper = new HttpRequestHelper();
        var getTaskResponse = httpHelper.GetAsync(zentaoInfo.Url + "/my-work-task.json", new Dictionary<string, string> { { "Token", zentaoToken } }).Result;
        var outer = JsonSerializer.Deserialize<ZentaoResponse>(getTaskResponse.Content.ReadAsStringAsync().Result);
        var options = new JsonSerializerOptions
        {
            Encoder = JavaScriptEncoder.Create(UnicodeRanges.All), // 确保不重新编码
            WriteIndented = true
        };
        if (outer == null) return new JObject();
        var jsonDoc = JsonDocument.Parse(outer.data ?? string.Empty); // 内层是个 JSON 字符串
        var prettyJson = JsonSerializer.Serialize(jsonDoc.RootElement, options);
        var json = JObject.Parse(prettyJson);
        return json;

        //var zentaoTaskResult = JsonSerializer.Deserialize<ZentaoTaskResponse>(prettyJson);
        //return zentaoTaskResult.tasks;
    }

    /// <summary>
    /// 同步禅道任务
    /// </summary>
    /// <returns></returns>
    public bool SynchronizationZentaoTask()
    {
        try
        {
            var taskObject = GetZentaoTask();
            using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
            dbConnection.Open();

            using var transaction = dbConnection.BeginTransaction();
            var updateRows = 0;

            if (!taskObject.TryGetValue("tasks", out var tasksToken) || tasksToken?.Type != JTokenType.Array)
            {
                logger.LogWarning("Invalid or missing 'tasks' field");
                return false;
            }

            var dataArray = tasksToken as JArray;
            if (dataArray == null || !dataArray.Any())
            {
                logger.LogWarning("'tasks' array is empty or invalid");
                return false;
            }

            foreach (var zentaoTaskItem in dataArray)
            {
                var projectCode = GetProjectCodeForProjectId(zentaoTaskItem["project"]?.ToString() ?? string.Empty);
                var sql = @"
                    INSERT INTO public.zentaotask (
                        id, project, execution, taskname, estimate, timeleft, consumed, registerhours,
                        taskstatus, eststarted, deadline, taskdesc, openedby, openeddate, qiwangriqi,
                        executionname, projectname, projectcode
                    ) VALUES (
                        @id, @project, @execution, @taskname, @estimate, @timeleft, @consumed, @registerhours,
                        @taskstatus, @eststarted, @deadline, @taskdesc, @openedby, @openeddate, @qiwangriqi,
                        @executionname, @projectname, @projectcode
                    ) ON CONFLICT (id) DO NOTHING;";

                var parameters = new
                {
                    id = zentaoTaskItem["id"]?.ToObject<int>() ?? 0,
                    project = zentaoTaskItem["project"]?.ToObject<int?>(),
                    execution = zentaoTaskItem["execution"]?.ToObject<int?>(),
                    taskname = zentaoTaskItem["name"]?.ToString(),
                    // float8字段空值转0
                    estimate = zentaoTaskItem["estimate"]?.ToObject<double?>() ?? 0,
                    timeleft = zentaoTaskItem["left"]?.ToObject<double?>() ?? 0,
                    consumed = zentaoTaskItem["consumed"]?.ToObject<double?>() ?? 0,
                    registerhours = 0.0, // 固定值
                    taskstatus = zentaoTaskItem["status"]?.ToString(),
                    eststarted = ParseDateTimeSafe(zentaoTaskItem["estStarted"]),
                    deadline = ParseDateTimeSafe(zentaoTaskItem["deadline"]),
                    taskdesc = zentaoTaskItem["desc"]?.ToString()?.Length > 1000 ? zentaoTaskItem["desc"]!.ToString()![..1000] : zentaoTaskItem["desc"]?.ToString(),
                    openedby = zentaoTaskItem["openedBy"]?.ToString(),
                    openeddate = ParseDateTimeSafe(zentaoTaskItem["openedDate"]),
                    qiwangriqi = ParseDateTimeSafe(zentaoTaskItem["qiwangriqi"]),
                    executionname = zentaoTaskItem["executionName"]?.ToString(),
                    projectname = zentaoTaskItem["projectName"]?.ToString(),
                    projectcode = projectCode
                };

                updateRows += dbConnection.Execute(sql, parameters, transaction);
            }

            transaction.Commit();
            if (updateRows > 0)
            {
                pushMessageService.Push("禅道", $"任务数据同步成功\n本次同步 {updateRows} 条任务", PushMessageService.PushIcon.Zentao);
                TaskDescriptionComplete();
            }

            return true;
        }
        catch (Exception e)
        {
            logger.LogError("同步禅道任务异常:" + e.Message);
            return false;
        }
    }

    /// <summary>
    /// 完成禅道任务
    /// </summary>
    public void FinishZentaoTask(DateTime finishedDate, double totalHours)
    {
        var pushMessage = string.Empty;
        try
        {
            using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
            var zentaoInfo = configuration.GetSection("ZentaoInfo").Get<ZentaoInfo>()!;
            var httpHelper = new HttpRequestHelper();
            var tasklist = AllocateWork(finishedDate, totalHours);
            if (tasklist.Count > 0)
            {
                var zentaoToken = GetZentaoToken();
                foreach (var task in tasklist)
                {
                    var getResponse = httpHelper.PostAsync(zentaoInfo.Url + $"/api.php/v1/tasks/{task.Id}/finish", new
                    {
                        currentConsumed = task.TimeConsuming,
                        assignedTo = task.OpenedBy,
                        realStarted = task.StartTime.ToString("yyyy-MM-dd HH:mm:ss"),
                        finishedDate = task.EndTime.ToString("yyyy-MM-dd HH:mm:ss"),
                        comment = "任务完成"
                    }, new Dictionary<string, string> { { "Token", zentaoToken } }).Result;
                    var outer = JsonSerializer.Deserialize<FinishZentaoTaskResponse>(getResponse.Content.ReadAsStringAsync().Result);
                    if (outer != null)
                        dbConnection.Execute(
                            $@"UPDATE public.zentaotask SET consumed =consumed+ {outer.consumed},timeleft = {outer.left},registerhours = registerhours + {task.TimeConsuming},taskstatus = '{outer.status}' WHERE ID = {outer.id}");
                }

                pushMessage = "已处理 " + tasklist.Count + " 条任务\n共登记 " + tasklist.Sum(e => e.TimeConsuming) + " 工时";
                pushMessageService.Push("禅道", pushMessage, PushMessageService.PushIcon.Zentao);
            }
        }
        catch (Exception e)
        {
            pushMessage = "禅道完成任务异常:" + e.Message;
            pushMessageService.Push("禅道", pushMessage, PushMessageService.PushIcon.Alert);
            logger.LogError("禅道完成任务异常:" + e.Message);
        }
    }

    /// <summary>
    /// 获取项目编码
    /// </summary>
    /// <param name="projectId"></param>
    /// <returns></returns>
    public string GetProjectCodeForProjectId(string projectId)
    {
        try
        {
            var zentaoInfo = configuration.GetSection("ZentaoInfo").Get<ZentaoInfo>()!;
            var zentaoToken = GetZentaoToken();
            var httpHelper = new HttpRequestHelper();
            var getResponse = httpHelper.GetAsync(zentaoInfo.Url + "/api.php/v1/projects/" + projectId, new Dictionary<string, string> { { "Token", zentaoToken } }).Result;
            var json = JObject.Parse(getResponse.Content.ReadAsStringAsync().Result);
            return json["code"]?.ToString() ?? string.Empty;
        }
        catch (Exception e)
        {
            logger.LogError("获取项目编码异常:" + e.Message);
            return "";
        }
    }

    /// <summary>
    /// 计算任务耗时
    /// </summary>
    /// <param name="startDate">任务日期</param>
    /// <param name="totalHours">当日工时</param>
    /// <returns></returns>
    public List<TaskItem> AllocateWork(DateTime startDate, double totalHours)
    {
        var result = new List<TaskItem>();
        using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
        var registerhours = dbConnection.Query<float?>($@"select sum(registerhours) from public.zentaotask where to_char(eststarted,'yyyy-MM-dd') = '{startDate:yyyy-MM-dd}'").FirstOrDefault();
        if (registerhours == null) return result;
        totalHours -= registerhours.Value;
        var tasks = dbConnection
            .Query<TaskItem>($@"select id,timeleft,openedby from public.zentaotask where (taskstatus ='wait' or taskstatus = 'doing') and to_char(eststarted,'yyyy-MM-dd') = '{startDate:yyyy-MM-dd}'").ToList();
        var current = new DateTime(startDate.Year, startDate.Month, startDate.Day, 8, 30, 0);

        foreach (var task in tasks)
        {
            var taskCopy = new TaskItem
            {
                Id = task.Id,
                Timeleft = task.Timeleft,
                StartTime = current,
                OpenedBy = task.OpenedBy
            };

            double timeAllocated = 0;

            while (timeAllocated < task.Timeleft && totalHours >= 0.5)
            {
                // 跳过中午12:00~13:00
                if (current.Hour == 12 && current.Minute == 0)
                {
                    current = current.AddHours(1);
                    continue;
                }

                timeAllocated += 0.5;
                totalHours -= 0.5;
                current = current.AddMinutes(30);

                if (totalHours < 0.01) break;
            }

            taskCopy.TimeConsuming = timeAllocated;
            taskCopy.EndTime = current;
            result.Add(taskCopy);

            if (totalHours < 0.01) break;
        }

        return result;
    }

    /// <summary>
    /// 禅道衡量目标、计划完成成果、实际从事工作与成果信息补全
    /// </summary>
    public void TaskDescriptionComplete()
    {
        try
        {
            var workStart = new TimeSpan(9, 0, 0);
            if (DateTime.Now.TimeOfDay < workStart) return;
            var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>()!;
            using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
            var taskList = dbConnection
                .Query<CommitOvertimeWorkOutput>(
                    $@"SELECT a.id,
                              a.project,
                              a.taskname,
                              a.taskdesc,
                              a.projectcode,
                              a.eststarted,
                              a.ExecutionName,
                              a.projectname,
                              a.target,
                              a.planfinishact,
                              a.realjob,
                              zn.zentao_task_id
                       FROM public.zentaotask a
                           LEFT JOIN public.zentaotaskcontractinfo zn ON a.id = zn.zentao_task_id
                       WHERE a.eststarted >= '{DateTime.Now:yyyy-MM-dd} 00:00:00'
                             AND (target IS NULL OR planfinishact IS NULL OR realjob IS NULL OR zn.zentao_task_id IS NULL)
                       ORDER BY a.eststarted ASC, a.estimate ASC")
                .ToList();
            var chatOptions = new ChatOptions { Tools = [] };
            foreach (var task in taskList)
            {
                var chatHistory = new List<ChatMessage>
                {
                    new(ChatRole.System, pmisInfo.DailyWorkPrompt),
                    new(ChatRole.User, "任务内容：" + task.TaskName + ":" + task.TaskDesc)
                };
                var res = chatClient.GetResponseAsync(chatHistory, chatOptions).Result;
                if (string.IsNullOrWhiteSpace(res?.Text)) return;
                var taskContent = JsonConvert.DeserializeObject<dynamic>(res.Text.Replace("```json", "").Replace("```", "").Trim());
                var parameters = new
                {
                    target = taskContent?.target.ToString(),
                    planfinishact = taskContent?.planFinishAct.ToString(),
                    realjob = taskContent?.realJob.ToString(),
                    id = Convert.ToInt32(task.Id)
                };
                dbConnection.Execute(
                    $@"UPDATE public.zentaotask SET target= @target,
                                                        planfinishact= @planfinishact,
                                                        realjob= @realJob where id = @id", parameters);
                ProjectInfo projectInfo = GetProjectContractInfo(task);
                if (string.IsNullOrEmpty(projectInfo.project_name) || string.IsNullOrEmpty(projectInfo.WorkContent)) continue;
                dbConnection.Execute(
                    $@"INSERT INTO public.zentaotaskcontractinfo (id,
                                      zentao_task_id,
                                      contract_id,
                                      contract_unit,
                                      project_name,
                                      cus_id,
                                      order_no,
                                      pms_project_name,
                                      work_content)
                                    VALUES (@id,
                                            @zentao_task_id,
                                            @contract_id,
                                            @contract_unit,
                                            @project_name,
                                            @cus_id,
                                            @order_no,
                                            @pms_project_name,
                                            @work_content)", new
                    {
                        id = Guid.NewGuid().ToString(),
                        zentao_task_id = Convert.ToInt32(task.Id),
                        contract_id = projectInfo.contract_id,
                        contract_unit = projectInfo.contract_unit,
                        project_name = projectInfo.project_name,
                        cus_id = projectInfo.cus_id,
                        order_no = projectInfo.order_no,
                        pms_project_name = projectInfo.pmsprojectname,
                        work_content = projectInfo.WorkContent
                    });
                string target = taskContent?.target.ToString() ?? "";
                string planFinishAct = taskContent?.planFinishAct.ToString() ?? "";
                string realJob = taskContent?.realJob.ToString() ?? "";
                var shortTarget = target.Length > 10 ? target.Substring(0, 10) + "..." : target;
                var shortPlan = planFinishAct.Length > 10 ? planFinishAct.Substring(0, 10) + "..." : planFinishAct;
                var shortReal = realJob.Length > 10 ? realJob.Substring(0, 10) + "..." : realJob;
                pushMessageService.Push("禅道", $"任务信息已完善\n衡量目标:{shortTarget}\n计划完成成果:{shortPlan}\n实际从事工作与成果:{shortReal}", PushMessageService.PushIcon.Zentao);
            }
        }
        catch (Exception e)
        {
            pushMessageService.Push("禅道任务异常", e.Message, PushMessageService.PushIcon.Alert);
        }
    }

    public ProjectInfo GetProjectContractInfo(CommitOvertimeWorkOutput input)
    {
        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>();
        var projectInfo = new ProjectInfo();
        if (input.Project == null || input.Id == null || string.IsNullOrEmpty(input.ProjectCode)) return projectInfo;
        //if (string.IsNullOrEmpty(zentaoInfo.ProjectCode)) continue;
        if (input.ProjectCode == "GIS-Product")
            projectInfo = new ProjectInfo
            {
                contract_id = "",
                contract_unit = "",
                project_name = "GIS外业管理系统"
            };
        else
            projectInfo = pmisService.GetProjectInfo(input.ProjectCode);

        if (string.IsNullOrEmpty(projectInfo.project_name))
        {
            pushMessageService.Push("加班内容完善失败", "未在PMIS系统中查询到项目信息", PushMessageService.PushIcon.Alert);
            return projectInfo;
        }

        var chatOptions = new ChatOptions { Tools = [] };
        var chatHistory = new List<ChatMessage>
                {
                    new(ChatRole.System, pmisInfo!.DailyPrompt.Replace("AAA", input.TaskDesc)),
                };
        var res = chatClient.GetResponseAsync(chatHistory, chatOptions).Result;
        if (string.IsNullOrWhiteSpace(res?.Text)) return projectInfo;
        if (projectInfo.project_name == "GIS外业管理系统")
        {
            projectInfo.WorkContent = DateTime.Now.Year.ToString() + "年度计划-" + res.Text;
        }
        else
        {
            var ProjectNamechatHistory = new List<ChatMessage>
                    {
                        new(ChatRole.System, "根据以下几个字段：executionname、projectname、contract_unit、pmsprojectname提取出来真正的简短项目名称，格式为“地域名称+项目”，例如：池州项目、怀化项目，平顶山项目，直接输出结果，不要要任何其他表述。"),
                        new(ChatRole.User, "executionname：" + input.ExecutionName + "，projectname：" + input.ProjectName+ "，contract_unit：" + projectInfo.contract_unit + "，pmsprojectname：" + projectInfo.pmsprojectname)
                    };
            var ProjectNameRes = chatClient.GetResponseAsync(ProjectNamechatHistory, chatOptions).Result;
            if (!string.IsNullOrWhiteSpace(ProjectNameRes?.Text))
            {
                projectInfo.WorkContent = ProjectNameRes.Text + "-" + res.Text;
            }
            else
            {
                pushMessageService.Push("加班内容完善失败", "项目名称获取失败", PushMessageService.PushIcon.Alert);
                return projectInfo;
            }
        }
        return projectInfo;
    }
    /// <summary>
    /// 安全解析日期，空字符串/null返回null
    /// </summary>
    private static DateTime? ParseDateTimeSafe(JToken? token)
    {
        if (token == null || token.Type == JTokenType.Null || string.IsNullOrWhiteSpace(token.ToString()))
            return DateTime.Now;
        return token.ToObject<DateTime?>();
    }
}