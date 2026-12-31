using System.ClientModel;
using Hangfire;
using Hangfire.PostgreSql;
using Microsoft.AspNetCore.Localization;
using System.Globalization;
using Microsoft.Extensions.AI;
using OpenAI;
using Scalar.AspNetCore;
using Serilog;
using FreeWim.Services;

var builder = WebApplication.CreateBuilder(args);
if (!Directory.Exists(AppDomain.CurrentDomain.BaseDirectory + "Logs")) Directory.CreateDirectory(AppDomain.CurrentDomain.BaseDirectory + "Logs");
Log.Logger = new LoggerConfiguration().WriteTo.Console()
    .WriteTo.File(AppDomain.CurrentDomain.BaseDirectory + "Logs/log.txt", rollingInterval: RollingInterval.Day) // 每天一个文件
    .CreateLogger();

builder.Host.UseSerilog();
// Add services to the container.
var baseDirectory = AppDomain.CurrentDomain.BaseDirectory;
var environment = builder.Environment.EnvironmentName;

// 根据环境加载配置文件
builder.Configuration
    .AddJsonFile(Path.Combine(baseDirectory, "appsettings.json"), false, true)
    .AddJsonFile(Path.Combine(baseDirectory, $"appsettings.{environment}.json"), true, true)
    .AddEnvironmentVariables(); // 添加环境变量支持
builder.Services.AddDirectoryBrowser();
builder.Services.AddControllers();
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer((document, _, _) =>
    {
        document.Info.Title = "FreeWim API";
        // 使用 Markdown 插入图片
        document.Info.Description = @"
<div align='center'>
  <img src='/homelogo.png' width='200' />
  <br/>
  <strong>FreeWim 就像一把沉默却锋利的“自动化之刃”，<br/>
    帮助开发者斩断了束缚灵魂的流程锁链。</strong>
    <br/><br/>
    它让每一位开发者明白：<br/>
    代码是我们的梦想，但不应成为我们的枷锁。
    <br/><br/>
    它守护的不仅仅是数据和进度，<br/>
    更是每一位开发者作为“人”的最后一份尊严与自由。
</div>";
        return Task.CompletedTask;
    });
});
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAll", policy =>
    {
        policy.AllowAnyOrigin() // 允许来自任何源的请求
            .AllowAnyMethod() // 允许任何 HTTP 方法（GET、POST、PUT、DELETE 等）
            .AllowAnyHeader(); // 允许任何请求头
    });
});
builder.Services.AddSingleton<IChatClient>(sp =>
{
    var cfg = sp.GetRequiredService<IConfiguration>();
    var openAiClient = new OpenAIClient(
        new ApiKeyCredential(cfg["LLM:ApiKey"] ?? string.Empty),
        new OpenAIClientOptions { Endpoint = new Uri(cfg["LLM:EndPoint"] ?? string.Empty) }
    );
    return new ChatClientBuilder(openAiClient.GetChatClient(cfg["LLM:ModelId"]).AsIChatClient())
        .UseFunctionInvocation()
        .Build();
});
builder.Services.AddHangfire(config =>
    config.UsePostgreSqlStorage(c =>
            c.UseNpgsqlConnection(builder.Configuration["Connection"]),
        new PostgreSqlStorageOptions
        {
            // 控制过期任务清理频率（默认是1小时，这里改为1分钟）
            JobExpirationCheckInterval = TimeSpan.FromMinutes(5),
            // 批量删除个数
            DeleteExpiredBatchSize = 1000
        }));
// 1. 注册 MCP 服务并启用 HTTP (SSE) 传输
builder.Services.AddMcpServer()
       .WithHttpTransport() // 启用 HTTP 传输支持
       .WithToolsFromAssembly(); // 自动扫描当前程序集中标记为 Tool 的类
builder.Services.AddHangfireServer();
// 自动注册所有 Service 类（包括 Services 目录下的和根目录下的）
var assembly = typeof(Program).Assembly;
var serviceTypes = assembly.GetTypes()
    .Where(t => t.Namespace != null &&
                (t.Namespace == "FreeWim.Services" || t.Namespace == "FreeWim") &&
                t.Name.EndsWith("Service") &&
                t.IsClass &&
                !t.IsAbstract)
    .ToList();

foreach (var serviceType in serviceTypes) builder.Services.AddSingleton(serviceType);

