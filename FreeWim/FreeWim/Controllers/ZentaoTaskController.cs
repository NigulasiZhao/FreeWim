using System.Data;
using System.Text.Json;
using Dapper;
using FreeWim.Models.PmisAndZentao;
using FreeWim.Utils;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.AI;
using Npgsql;

namespace FreeWim.Controllers;

[ApiController]
[Route("api/[controller]/[action]")]
public class ZentaoTaskController(IConfiguration configuration, IChatClient chatClient) : Controller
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
}
