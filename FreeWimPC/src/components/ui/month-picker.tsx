import { useState } from "react";
import { isSameMonth } from "date-fns";

interface MonthPickerProps {
  value: Date | undefined;
  onChange: (date: Date | undefined) => void;
}

export function MonthPicker({ value, onChange }: MonthPickerProps) {
  const [currentYear, setCurrentYear] = useState(() => {
    return value ? value.getFullYear() : new Date().getFullYear();
  });

  const months = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  return (
    <div className="bg-background border rounded-lg shadow-lg p-3 w-[280px]">
      {/* 头部：年份导航 */}
      <div className="flex items-center justify-between mb-3 pb-2 border-b">
        <button
          onClick={() => setCurrentYear(currentYear - 1)}
          className="p-1 hover:bg-muted rounded"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M10 12L6 8L10 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <span className="font-medium">{currentYear}年</span>
        <button
          onClick={() => setCurrentYear(currentYear + 1)}
          className="p-1 hover:bg-muted rounded"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M6 4L10 8L6 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      </div>

      {/* 按年份显示月份 */}
      <div className="max-h-[240px] overflow-y-auto">
        <div className="grid grid-cols-4 gap-1">
          {months.map(m => {
            const d = new Date(currentYear, m - 1, 1);
            const isSelected = value && isSameMonth(d, value);
            return (
              <button
                key={m}
                onClick={() => onChange(d)}
                className={`px-2 py-1.5 text-sm rounded hover:bg-muted ${
                  isSelected ? "bg-primary text-primary-foreground" : ""
                }`}
              >
                {m}月
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}