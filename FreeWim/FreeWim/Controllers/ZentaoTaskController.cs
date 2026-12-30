using System.Data;
using System.Text.Json;
using Dapper;
using FreeWim.Models.PmisAndZentao;
using FreeWim.Models.PmisAndZentao.Dto;
using FreeWim.Services;
using FreeWim.Utils;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.AI;
using Npgsql;

namespace FreeWim.Controllers;

[ApiController]
[Route("api/[controller]/[action]")]
public class ZentaoTaskController(IConfiguration configuration, IChatClient chatClient, PmisService pmisService) : Controller
{
    /// <summary>
    /// 查询禅道任务列表
    /// </summary>
    /// <param name="startDate">开始日期</param>
    /// <param name="endDate">截止日期</param>
    /// <returns>任务列表</returns>
    [Tags("禅道任务")]
    [EndpointSummary("根据日期范围查询禅道任务")]
    [HttpGet]
    public async Task<List<ZentaoTaskDto>> QueryZentaoTasksByDateRange(DateTime startDate, DateTime endDate)
    {
        using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
        const string sql = """
            SELECT
                id,
                project,
                execution,
                taskname,
                estimate,
                timeleft,
                consumed,
                registerhours,
                taskstatus,
                eststarted,
                deadline,
                taskdesc,
                openedby,
                openeddate,
                qiwangriqi,
                executionname,
                projectname,
                projectcode,
                target,
                planfinishact,
                realjob
            FROM public.zentaotask
            WHERE eststarted >= @StartDate AND eststarted < @EndDate
            ORDER BY eststarted DESC
            """;

        var result = await dbConnection.QueryAsync<ZentaoTaskDto>(sql, new
        {
            StartDate = startDate.Date,
            EndDate = endDate.Date.AddDays(1)
        });

        return result.ToList();
    }

    /// <summary>
    /// 查询禅道任务并用AI分析生成结构化数据
    /// </summary>
    /// <param name="startDate">开始日期</param>
    /// <param name="endDate">截止日期</param>
    /// <returns>AI分析后的结构化数据</returns>
    [Tags("禅道任务")]
    [EndpointSummary("查询禅道任务并用AI分析")]
    [HttpGet]
    public async Task<object> QueryZentaoTasksWithAiAnalysis(DateTime startDate, DateTime endDate)
    {
        // 1. 查询数据库获取任务列表
        using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);
        const string sql = """
            SELECT
                id,
                project,
                execution,
                taskname,
                estimate,
                timeleft,
                consumed,
                registerhours,
                taskstatus,
                eststarted,
                deadline,
                taskdesc,
                openedby,
                openeddate,
                qiwangriqi,
                executionname,
                projectname,
                projectcode,
                target,
                planfinishact,
                realjob
            FROM public.zentaotask
            WHERE eststarted >= @StartDate AND eststarted < @EndDate
            ORDER BY eststarted DESC
            """;

        var tasks = (await dbConnection.QueryAsync<ZentaoTaskDto>(sql, new
        {
            StartDate = startDate.Date,
            EndDate = endDate.Date.AddDays(1)
        })).ToList();

        if (tasks.Count == 0)
        {
            return new { success = true, data = new List<object>(), message = "未查询到任务数据" };
        }

