"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { format, subYears, addDays, startOfWeek, endOfWeek } from "date-fns"

interface ContributionDay {
  date: string // ISO date string (e.g., "2025-09-13")
  count: number
}

interface GitHubCalendarProps {
  data: ContributionDay[] // Contribution data
  colors?: string[] // Custom color scale (default: GitHub-like greens)
  unit?: string // 显示单位
}

const DEFAULT_COLORS = ["#ebedf0", "#9be9a8", "#40c463", "#30a14e", "#216e39"]
const DAY_LABELS = ["日", "一", "二", "三", "四", "五", "六"]
const SHOWN_DAY_ROWS = new Set([1, 3, 5]) // 只显示 一/三/五，任何尺寸下都不重叠且严格对行
const MONTH_HEADER_H = 20 // 月份行 16px + 下边距 4px
const DAY_LABEL_W = 26 // 左侧星期标签列宽（含右侧间距）
const WEEKDAY_NAMES = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"]

const toLocalKey = (d: Date) => format(d, "yyyy-MM-dd")

const normalizeDateKey = (s: string) => {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(s || ""))
  if (m) return m[1]
  const d = new Date(s)
  return isNaN(d.getTime()) ? String(s) : toLocalKey(d)
}

const GitHubCalendar = ({ data, colors = DEFAULT_COLORS, unit = "次打卡" }: GitHubCalendarProps) => {
  const outerRef = useRef<HTMLDivElement>(null)
  const [containerW, setContainerW] = useState<number>(0)
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark")
  )
  const [hover, setHover] = useState<{ x: number; y: number; key: string; count: number; dayOfWeek: number } | null>(null)

  // 监听容器宽度，保证热力图永远完整落在卡片内部，绝不横向溢出
  useEffect(() => {
    const el = outerRef.current
    if (!el) return
    const update = () => setContainerW(el.clientWidth)
    update()
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = entry.contentRect.width
          if (w > 0) setContainerW(w)
        }
      })
      ro.observe(el)
      return () => ro.disconnect()
    }
    window.addEventListener("resize", update)
    return () => window.removeEventListener("resize", update)
  }, [])

  // 监听深浅色主题切换，深色下 0 工时格子用柔和半透明灰而不是亮白色
  useEffect(() => {
    if (typeof MutationObserver === "undefined") return
    const root = document.documentElement
    const obs = new MutationObserver(() => setIsDark(root.classList.contains("dark")))
    obs.observe(root, { attributes: true, attributeFilter: ["class"] })
    return () => obs.disconnect()
  }, [])

  // 日期 -> 工时 索引（后端 punchHeatmap 按天唯一；重复日期沿用原版首条语义）
  const countByDate = useMemo(() => {
    const map = new Map<string, number>()
    for (const item of data || []) {
      if (!item) continue
      const k = normalizeDateKey(item.date)
      if (!map.has(k)) map.set(k, Number(item.count) || 0)
    }
    return map
  }, [data])

  const dayKey = format(new Date(), "yyyy-MM-dd")
  const weeks = useMemo(() => {
    const [yy, mm, dd] = dayKey.split("-").map(Number)
    const todayLocal = new Date(yy, mm - 1, dd)
    // 后端 SQL 窗口为 CURRENT_DATE - INTERVAL '1 year'，这里对齐为 subYears(today, 1) 保证一条不漏
    const startDate = subYears(todayLocal, 1)
    const start = startOfWeek(startDate, { weekStartsOn: 0 })
    const end = endOfWeek(todayLocal, { weekStartsOn: 0 })
    const totalDays = Math.round((end.getTime() - start.getTime()) / 86400000) + 1
    const weekCount = Math.ceil(totalDays / 7)

    const list: Array<Array<{ date: Date; key: string; inRange: boolean }>> = []
    for (let w = 0; w < weekCount; w++) {
      const col: Array<{ date: Date; key: string; inRange: boolean }> = []
      for (let d = 0; d < 7; d++) {
        const date = addDays(start, w * 7 + d)
        const key = toLocalKey(date)
        const inRange = date.getTime() >= startDate.getTime() && date.getTime() <= todayLocal.getTime()
        col.push({ date, key, inRange })
      }
      list.push(col)
    }
    // 去掉首尾完全落在统计区间外的整列空周（例如跨年后 1 月初的全空未来周）
    while (list.length > 1 && list[list.length - 1].every((d) => !d.inRange)) list.pop()
    while (list.length > 1 && list[0].every((d) => !d.inRange)) list.shift()
    return list
  }, [dayKey])

  const weekCount = weeks.length

  // 自适应格子尺寸：在可用宽度内尽量铺满且不超出
  const layout = useMemo(() => {
    const availW = Math.max(160, (containerW || 420) - DAY_LABEL_W)
    const pitchGuess = availW / weekCount
    const gap = Math.max(1.5, Math.min(3, Math.round(pitchGuess * 0.22 * 2) / 2))
    const cell = Math.min(13, Math.max(4, Math.floor((pitchGuess - gap) * 10) / 10))
    const pitch = cell + gap
    const gridW = weekCount * cell + (weekCount - 1) * gap
    const gridH = 7 * cell + 6 * gap
    const radius = Math.max(2, Math.min(3.5, Math.round(cell * 0.26)))

    // 月份标签：精确锚定到该月首次出现的周列，绝不重复、绝不漏月
    const labels: Array<{ text: string; left: number }> = []
    let lastMonth = -1
    let lastLabelLeft = -Infinity
    const minLabelGap = 30
    for (let w = 0; w < weekCount; w++) {
      const firstInRange = weeks[w].find((d) => d.inRange) || weeks[w][0]
      const m = firstInRange.date.getMonth()
      if (m !== lastMonth) {
        // 最右侧标签不超出网格右边缘，避免撑出内部横向滚动条
        const left = Math.max(0, Math.min(w * pitch, gridW - 26))
        if (left - lastLabelLeft >= minLabelGap) {
          labels.push({ text: `${m + 1}月`, left })
          lastLabelLeft = left
        }
        lastMonth = m
      }
    }

    return { cell, gap, pitch, gridW, gridH, radius, labels }
  }, [containerW, weekCount, weeks])

  // 色阶阈值保持原版完全一致：0 / <=4 / <=8 / <=12 / >12
  const getColor = (count: number) => {
    if (count === 0) return isDark ? "rgba(255, 255, 255, 0.075)" : colors[0]
    if (count <= 4) return colors[1]
    if (count <= 8) return colors[2]
    if (count <= 12) return colors[3]
    return colors[4] || colors[colors.length - 1]
  }

  const handleEnter = (e: React.MouseEvent<HTMLDivElement>, key: string, count: number, dayOfWeek: number) => {
    const outer = outerRef.current
    if (!outer) return
    const cRect = e.currentTarget.getBoundingClientRect()
    const oRect = outer.getBoundingClientRect()
    const centerX = cRect.left - oRect.left + cRect.width / 2
    const clampedX = Math.max(64, Math.min(oRect.width - 64, centerX))
    setHover({ x: clampedX, y: cRect.top - oRect.top - 6, key, count, dayOfWeek })
  }

  return (
    <div ref={outerRef} className="relative w-full min-w-0 max-w-full select-none">
      <div className="flex items-start max-w-full overflow-x-auto overflow-y-hidden">
        {/* 星期标签列：行高与行距和热力图网格完全一致 */}
        <div
          className="flex-shrink-0 grid"
          style={{
            width: 20,
            marginRight: DAY_LABEL_W - 20,
            marginTop: MONTH_HEADER_H,
            gridTemplateRows: `repeat(7, ${layout.cell}px)`,
            rowGap: `${layout.gap}px`,
          }}
        >
          {DAY_LABELS.map((label, index) => (
            <div
              key={index}
              className="flex items-center justify-end text-[10px] leading-none text-gray-500 dark:text-gray-400"
            >
              {SHOWN_DAY_ROWS.has(index) ? label : ""}
            </div>
          ))}
        </div>

        {/* 月份 + 热力图主体 */}
        <div className="flex-shrink-0" style={{ width: `${layout.gridW}px` }}>
          <div className="relative mb-1" style={{ height: `${MONTH_HEADER_H - 4}px`, width: `${layout.gridW}px` }}>
            {layout.labels.map((item) => (
              <span
                key={`${item.text}-${Math.round(item.left)}`}
                className="absolute top-0 text-[11px] leading-4 text-gray-500 dark:text-gray-400 whitespace-nowrap"
                style={{ left: `${item.left}px` }}
              >
                {item.text}
              </span>
            ))}
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateRows: `repeat(7, ${layout.cell}px)`,
              gridAutoColumns: `${layout.cell}px`,
              gridAutoFlow: "column",
              columnGap: `${layout.gap}px`,
              rowGap: `${layout.gap}px`,
              width: `${layout.gridW}px`,
              height: `${layout.gridH}px`,
            }}
          >
            {weeks.flatMap((col, wIndex) =>
              col.map((day, dIndex) => {
                if (!day.inRange) {
                  return (
                    <div
                      key={`${wIndex}-${dIndex}`}
                      style={{ width: `${layout.cell}px`, height: `${layout.cell}px` }}
                    />
                  )
                }
                const count = countByDate.get(day.key) ?? 0
                const isHovered = hover?.key === day.key
                return (
                  <div
                    key={day.key}
                    aria-label={`${day.key}: ${count}${unit}`}
                    onMouseEnter={(e) => handleEnter(e, day.key, count, dIndex)}
                    onMouseLeave={() => setHover(null)}
                    className="transition-transform duration-100"
                    style={{
                      width: `${layout.cell}px`,
                      height: `${layout.cell}px`,
                      borderRadius: `${layout.radius}px`,
                      backgroundColor: getColor(count),
                      boxShadow: isHovered
                        ? "0 0 0 1.5px rgba(0, 122, 255, 0.65)"
                        : "inset 0 0 0 0.5px rgba(0, 0, 0, 0.04)",
                      transform: isHovered ? "scale(1.25)" : undefined,
                    }}
                  />
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* 悬浮玻璃提示卡 */}
      {hover && (
        <div
          className="pointer-events-none absolute z-30 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs shadow-lg backdrop-blur-md bg-gray-900/90 text-white dark:bg-white/95 dark:text-gray-900"
          style={{
            left: `${hover.x}px`,
            top: `${hover.y}px`,
            transform: "translate(-50%, -100%)",
          }}
        >
          <div className="font-medium tabular-nums">{hover.key} <span className="opacity-70 font-normal">{WEEKDAY_NAMES[hover.dayOfWeek]}</span></div>
          <div className="mt-0.5 tabular-nums">
            {unit === "小时" ? (
              <>工时：<span className="font-semibold">{Math.round(hover.count * 100) / 100}</span> 小时</>
            ) : (
              <><span className="font-semibold">{Math.round(hover.count * 100) / 100}</span> {unit}</>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export { GitHubCalendar }