var app = builder.Build();
var zh = new CultureInfo("zh-CN");
zh.DateTimeFormat.FullDateTimePattern = "yyyy-MM-dd HH:mm:ss";
zh.DateTimeFormat.LongDatePattern = "yyyy-MM-dd";
zh.DateTimeFormat.LongTimePattern = "HH:mm:ss";
zh.DateTimeFormat.ShortDatePattern = "yyyy-MM-dd";
zh.DateTimeFormat.ShortTimePattern = "HH:mm:ss";
IList<CultureInfo> supportedCultures = new List<CultureInfo>
{
    zh
};
app.UseRequestLocalization(new RequestLocalizationOptions
{
    DefaultRequestCulture = new RequestCulture("zh-CN"),
    SupportedCultures = supportedCultures,
    SupportedUICultures = supportedCultures
});
using (var scope = app.Services.CreateScope())
{
    var initializer = scope.ServiceProvider.GetRequiredService<DatabaseInitializerService>();
    initializer.Initialize();
}

app.UseCors("AllowAll");

// 局域网演示只读护栏（LanDemoReadOnly，默认 false 不影响线上）：
// 开启后，仅限制非本机（非回环且非本机网卡 IP）的访客；本机 localhost / 本机 IP 访问行为完全不变。
// 访客禁止访问后台面板、token 明文接口、触发外部写入/打卡/推送的接口；非 GET 的 /api 请求仅放行白名单只读查询。
if (app.Configuration.GetValue<bool>("LanDemoReadOnly", false))
{
    var localIps = new HashSet<string>(StringComparer.OrdinalIgnoreCase) { "127.0.0.1", "::1", "0.0.0.0" };
    foreach (var ni in System.Net.NetworkInformation.NetworkInterface.GetAllNetworkInterfaces())
    {
        if (ni.OperationalStatus != System.Net.NetworkInformation.OperationalStatus.Up) continue;
        foreach (var ua in ni.GetIPProperties().UnicastAddresses)
        {
            if (ua.Address.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork)
                localIps.Add(ua.Address.ToString());
        }
    }

    string[] blockedPrefixes =
    {
        "/hangfire", "/mcp", "/scalar", "/openapi",
        "/api/AutoWeixinTest", "/api/EventInfo"
    };

    HashSet<string> blockedPaths = new(StringComparer.OrdinalIgnoreCase)
    {
        // Token 明文泄露风险
        "/api/PmisAndZentao/GetZentaoToken",
        "/api/PmisAndZentao/GetPmisAdminToken",
        "/api/AsusRouter/GetAsusRouterTokenAsync",
        // 写库 / 外部提交 / 推送 / 打卡 / 触发任务等 GET 副作用接口
        "/api/PmisAndZentao/GetZentaoTask",
        "/api/PmisAndZentao/FinishTask",
        "/api/PmisAndZentao/TaskDescriptionComplete",
        "/api/PmisAndZentao/CommitWorkLogByDate",
        "/api/PmisAndZentao/PushMessage",
        "/api/PmisAndZentao/SubmitOvertime",
        "/api/PmisAndZentao/GetWeekWork",
        "/api/AttendanceRecord/RangeAction",
        "/api/AttendanceRecord/RangeActionTest",
        "/api/Gogs/GogsPush",
        "/api/Gogs/GitLabPush",
        "/api/Gogs/GitHubPush",
        "/api/Gogs/GitPushTriggerJenkins",
        "/api/AsusRouter/SyncNetworkDevicesAsync",
        "/api/SpeedTest/Index"
    };

    // 允许局域网访客调用的只读 POST 查询接口白名单（其余非 GET 一律拒绝）
    HashSet<string> allowedPostPaths = new(StringComparer.OrdinalIgnoreCase)
    {
        "/api/PmisAndZentao/ExportOaWorkoverTime",
        "/api/PmisAndZentao/QueryJobUserWorkSum",
        "/api/PmisAndZentao/QueryUserWorkSumDetail",
        "/api/PmisAndZentao/QueryJobUserWorkWeekSum",
        "/api/PmisAndZentao/QueryUserWorkWeekSumDetail",
        "/api/PmisAndZentao/QueryDailyReportSummary",
        "/api/PmisAndZentao/QueryWeeklyReportSummary",
        "/api/AttendanceRecord/WorkingOvertimeOnWeekends",
        "/api/AttendanceRecord/RankingOfWorkingHours",
        "/api/AttendanceRecord/AdvancedWorkHoursStatistics",
        "/api/AttendanceRecord/AttendanceAbnormalSummary",
        "/api/AttendanceRecord/AttendanceAbnormalDetail",
        "/api/AttendanceRecord/GetUserClockInDetails",
        "/api/ZentaoTask/ExportToExcel",
        "/api/Overtime/QueryOvertimePlan",
        "/api/Leave/QueryLeaveApply",
        "/api/Leave/QueryLeaveStatAbnormal"
    };

    app.Use(async (context, next) =>
    {
        var remoteIp = context.Connection.RemoteIpAddress?.ToString();
        var isLocal = remoteIp != null && localIps.Contains(remoteIp);
        if (!isLocal)
        {
            var path = (context.Request.Path.Value ?? string.Empty).TrimEnd('/');
            var isApi = path.StartsWith("/api", StringComparison.OrdinalIgnoreCase);

            var blockedByPrefix = blockedPrefixes.Any(p => path.StartsWith(p, StringComparison.OrdinalIgnoreCase));
            var blockedByExact = blockedPaths.Contains(path);
            var blockedByMethod = !HttpMethods.IsGet(context.Request.Method) && !HttpMethods.IsHead(context.Request.Method)
                                  && (!isApi || !allowedPostPaths.Contains(path));

            if (blockedByPrefix || blockedByExact || blockedByMethod)
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                context.Response.ContentType = "application/json; charset=utf-8";
                context.Response.Headers["X-Lan-Readonly"] = "1";
                await context.Response.WriteAsJsonAsync(new
                {
                    success = false,
                    flag = false,
                    message = "局域网演示模式：访客为只读权限，后台面板与写入/打卡/敏感接口已对本机以外访问禁用"
                });
                return;
            }
        }

        await next(context);
    });
}
// Configure the HTTP request pipeline.
// if (app.Environment.IsDevelopment())
// {
app.MapOpenApi();
app.MapScalarApiReference();
//}

