"use client"

import { useState, useEffect } from "react"
import { format, subDays, addDays, startOfWeek, endOfWeek, eachDayOfInterval, isSameDay } from "date-fns"
import { zhCN } from "date-fns/locale"

interface ContributionDay {
  date: string // ISO date string (e.g., "2025-09-13")
  count: number
}

interface ProcessedContributionDay {
  date: Date
  count: number
}

interface GitHubCalendarProps {
  data: ContributionDay[] // Contribution data
  colors?: string[] // Custom color scale (default: GitHub-like greens)
  unit?: string // 显示单位
}

const GitHubCalendar = ({ data, colors = ["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"], unit = "次打卡" }: GitHubCalendarProps) => {
  const [contributions, setContributions] = useState<ProcessedContributionDay[]>([])
  const today = new Date()
  const startDate = subDays(today, 364) // One year back

  // Process data prop
  useEffect(() => {
    setContributions(data.map((item) => ({ date: new Date(item.date), count: item.count })))
  }, [data])

  // Get color based on contribution count (工时分级 3-16小时)
  const getColor = (count: number) => {
    if (count === 0) return colors[0]
    if (count <= 4) return colors[1]
    if (count <= 8) return colors[2]
    if (count <= 12) return colors[3]
    return colors[4] || colors[colors.length - 1]
  }

  // Render weeks
  const renderWeeks = () => {
    const weeksArray: JSX.Element[] = []
    let currentWeekStart = startOfWeek(startDate, { weekStartsOn: 0 })

    for (let i = 0; i < 53; i++) {
      const weekDays = eachDayOfInterval({
        start: currentWeekStart,
        end: endOfWeek(currentWeekStart, { weekStartsOn: 0 }),
      })

      weeksArray.push(
        <div key={i} className="flex flex-col gap-0.5">
          {weekDays.map((day, index) => {
            const contribution = contributions.find((c) => isSameDay(new Date(c.date), day))
            const color = contribution ? getColor(contribution.count) : colors[0]

            return (
              <div
                key={index}
                className="w-3 h-3 rounded-sm"
                style={{ backgroundColor: color }}
                title={`${format(day, "yyyy-MM-dd", { locale: zhCN })}: ${contribution?.count || 0}${unit}`}
              />
            )
          })}
        </div>
      )
      currentWeekStart = addDays(currentWeekStart, 7)
    }

    return weeksArray
  }

  // Render month labels
  const renderMonthLabels = () => {
    const months: JSX.Element[] = []
    let currentMonth = startDate
    for (let i = 0; i < 12; i++) {
      months.push(
        <span key={i} className="text-xs text-gray-500 dark:text-gray-400">
          {format(currentMonth, "MMM", { locale: zhCN })}
        </span>
      )
      currentMonth = addDays(currentMonth, 30)
    }
    return months
  }

  const dayLabels = ["日", "一", "二", "三", "四", "五", "六"]

  return (
    <div className="flex items-center">
      <div className="flex flex-col justify-between mr-2" style={{ marginTop: '22px' }}>
        {dayLabels.map((day, index) => (
          <span key={index} className="text-xs text-gray-500 dark:text-gray-400 h-3">
            {day}
          </span>
        ))}
      </div>
      <div className="flex justify-center flex-1">
        <div>
          <div className="flex w-full justify-between gap-1 mb-1">{renderMonthLabels()}</div>
          <div className="flex gap-0.5 justify-center">{renderWeeks()}</div>
        </div>
      </div>
    </div>
  )
}

export { GitHubCalendar }