        // 2. 准备AI提示词
        var taskDataJson = JsonSerializer.Serialize(tasks, new JsonSerializerOptions
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            WriteIndented = true
        });

        // ============================================
        // 提示词配置 - 可根据需要修改
        // ============================================
        var systemPrompt = """
            你是一个数据分析助手，负责分析禅道任务数据并生成结构化报告。

            ## 任务要求
            根据提供的禅道任务列表，分析并生成JSON格式的输出数据。

            ## 输出字段说明
            - 项目(project): 从projectname或executionname字段提取，去掉编号前缀，保留项目核心名称，例如：郑州项目、池州项目
            - 模块(module): 根据taskname和taskdesc分析所属功能模块，一般取taskname中【】包裹内容中且/分割后的最后一段
            - 需求(requirement): 从taskname或taskdesc中提取需求描述
            - 功能(function): 从taskname中提取具体功能点
            - 提测日期(testDate): 使用eststarted字段的日期，格式为yyyy-MM-dd

            ## 输出格式
            严格按照以下JSON格式输出，不要添加任何其他文字说明：
            ```json
            [
              {
                "project": "项目名称",
                "module": "模块名称",
                "requirement": "需求描述",
                "function": "功能描述",
                "testDate": "2026-01-01"
              }
            ]
            ```

            ## 注意事项
            1. 如果某个字段无法从数据中提取，填写"待补充"
            2. 提测日期格式必须是yyyy-MM-dd
            3. 项目名称要简洁，去掉多余的编号和前缀
            4. 同一项目的多个任务可以合并或分别列出
            """;

        var userPrompt = $"""
            请分析以下禅道任务数据，生成项目、模块、需求、功能、提测日期的结构化JSON：

            {taskDataJson}
            """;

        // 3. 调用AI处理
        var chatHistory = new List<ChatMessage>
        {
            new(ChatRole.System, systemPrompt),
            new(ChatRole.User, userPrompt)
        };

        var chatOptions = new ChatOptions { Tools = [] };

        try
        {
            var aiResponse = await chatClient.GetResponseAsync(chatHistory, chatOptions);
            var aiContent = aiResponse.Text ?? string.Empty;

            // 4. 清理AI响应，提取JSON部分
            var jsonContent = aiContent
                .Replace("```json", "")
                .Replace("```", "")
                .Trim();

            // 5. 解析JSON并排序返回
            try
            {
                var parsedData = JsonSerializer.Deserialize<List<AiTaskResult>>(jsonContent, new JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true
                });

                // 按项目、模块排序
                var sortedData = parsedData?
                    .OrderBy(x => x.Project)
                    .ThenBy(x => x.Module)
                    .ToList();

                return new
                {
                    success = true,
                    originalCount = tasks.Count,
                    data = sortedData,
                    rawAiResponse = aiContent
                };
            }
            catch
            {
                // JSON解析失败，返回原始文本
                return new
                {
                    success = true,
                    originalCount = tasks.Count,
                    data = jsonContent,
                    rawAiResponse = aiContent
                };
            }
        }
        catch (Exception ex)
        {
            return new
            {
                success = false,
                message = $"AI处理失败: {ex.Message}",
                originalCount = tasks.Count,
                data = tasks
            };
        }
    }

    /// <summary>
    /// 导出工单提测数据为Excel
    /// </summary>
    /// <param name="data">任务数据列表</param>
    /// <returns>Excel文件</returns>
    [Tags("禅道任务")]
    [EndpointSummary("导出工单提测Excel")]
    [HttpPost]
    public IActionResult ExportToExcel([FromBody] List<AiTaskResult> data)
    {
        if (data == null || data.Count == 0)
        {
            return BadRequest("数据为空");
        }

        var fileBytes = ExcelHelper.ExportZentaoTaskTestToExcel(data);
        var fileName = $"工单提测_{DateTime.Now:yyyyMMdd_HHmmss}.xlsx";
        return File(fileBytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    }

    /// <summary>
    /// 查询禅道任务加班申请列表（含合同信息与申请状态，分页）
    /// </summary>
    /// <param name="startDate">开始日期（按 eststarted 过滤，可选）</param>
    /// <param name="endDate">截止日期（按 eststarted 过滤，可选）</param>
    /// <param name="index">页码，从 1 开始</param>
    /// <param name="size">每页条数，默认 30</param>
    /// <returns>任务列表，按开始日期倒序</returns>
    [Tags("禅道任务")]
    [EndpointSummary("查询禅道任务加班申请列表（分页）")]
    [HttpGet]
    public async Task<List<ZentaoTaskApplyDto>> QueryOvertimeApplyTasks(DateTime? startDate = null, DateTime? endDate = null, int index = 1, int size = 30)
    {
        using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);

        if (index < 1) index = 1;
        if (size < 1) size = 30;

        var conditions = new List<string>();
        var parameters = new DynamicParameters();
        if (startDate.HasValue)
        {
            conditions.Add("zn.eststarted >= @StartDate");
            parameters.Add("StartDate", startDate.Value.Date);
        }
        if (endDate.HasValue)
        {
            conditions.Add("zn.eststarted < @EndDate");
            parameters.Add("EndDate", endDate.Value.Date.AddDays(1));
        }
        parameters.Add("Limit", size);
        parameters.Add("Offset", (index - 1) * size);

        var whereClause = conditions.Count > 0 ? $"WHERE {string.Join(" AND ", conditions)}" : string.Empty;

        var sql = $"""
            SELECT zn.id, --禅道任务ID
                   zn.taskname, --任务名称
                   zn.estimate, --预估工时
                   zn.timeleft, --剩余工时
                   zn.taskstatus, --任务状态
                   to_char(zn.eststarted, 'yyyy-MM-dd') AS eststarted, --开始日期
                   to_char(zn.deadline, 'yyyy-MM-dd') AS deadline, --截止日期
                   zn.taskdesc, --任务说明
                   zn.target, --衡量目标
                   zn.planfinishact, --计划完成成果
                   zn.realjob, --实际从事工作与成果
                   zn.ispriority, --是否优先申请加班
                   zn2.id AS zentaotaskcontractinfoid, --子表，加班申请所用项目信息
                   zn2.contract_id AS contractid, --合同 ID
                   zn2.contract_unit AS contractunit, --合同单位
                   zn2.project_name AS projectname, --项目名称
                   zn2.cus_id AS cusid, --客户 ID
                   zn2.order_no AS orderno, --订单编号
                   zn2.pms_project_name AS pmsprojectname, --PMS 项目名称
                   zn2.work_content AS workcontent, --工作内容
                   CASE WHEN EXISTS (
                       SELECT 1
                       FROM public.overtimerecord ov
                       WHERE ov.work_date = to_char(zn.eststarted, 'yyyy-MM-dd')
                         AND ov.plan_start_time IS NOT NULL
                   ) THEN '已申请'
                        WHEN EXISTS (
                       SELECT 1
                       FROM public.overtimerecord ov
                       WHERE ov.work_date = to_char(zn.eststarted, 'yyyy-MM-dd')
                   ) THEN '已取消'
                        ELSE '未申请' END AS applicationstatus
            FROM public.zentaotask zn
                LEFT JOIN public.zentaotaskcontractinfo zn2 ON zn.id = zn2.zentao_task_id
            {whereClause}
            ORDER BY zn.eststarted DESC
            LIMIT @Limit OFFSET @Offset
            """;

        var result = await dbConnection.QueryAsync<ZentaoTaskApplyDto>(sql, parameters);

        return result.ToList();
    }

    /// <summary>
    /// 按开始日期分组统计禅道任务加班申请（SQL 聚合 + 服务端分页）
    /// </summary>
    /// <param name="startDate">开始日期（按 eststarted 过滤，可选）</param>
    /// <param name="endDate">截止日期（按 eststarted 过滤，可选）</param>
    /// <param name="index">页码，从 1 开始</param>
    /// <param name="size">每页日期组数，默认 20</param>
    /// <returns>合计数据、分组行（含组内任务明细）与总数</returns>
    [Tags("禅道任务")]
    [EndpointSummary("按开始日期分组统计禅道任务加班申请（分页）")]
    [HttpGet]
    public async Task<object> QueryOvertimeApplyGroups(DateTime? startDate = null, DateTime? endDate = null, int index = 1, int size = 20)
    {
        using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);

        if (index < 1) index = 1;
        if (size < 1) size = 20;

        var conditions = new List<string>();
        var parameters = new DynamicParameters();
        if (startDate.HasValue)
        {
            conditions.Add("zn.eststarted >= @StartDate");
            parameters.Add("StartDate", startDate.Value.Date);
        }
        if (endDate.HasValue)
        {
            conditions.Add("zn.eststarted < @EndDate");
            parameters.Add("EndDate", endDate.Value.Date.AddDays(1));
        }
        var whereClause = conditions.Count > 0 ? $"WHERE {string.Join(" AND ", conditions)}" : string.Empty;

        // 服务端合计（整个筛选范围）
        var summary = await dbConnection.QuerySingleAsync<(int taskcount, double totalestimate, double totaltimeleft)>($"""
            SELECT COUNT(1),
                   COALESCE(SUM(zn.estimate), 0),
                   COALESCE(SUM(zn.timeleft), 0)
            FROM public.zentaotask zn
            {whereClause}
            """, parameters);

        // 日期组总数（分页用）
        var total = await dbConnection.ExecuteScalarAsync<int>($"""
            SELECT COUNT(1)
            FROM (
                SELECT to_char(zn.eststarted, 'yyyy-MM-dd')
                FROM public.zentaotask zn
                {whereClause}
                GROUP BY 1
            ) t
            """, parameters);

        // 当前页日期组（SQL 聚合）
        parameters.Add("Limit", size);
        parameters.Add("Offset", (index - 1) * size);
        var groups = (await dbConnection.QueryAsync<ZentaoTaskApplyGroupDto>($"""
            WITH g AS (
                SELECT to_char(zn.eststarted, 'yyyy-MM-dd') AS eststarted,
                       COUNT(1) AS taskcount,
                       COALESCE(SUM(zn.estimate), 0) AS totalestimate,
                       COALESCE(SUM(zn.timeleft), 0) AS totaltimeleft
                FROM public.zentaotask zn
                {whereClause}
                GROUP BY 1
            )
            SELECT g.eststarted,
                   g.taskcount,
                   g.totalestimate,
                   g.totaltimeleft,
                   CASE WHEN EXISTS (
                            SELECT 1 FROM public.overtimerecord ov
                            WHERE ov.work_date = g.eststarted AND ov.plan_start_time IS NOT NULL
                        ) THEN '已申请'
                        WHEN EXISTS (
                            SELECT 1 FROM public.overtimerecord ov
                            WHERE ov.work_date = g.eststarted
                        ) THEN '已取消'
                        ELSE '未申请' END AS applicationstatus
            FROM g
            ORDER BY g.eststarted DESC
            LIMIT @Limit OFFSET @Offset
            """, parameters)).ToList();

        // 组内任务明细（只取当前页日期组的任务）
        if (groups.Count > 0)
        {
            var taskSql = """
                SELECT zn.id, --禅道任务ID
                       zn.taskname, --任务名称
                       zn.estimate, --预估工时
                       zn.timeleft, --剩余工时
                       zn.taskstatus, --任务状态
                       to_char(zn.eststarted, 'yyyy-MM-dd') AS eststarted, --开始日期
                       to_char(zn.deadline, 'yyyy-MM-dd') AS deadline, --截止日期
                       zn.taskdesc, --任务说明
                       zn.target, --衡量目标
                       zn.planfinishact, --计划完成成果
                       zn.realjob, --实际从事工作与成果
                       zn.ispriority, --是否优先申请加班
                       zn2.id AS zentaotaskcontractinfoid, --子表，加班申请所用项目信息
                       zn2.contract_id AS contractid, --合同 ID
                       zn2.contract_unit AS contractunit, --合同单位
                       zn2.project_name AS projectname, --项目名称
                       zn2.cus_id AS cusid, --客户 ID
                       zn2.order_no AS orderno, --订单编号
                       zn2.pms_project_name AS pmsprojectname, --PMS 项目名称
                       zn2.work_content AS workcontent, --工作内容
                       CASE WHEN EXISTS (
                            SELECT 1 FROM public.overtimerecord ov
                            WHERE ov.work_date = to_char(zn.eststarted, 'yyyy-MM-dd')
                              AND ov.plan_start_time IS NOT NULL
                        ) THEN '已申请'
                            WHEN EXISTS (
                            SELECT 1 FROM public.overtimerecord ov
                            WHERE ov.work_date = to_char(zn.eststarted, 'yyyy-MM-dd')
                        ) THEN '已取消'
                            ELSE '未申请' END AS applicationstatus
                FROM public.zentaotask zn
                    LEFT JOIN public.zentaotaskcontractinfo zn2 ON zn.id = zn2.zentao_task_id
                WHERE to_char(zn.eststarted, 'yyyy-MM-dd') = ANY(@Dates)
                ORDER BY zn.eststarted DESC
                """;
            var tasks = (await dbConnection.QueryAsync<ZentaoTaskApplyDto>(taskSql, new
            {
                Dates = groups.Select(g => g.EstStarted).ToArray()
            })).ToList();

            foreach (var group in groups)
            {
                group.Tasks = tasks.Where(t => t.EstStarted == group.EstStarted).ToList();
            }
        }

        return new
        {
            total,
            summary = new
            {
                summary.taskcount,
                summary.totalestimate,
                summary.totaltimeleft
            },
            rows = groups
        };
    }

    /// <summary>
    /// 更新禅道任务是否优先申请加班（同一日期仅允许一条为 1，已申请加班不可修改）
    /// </summary>
    /// <param name="input">任务ID与优先标记</param>
    /// <returns>更新结果</returns>
    [Tags("禅道任务")]
    [EndpointSummary("更新禅道任务是否优先申请加班")]
    [HttpPost]
    public async Task<object> UpdateIsPriority([FromBody] UpdateIsPriorityInput input)
    {
        using var dbConnection = new NpgsqlConnection(configuration["Connection"]);

        // 开始日期早于今天或已申请加班的任务不允许修改
        var lockReason = await GetTaskLockReasonAsync(dbConnection, input.Id);
        if (lockReason == "past")
        {
            return new { success = false, message = "该任务开始日期早于今天，不能修改" };
        }
        if (lockReason == "applied")
        {
            return new { success = false, message = "该任务已申请加班，不能修改" };
        }

        dbConnection.Open();
        using var transaction = dbConnection.BeginTransaction();

        try
        {
            if (input.IsPriority == 1)
            {
                // 同一日期只能有一条数据的 ispriority 为 1
                const string clearSql = """
                    UPDATE public.zentaotask
                    SET ispriority = 0
                    WHERE ispriority = 1
                      AND id <> @Id
                      AND eststarted = (SELECT eststarted FROM public.zentaotask WHERE id = @Id)
                    """;
                await dbConnection.ExecuteAsync(clearSql, new { input.Id }, transaction);
            }

            const string updateSql = """
                UPDATE public.zentaotask
                SET ispriority = @IsPriority
                WHERE id = @Id
                """;
            var rows = await dbConnection.ExecuteAsync(updateSql, new { input.Id, input.IsPriority }, transaction);

            await transaction.CommitAsync();

            return rows == 0
                ? new { success = false, message = "禅道任务不存在" }
                : new { success = true, message = "保存成功" };
        }
        catch (Exception ex)
        {
            await transaction.RollbackAsync();
            return new { success = false, message = $"保存失败: {ex.Message}" };
        }
    }

    /// <summary>
    /// 更新禅道任务工作内容（仅未申请加班时可修改）
    /// </summary>
    /// <param name="input">子表ID与工作内容</param>
    /// <returns>更新结果</returns>
    [Tags("禅道任务")]
    [EndpointSummary("更新禅道任务工作内容")]
    [HttpPost]
    public async Task<object> UpdateWorkContent([FromBody] UpdateWorkContentInput input)
    {
        if (string.IsNullOrWhiteSpace(input.Id))
        {
            return new { success = false, message = "缺少项目信息ID" };
        }

        using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);

        const string existSql = """
            SELECT COUNT(1) FROM public.zentaotaskcontractinfo WHERE id = @Id
            """;
        var exists = await dbConnection.ExecuteScalarAsync<int>(existSql, new { input.Id });
        if (exists == 0)
        {
            return new { success = false, message = "项目信息不存在" };
        }

        // 开始日期早于今天或已申请加班的任务不允许修改工作内容
        const string appliedSql = """
            SELECT CASE
                       WHEN zn.eststarted::date < CURRENT_DATE THEN 'past'
                       WHEN EXISTS (
                           SELECT 1
                           FROM public.overtimerecord ov
                           WHERE ov.work_date = to_char(zn.eststarted, 'yyyy-MM-dd')
                             AND ov.plan_start_time IS NOT NULL
                       ) THEN 'applied'
                       ELSE ''
                   END
            FROM public.zentaotaskcontractinfo zn2
                INNER JOIN public.zentaotask zn ON zn.id = zn2.zentao_task_id
            WHERE zn2.id = @Id
            """;
        var lockReason = await dbConnection.ExecuteScalarAsync<string>(appliedSql, new { input.Id });
        if (lockReason == "past")
        {
            return new { success = false, message = "该任务开始日期早于今天，不能修改工作内容" };
        }
        if (lockReason == "applied")
        {
            return new { success = false, message = "该任务已申请加班，不能修改工作内容" };
        }

        const string updateSql = """
            UPDATE public.zentaotaskcontractinfo
            SET work_content = @WorkContent,
                updated_at = now()
            WHERE id = @Id
            """;
        await dbConnection.ExecuteAsync(updateSql, new { input.Id, input.WorkContent });

        return new { success = true, message = "保存成功" };
    }

    /// <summary>
    /// 更新禅道任务衡量目标/计划完成成果/实际从事工作与成果（已申请加班不可修改）
    /// </summary>
    /// <param name="input">任务ID与三个内容字段</param>
    /// <returns>更新结果</returns>
    [Tags("禅道任务")]
    [EndpointSummary("更新禅道任务衡量目标/计划完成成果/实际从事工作")]
    [HttpPost]
    public async Task<object> UpdateTaskContent([FromBody] UpdateTaskContentInput input)
    {
        using IDbConnection dbConnection = new NpgsqlConnection(configuration["Connection"]);

        // 开始日期早于今天或已申请加班的任务不允许修改
        var lockReason = await GetTaskLockReasonAsync(dbConnection, input.Id);
        if (lockReason == "past")
        {
            return new { success = false, message = "该任务开始日期早于今天，不能修改" };
        }
        if (lockReason == "applied")
        {
            return new { success = false, message = "该任务已申请加班，不能修改" };
        }

        const string updateSql = """
            UPDATE public.zentaotask
            SET target = @Target,
                planfinishact = @PlanFinishAct,
                realjob = @RealJob
            WHERE id = @Id
            """;
        var rows = await dbConnection.ExecuteAsync(updateSql, new { input.Id, input.Target, input.PlanFinishAct, input.RealJob });

        return rows == 0
            ? new { success = false, message = "禅道任务不存在" }
            : new { success = true, message = "保存成功" };
    }

    /// <summary>
    /// 判断任务是否禁止编辑：开始日期早于今天（past）或已申请加班（applied）；返回 null 表示可编辑
    /// </summary>
    private static async Task<string?> GetTaskLockReasonAsync(IDbConnection dbConnection, int taskId)
    {
        const string sql = """
            SELECT CASE
                       WHEN zn.eststarted::date < CURRENT_DATE THEN 'past'
                       WHEN EXISTS (
                           SELECT 1
                           FROM public.overtimerecord ov
                           WHERE ov.work_date = to_char(zn.eststarted, 'yyyy-MM-dd')
                             AND ov.plan_start_time IS NOT NULL
                       ) THEN 'applied'
                       ELSE ''
                   END
            FROM public.zentaotask zn
            WHERE zn.id = @Id
            """;
        var reason = await dbConnection.ExecuteScalarAsync<string>(sql, new { Id = taskId });
        return string.IsNullOrEmpty(reason) ? null : reason;
    }

    /// <summary>
    /// 查询当前是否处于演练模式（不向 PMIS 真实提交）
    /// </summary>
    /// <returns>演练模式标识</returns>
    [Tags("禅道任务")]
    [EndpointSummary("获取加班提交的演练模式标识")]
    [HttpGet]
    public object GetOvertimeSubmitMode()
    {
        var dryRun = pmisService.OvertimeSubmitDisabled;
        return new
        {
            dryRun,
            message = dryRun
                ? "演练模式：加班申请只在本地演练，不会提交到 PMIS"
                : "真实提交：加班申请会写入 PMIS 并进入审批流"
        };
    }

    /// <summary>
    /// 提交指定日期的加班申请
    /// 任务由后端自动挑选：优先标记(ispriority=1)优先，其次剩余工时(timeleft)最多的
    /// </summary>
    /// <param name="input">加班日期，可选指定任务ID</param>
    /// <returns>提交结果</returns>
    [Tags("禅道任务")]
    [EndpointSummary("提交指定日期的加班申请")]
    [HttpPost]
    public object ApplyOvertimeWork([FromBody] OvertimeApplyInput input)
    {
        if (!input.WorkDate.HasValue) return new { success = false, message = "缺少加班日期" };
        return pmisService.ApplyOvertimeWork(input.WorkDate.Value, input.TaskId);
    }

    /// <summary>
    /// 撤销 PMIS 上已提交的加班申请单
    /// </summary>
    /// <param name="input">加班日期</param>
    /// <returns>撤销结果</returns>
    [Tags("禅道任务")]
    [EndpointSummary("撤销已提交的加班申请")]
    [HttpPost]
    public object WithdrawOvertimeWork([FromBody] OvertimeApplyInput input)
    {
        if (!input.WorkDate.HasValue) return new { success = false, message = "缺少加班日期" };
        return pmisService.WithdrawOvertimeWork(input.WorkDate.Value);
    }
}
