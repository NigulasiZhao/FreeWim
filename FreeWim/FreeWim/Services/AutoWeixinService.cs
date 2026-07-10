using System.Data;
using Dapper;
using FreeWim.Models.PmisAndZentao;
using FreeWim.Models.PmisAndZentao.Dto;
using FreeWim.Utils;
using Microsoft.Extensions.AI;
using Newtonsoft.Json.Linq;
using Npgsql;

namespace FreeWim.Services;

/// <summary>
/// 自动微信消息服务
/// </summary>
public class AutoWeixinService(
    IConfiguration configuration,
    ILogger<AutoWeixinService> logger,
    PmisService pmisService,
    IChatClient chatClient)
{
    /// <summary>
    /// 发送微信消息
    /// </summary>
    public async Task SendWeChatMessage()
    {
        // 检查今天是否已经发送过，如果已发送则跳过
        var today = DateTime.Now.Date;
        using IDbConnection db = new NpgsqlConnection(configuration["Connection"]);
        var todayCount = db.Query<int>(
            "SELECT COUNT(1) FROM autoweixinrecord WHERE createdat >= @Today AND createdat < @Tomorrow",
            new { Today = today, Tomorrow = today.AddDays(1) }).First();
        if (todayCount > 0)
        {
            logger.LogInformation("今天已发送过微信消息，跳过执行");
            return;
        }

        var pmisInfo = configuration.GetSection("PMISInfo").Get<PMISInfo>();
        var autoWeiXinUrl = pmisInfo?.AutoWeiXinUrl;
        var autoWeiXinPrompt = pmisInfo?.AutoWeiXinPrompt;
        var autoWeiXinRecipient = pmisInfo?.AutoWeiXinRecipient ?? "文件传输助手";

        if (string.IsNullOrEmpty(autoWeiXinUrl))
        {
            return;
        }

        string message;

        // 如果配置了 AutoWeiXinPrompt，则使用 LLM 生成消息
        if (!string.IsNullOrEmpty(autoWeiXinPrompt))
        {
            logger.LogInformation("使用 AutoWeiXinPrompt 调用模型生成消息...");
            var chatHistory = new List<ChatMessage>
            {
                new(ChatRole.User, autoWeiXinPrompt)
            };
            var chatOptions = new ChatOptions { Tools = [] };
            var deepSeekRes = await chatClient.GetResponseAsync(chatHistory, chatOptions);
            message = deepSeekRes.Text ?? string.Empty;
            logger.LogInformation("模型生成消息: {Message}", message);
        }
        else
        {
            // 查询当天加班申请，仅 work_overtime_type == "1" 时发送
            logger.LogInformation("查询当天加班申请...");
            var now = DateTime.Now;
            var query = new OvertimeQueryRequest
            {
                Index = 1,
                Size = 30,
                StartDate = now,
                EndDate = now,
                DepartmentName = "管网产品组",
                ApplicantName = "赵亮"
            };
            var result = await pmisService.QueryOvertimePlan(query);
            var rows = result["Response"]?["rows"] as JArray;
            var workovertimetype = rows is { Count: > 0 } ? rows[0]["work_overtime_type"]?.ToString() : null;
            if (workovertimetype != "1")
            {
                logger.LogInformation("当天无加班申请(work_overtime_type={Type})，跳过发送", workovertimetype);
                return;
            }
            var subjectMatter = rows?[0]?["subject_matter"]?.ToString();
            message = DateTime.Now.ToString("yyyy年MM月dd日") + "加班事由：" + subjectMatter;
            logger.LogInformation("获取到加班理由: {Message}", message);
        }

        // 消息为空时不发送
        if (string.IsNullOrWhiteSpace(message))
        {
            logger.LogWarning("消息内容为空，跳过发送");
            return;
        }

        // 调用微信接口发送消息
        var httpHelper = new HttpRequestHelper();
        var requestBody = new JArray
        {
            new JObject
            {
                { "name", autoWeiXinRecipient },
                { "message", message }
            }
        };

        var postResponse = await httpHelper.PostAsyncStringBody(autoWeiXinUrl, requestBody.ToString(), new Dictionary<string, string>
        {
            { "accept", "application/json" }
        });

        if (postResponse.IsSuccessStatusCode)
        {
            logger.LogInformation("微信消息发送成功");
            // 记录发送成功
            db.Execute(
                "INSERT INTO autoweixinrecord(id, createdat) VALUES(@Id, @CreatedAt)",
                new { Id = Guid.NewGuid().ToString(), CreatedAt = DateTime.Now });
        }
        else
        {
            var errorContent = await postResponse.Content.ReadAsStringAsync();
            logger.LogError("微信消息发送失败，状态码: {StatusCode}, 响应: {Response}", postResponse.StatusCode, errorContent);
        }
    }
}
