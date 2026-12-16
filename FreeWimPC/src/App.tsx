import { Routes, Route, Navigate } from 'react-router-dom'
import { MainLayout } from '@/layouts/MainLayout'
import { DashboardPage } from '@/pages/DashboardPage'
import { WorkHoursPage } from '@/pages/WorkHoursPage'
import { WorkReportPage } from '@/pages/WorkReportPage'
import { OvertimeQueryPage } from '@/pages/OvertimeQueryPage'
import { LeaveQueryPage } from '@/pages/LeaveQueryPage'
import { LeaveStatPage } from '@/pages/LeaveStatPage'
import { WeekendOvertimePage } from '@/pages/WeekendOvertimePage'
import { ZhengzhouPunchCardPage } from '@/pages/ZhengzhouPunchCardPage'
import { MealSubsidyPage } from '@/pages/MealSubsidyPage'
import { ZentaoTaskTestPage } from '@/pages/ZentaoTaskTestPage'
import { ZentaoOvertimeApplyPage } from '@/pages/ZentaoOvertimeApplyPage'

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
        <Route path="/week-overtime" element={<WeekendOvertimePage />} />
        <Route path="/punch-card" element={<ZhengzhouPunchCardPage />} />
        <Route path="/meal-subsidy" element={<MealSubsidyPage />} />
        <Route path="/meal-subsidy-overview" element={<Navigate to="/meal-subsidy" replace />} />
        <Route path="/zentao-task-test" element={<ZentaoTaskTestPage />} />
        <Route path="/zentao-overtime-apply" element={<ZentaoOvertimeApplyPage />} />
      </Routes>
    </MainLayout>
  )
}
