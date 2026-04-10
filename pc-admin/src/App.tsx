import { Routes, Route } from 'react-router-dom'
import { MainLayout } from '@/layouts/MainLayout'
import { DashboardPage } from '@/pages/DashboardPage'
import { WorkHoursPage } from '@/pages/WorkHoursPage'
import { WorkReportPage } from '@/pages/WorkReportPage'
import { OvertimeQueryPage } from '@/pages/OvertimeQueryPage'
import { LeaveQueryPage } from '@/pages/LeaveQueryPage'
import { AttendanceAbnormalPage } from '@/pages/AttendanceAbnormalPage'
import { WeekendOvertimePage } from '@/pages/WeekendOvertimePage'
import { YinuoUsagePage } from '@/pages/YinuoUsagePage'

function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">{title}</h2>
        <p className="text-muted-foreground">页面开发中...</p>
      </div>
      <div className="p-12 rounded-xl border bg-gradient-to-r from-blue-500/10 to-purple-500/10">
        <div className="flex flex-col items-center justify-center text-center">
          <div className="rounded-full bg-muted p-4 mb-4">
            <svg
              className="w-8 h-8 text-muted-foreground"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 6v6m0 0v6m0-6h6m-6 0H6"
              />
            </svg>
          </div>
          <h3 className="text-lg font-semibold mb-2">即将推出</h3>
          <p className="text-sm text-muted-foreground max-w-sm">
            此页面正在开发中，即将上线
          </p>
        </div>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <MainLayout>
      <Routes>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/work-hours" element={<WorkHoursPage />} />
        <Route path="/dayreport" element={<WorkReportPage />} />
        <Route path="/overtime" element={<OvertimeQueryPage />} />
        <Route path="/leave" element={<LeaveQueryPage />} />
        <Route path="/abnormal" element={<AttendanceAbnormalPage />} />
        <Route path="/week-overtime" element={<WeekendOvertimePage />} />
        <Route path="/yinuo" element={<YinuoUsagePage />} />
        <Route path="/punch-card" element={<PlaceholderPage title="郑州打卡查询" />} />
        <Route path="/pmis-work-time" element={<PlaceholderPage title="PMIS工时" />} />
      </Routes>
    </MainLayout>
  )
}
