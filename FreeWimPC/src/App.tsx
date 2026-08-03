import { Routes, Route } from 'react-router-dom'
import { MainLayout } from '@/layouts/MainLayout'
import { DashboardPage } from '@/pages/DashboardPage'
import { WorkHoursPage } from '@/pages/WorkHoursPage'
import { WorkReportPage } from '@/pages/WorkReportPage'
import { OvertimeQueryPage } from '@/pages/OvertimeQueryPage'
import { LeaveQueryPage } from '@/pages/LeaveQueryPage'
import { LeaveStatPage } from '@/pages/LeaveStatPage'
import { AttendanceAbnormalPage } from '@/pages/AttendanceAbnormalPage'
import { WeekendOvertimePage } from '@/pages/WeekendOvertimePage'
import { YinuoUsagePage } from '@/pages/YinuoUsagePage'
import { ZhengzhouPunchCardPage } from '@/pages/ZhengzhouPunchCardPage'
import { PmisWorkTimePage } from '@/pages/PmisWorkTimePage'
import { MealSubsidyPage } from '@/pages/MealSubsidyPage'
import { MealSubsidyOverviewPage } from '@/pages/MealSubsidyOverviewPage'
import { ZentaoTaskTestPage } from '@/pages/ZentaoTaskTestPage'

export default function App() {
  return (
    <MainLayout>
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/" element={<DashboardPage />} />
        <Route path="/work-hours" element={<WorkHoursPage />} />
        <Route path="/dayreport" element={<WorkReportPage />} />
        <Route path="/overtime" element={<OvertimeQueryPage />} />
        <Route path="/leave" element={<LeaveQueryPage />} />
        <Route path="/leave-stat" element={<LeaveStatPage />} />
        <Route path="/abnormal" element={<AttendanceAbnormalPage />} />
        <Route path="/week-overtime" element={<WeekendOvertimePage />} />
        <Route path="/yinuo" element={<YinuoUsagePage />} />
        <Route path="/punch-card" element={<ZhengzhouPunchCardPage />} />
        <Route path="/pmis-work-time" element={<PmisWorkTimePage />} />
        <Route path="/meal-subsidy" element={<MealSubsidyPage />} />
        <Route path="/meal-subsidy-overview" element={<MealSubsidyOverviewPage />} />
        <Route path="/zentao-task-test" element={<ZentaoTaskTestPage />} />
      </Routes>
    </MainLayout>
  )
}