app.UseHangfireDashboard("/hangfire", new DashboardOptions
{
    Authorization = Array.Empty<Hangfire.Dashboard.IDashboardAuthorizationFilter>()
});
app.Services.GetRequiredService<HangFireService>().StartHangFireTask();
app.UseHttpsRedirection();

app.UseAuthorization();

app.MapControllers();
app.UseDefaultFiles(); // 支持默认文档，比如 index.html
app.UseStaticFiles(); // 启用 wwwroot 文件夹

// 直接读取真实 WebRoot（项目根 wwwroot），避免 dotnet run 时误读 bin 输出目录下的过期副本
var webRootPath = app.Environment.WebRootPath ?? Path.Combine(AppContext.BaseDirectory, "wwwroot");

app.MapGet("/dashboard", async context =>
{
    context.Response.ContentType = "text/html";
    context.Response.Headers.CacheControl = "no-cache";
    await context.Response.SendFileAsync(Path.Combine(webRootPath, "views", "dashboard", "index.html"));
});
app.MapGet("/daka", async context =>
{
    context.Response.ContentType = "text/html";
    await context.Response.SendFileAsync(Path.Combine(webRootPath, "views", "AttendanceApplication.html"));
});
app.MapGet("/network", async context =>
{
    context.Response.ContentType = "text/html";
    await context.Response.SendFileAsync(Path.Combine(webRootPath, "views", "NetworkDashboard.html"));
});
app.MapGet("/trafficstatistics", async context =>
{
    context.Response.ContentType = "text/html";
    await context.Response.SendFileAsync(Path.Combine(webRootPath, "views", "TrafficMonitoring.html"));
});
app.MapGet("/annualreport", async context =>
{
    context.Response.ContentType = "text/html";
    await context.Response.SendFileAsync(Path.Combine(webRootPath, "views", "AnnualReport.html"));
});
app.MapGet("/app", async context =>
{
    context.Response.ContentType = "text/html";
    context.Response.Headers.CacheControl = "no-cache";
    await context.Response.SendFileAsync(Path.Combine(webRootPath, "views", "overtime_leave_query", "index.html"));
});
// 根路径提供移动端 Service Worker，使 PWA 可覆盖 /app（start_url=/app, scope=/）
app.MapGet("/sw.js", async context =>
{
    context.Response.ContentType = "application/javascript";
    context.Response.Headers["Service-Worker-Allowed"] = "/";
    context.Response.Headers.CacheControl = "no-cache";
    await context.Response.SendFileAsync(Path.Combine(webRootPath, "views", "overtime_leave_query", "sw.js"));
});
app.MapGet("/", () => Results.Redirect("/scalar"));
app.MapMcp("mcp");
app.Run();