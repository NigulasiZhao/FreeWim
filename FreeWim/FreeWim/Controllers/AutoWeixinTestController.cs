using FreeWim.Services;
using FreeWim.Utils;
using Microsoft.AspNetCore.Mvc;
using Newtonsoft.Json.Linq;

namespace FreeWim.Controllers;

[ApiController]
[Route("api/[controller]/[action]")]
public class AutoWeixinTestController(
    AutoWeixinService autoWeixinService,
    IConfiguration configuration,
    ILogger<AutoWeixinTestController> logger) : Controller
{
    /// <summary>
    /// 直接调用 SendWeChatMessage
    /// </summary>
    [HttpPost]
    [Tags("微信消息测试")]
    public async Task<IActionResult> SendMessage()
    {
        await autoWeixinService.SendWeChatMessage();
        return Ok("执行完成");
    }

    /// <summary>
    /// 自定义接收人和消息内容发送
    /// </summary>
    [HttpPost]
    [Tags("微信消息测试")]
    public async Task<IActionResult> SendCustomMessage([FromQuery] string recipient, [FromQuery] string message)
    {
        if (string.IsNullOrWhiteSpace(recipient) || string.IsNullOrWhiteSpace(message))
        {
            return BadRequest("recipient 和 message 不能为空");
        }

        var pmisInfo = configuration.GetSection("PMISInfo").Get<Models.PmisAndZentao.PMISInfo>();
        var autoWeiXinUrl = pmisInfo?.AutoWeiXinUrl;
        if (string.IsNullOrEmpty(autoWeiXinUrl))
        {
            return BadRequest("AutoWeiXinUrl 未配置");
        }

        var httpHelper = new HttpRequestHelper();
        var requestBody = new JArray
        {
            new JObject
            {
                { "name", recipient },
                { "message", message }
            }
        };

        var postResponse = await httpHelper.PostAsyncStringBody(autoWeiXinUrl, requestBody.ToString(), new Dictionary<string, string>
        {
            { "accept", "application/json" }
        });

        if (postResponse.IsSuccessStatusCode)
        {
            return Ok("发送成功");
        }

        var errorContent = await postResponse.Content.ReadAsStringAsync();
        return StatusCode(500, $"发送失败: {postResponse.StatusCode}");
    }
}
