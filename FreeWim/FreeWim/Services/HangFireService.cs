using Hangfire;
using Hangfire.Storage;

namespace FreeWim.Services;

public class HangFireService(
    IConfiguration configuration,
    AttendanceService attendanceService,
    KeepDataSyncService keepDataSyncService,
    DeepSeekMonitorService deepSeekMonitorService,
    MessageService messageService,
    ZentaoService zentaoService,
    PmisService pmisService,
    WorkFlowExecutorService workFlowExecutorService,
    SpeedTestService speedTestService,
    AsusRouterService asusRouterService,
    YhloWebSocketService yhloWebSocketService,
    AutoWeixinService autoWeixinService)
{
    public void StartHangFireTask()
    {
        //每日零点0 0 0 */1 * ?
        //每小时0 0 * * * ?
        //每五分钟0 0/5 * * * ?
        //RecurringJob.AddOrUpdate("SpeedTest", () => SpeedTest(), "0 0 */1 * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });

        using (var connection = JobStorage.Current.GetConnection())
        {
            var recurringJobs = connection.GetRecurringJobs();

            foreach (var job in recurringJobs) RecurringJob.RemoveIfExists(job.Id);
        }

        // 开发/测试环境可用 DisableScheduledJobs=true 关闭全部定时任务，
        // 避免开发机误触发禅道/PMIS 的真实写操作（登记工时、发日报周报、提交加班申请、关闭工单）。
        // 默认不关闭，线上部署的行为保持不变。
        if (configuration.GetValue<bool>("DisableScheduledJobs", false))
        {
            return;
        }

        RecurringJob.AddOrUpdate("考勤同步", () => attendanceService.SyncAttendanceRecord(), "5,35 * * * *", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("Keep数据同步", () => keepDataSyncService.SyncKeepData(), "0 0 */3 * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("高危人员打卡预警", () => attendanceService.CheckInWarning(), "0 0/5 * * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("同步禅道任务", () => zentaoService.SynchronizationZentaoTask(), "0 15,17,19 * * *", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("执行禅道完成任务、日报、周报发送", () => workFlowExecutorService.ExecuteAll(), "0 0/40 * * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("自动加班申请", () => pmisService.CommitOvertimeWork(), "0 0/30 * * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("禅道衡量目标、计划完成成果、实际从事工作与成果信息补全", () => zentaoService.TaskDescriptionComplete(), "0 0/30 * * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("DeepSeek余额预警", () => deepSeekMonitorService.CheckBalance(), "0 0 */2 * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("自动实际加班", () => pmisService.RealOverTimeList(), "0 0 9 * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("餐补提醒", () => pmisService.MealAllowanceReminder(), "0 0 14 24,25,26 * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("一诺自动聊天", () => messageService.AutomaticallySendMessage(), "0 0/10 * * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("网络测速", () => speedTestService.ExecuteSpeedTestAsync(), "0 0 1 * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        RecurringJob.AddOrUpdate("网络异常提醒", () => speedTestService.CheckSpeedAbnormal(), "0 0 10 * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });

        if (!string.IsNullOrEmpty(configuration.GetValue<string>("AsusRouter:RouterIp")))
        {
            RecurringJob.AddOrUpdate("路由器设备同步", () => asusRouterService.SyncRouterDevices(), "0 0 1 * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
            RecurringJob.AddOrUpdate("设备流量统计", () => asusRouterService.SyncDeviceTraffic(), "0 0 2 * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        }

        // WebSocket连接任务 - 每小时初始化一次连接
        RecurringJob.AddOrUpdate("YHLO WebSocket连接", () => yhloWebSocketService.InitializeConnection(), "0 0 * * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        // 心跳任务 - 每30秒发送一次
        RecurringJob.AddOrUpdate("YHLO WebSocket心跳", () => yhloWebSocketService.SendHeartbeat(), "*/30 * * * * *", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        // 在线状态刷新 - 每日执行一次
        RecurringJob.AddOrUpdate("刷新在线状态", () => yhloWebSocketService.RefreshOnlineStatus(), "0 0 9 * * ?", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });

        RecurringJob.AddOrUpdate("休息日加班提醒", () => pmisService.RestDayOvertimeReminder(), "30 17 * * *", new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });

        // 自动微信消息
        var autoWeiXinCron = configuration.GetValue<string>("PMISInfo:AutoWeiXinCron");
        var autoWeiXinUrl = configuration.GetValue<string>("PMISInfo:AutoWeiXinUrl");
        if (!string.IsNullOrEmpty(autoWeiXinUrl))
        {
            var cronExpression = string.IsNullOrEmpty(autoWeiXinCron) ? "30 13-23 * * *" : autoWeiXinCron;
            RecurringJob.AddOrUpdate("自动微信消息", () => autoWeixinService.SendWeChatMessage(), cronExpression, new RecurringJobOptions { TimeZone = TimeZoneInfo.Local });
        }
    }
}
