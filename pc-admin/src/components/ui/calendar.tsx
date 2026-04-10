import {
  addDays,
  addMonths,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  isWithinInterval,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { useEffect, useRef, useState } from "react";
import { useClickOutside } from "@/components/ui/use-click-outside";
import clsx from "clsx";
import { zhCN } from "date-fns/locale";

const ArrowLeftIcon = () => (
  <svg height="16" strokeLinejoin="round" viewBox="0 0 16 16" width="16">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M10.5 14.0607L9.96966 13.5303L5.14644 8.7071C4.75592 8.31658 4.75592 7.68341 5.14644 7.29289L9.96966 2.46966L10.5 1.93933L11.5607 2.99999L11.0303 3.53032L6.56065 7.99999L11.0303 12.4697L11.5607 13L10.5 14.0607Z"
      className="fill-gray-600 dark:fill-gray-300"
    />
  </svg>
);

const ArrowRightIcon = () => (
  <svg height="16" strokeLinejoin="round" viewBox="0 0 16 16" width="16">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M5.50001 1.93933L6.03034 2.46966L10.8536 7.29288C11.2441 7.68341 11.2441 8.31657 10.8536 8.7071L6.03034 13.5303L5.50001 14.0607L4.43935 13L4.96968 12.4697L9.43935 7.99999L4.96968 3.53032L4.43935 2.99999L5.50001 1.93933Z"
      className="fill-gray-600 dark:fill-gray-300"
    />
  </svg>
);

const CalendarIcon = () => (
  <svg height="16" strokeLinejoin="round" viewBox="0 0 16 16" width="16">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M5.5 0.5V1.25V2H10.5V1.25V0.5H12V1.25V2H14H15.5V3.5V13.5C15.5 14.8807 14.3807 16 13 16H3C1.61929 16 0.5 14.8807 0.5 13.5V3.5V2H2H4V1.25V0.5H5.5ZM2 3.5H14V6H2V3.5ZM2 7.5V13.5C2 14.0523 2.44772 14.5 3 14.5H13C13.5523 14.5 14 14.0523 14 13.5V7.5H2Z"
      className="fill-gray-500 dark:fill-gray-400"
    />
  </svg>
);

const ClearIcon = () => (
  <svg height="16" strokeLinejoin="round" viewBox="0 0 16 16" width="16">
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12.4697 13.5303L13 14.0607L14.0607 13L13.5303 12.4697L9.06065 7.99999L13.5303 3.53032L14.0607 2.99999L13 1.93933L12.4697 2.46966L7.99999 6.93933L3.53032 2.46966L2.99999 1.93933L1.93933 2.99999L2.46966 3.53032L6.93933 7.99999L2.46966 12.4697L1.93933 13L2.99999 14.0607L3.53032 13.5303L7.99999 9.06065L12.4697 13.5303Z"
      className="fill-gray-500 dark:fill-gray-400"
    />
  </svg>
);

export interface RangeValue {
  start: Date | null;
  end: Date | null;
}

interface CalendarProps {
  allowClear?: boolean;
  value: RangeValue | null;
  onChange: (date: RangeValue | null) => void;
  minValue?: Date;
  maxValue?: Date;
}

export function Calendar({
  allowClear = false,
  value,
  onChange,
  minValue,
  maxValue,
}: CalendarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [hoverDate, setHoverDate] = useState<Date | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);

  useClickOutside(calendarRef, () => setIsOpen(false));

  useEffect(() => {
    const handleScroll = () => setIsOpen(false);
    window.addEventListener("scroll", handleScroll, true);
    return () => window.removeEventListener("scroll", handleScroll, true);
  }, []);

  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));
  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));

  const weekDays = ['一', '二', '三', '四', '五', '六', '日'];

  const daysArray: Date[] = [];
  let day = startOfWeek(startOfMonth(currentDate), { weekStartsOn: 1 });
  while (day <= endOfWeek(endOfMonth(currentDate), { weekStartsOn: 1 })) {
    daysArray.push(day);
    day = addDays(day, 1);
  }

  const handleDateClick = (clickedDay: Date) => {
    if (!value?.start || (value.start && value.end)) {
      onChange({ start: startOfDay(clickedDay), end: null });
      setHoverDate(clickedDay);
      setIsSelecting(true);
    } else if (isSelecting) {
      if (clickedDay > value.start) {
        onChange({ ...value, end: endOfDay(clickedDay) });
      } else {
        onChange({ start: startOfDay(clickedDay), end: endOfDay(value.start) });
      }
      setIsSelecting(false);
      setHoverDate(null);
      setIsOpen(false);
    }
  };

  const handleMouseEnter = (day: Date) => {
    if (value?.start && !value.end) {
      setHoverDate(day);
    }
  };

  const formatDateDisplay = (date: Date) => {
    return format(date, 'yyyy-MM-dd', { locale: zhCN });
  };

  const monthName = format(currentDate, 'yyyy年M月', { locale: zhCN });

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={clsx(
          "inline-flex items-center justify-center gap-2 px-3 py-2 text-sm border rounded-lg min-w-[280px]",
          "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600",
          "hover:border-gray-300 dark:hover:border-gray-500",
          "focus:outline-none focus:ring-2 focus:ring-blue-500 dark:focus:ring-blue-400",
          "transition-colors duration-150"
        )}
      >
        <CalendarIcon />
        <span className="text-gray-700 dark:text-gray-200">
          {value?.start && value?.end
            ? `${formatDateDisplay(value.start)} 至 ${formatDateDisplay(value.end)}`
            : value?.start && !value?.end
            ? `${formatDateDisplay(value.start)} - 点击选择结束日期`
            : "选择日期范围"}
        </span>
        {value?.start && value?.end && allowClear && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange(null);
            }}
            className="p-1 hover:bg-gray-100 dark:hover:bg-gray-700 rounded"
          >
            <ClearIcon />
          </button>
        )}
      </button>

      {isOpen && (
        <div
          ref={calendarRef}
          className={clsx(
            "absolute top-full left-0 mt-2 p-4 bg-white dark:bg-gray-800",
            "border border-gray-200 dark:border-gray-600 rounded-xl shadow-lg z-50",
            "font-sans"
          )}
        >
          {/* Header */}
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-sm font-medium text-gray-800 dark:text-gray-100">
              {monthName}
            </h2>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={prevMonth}
                className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                <ArrowLeftIcon />
              </button>
              <button
                type="button"
                onClick={nextMonth}
                className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                <ArrowRightIcon />
              </button>
            </div>
          </div>

          {/* Week days header */}
          <div className="grid grid-cols-7 text-center text-xs text-gray-500 dark:text-gray-400 mb-2">
            {weekDays.map((d, i) => (
              <div key={i} className="py-1">{d}</div>
            ))}
          </div>

          {/* Days grid */}
          <div className="grid grid-cols-7 gap-1">
            {daysArray.map((d, index) => {
              const isStart = value?.start && isSameDay(d, value.start);
              const isEnd = value?.end && isSameDay(d, value.end);
              const currentHover = hoverDate && isSelecting && isSameDay(d, hoverDate);
              const isInRange =
                value?.start &&
                ((value.end && isWithinInterval(d, { start: value.start, end: value.end })) ||
                  (hoverDate && isWithinInterval(d, { start: value.start, end: hoverDate })));
              const isAllowedDate =
                (!minValue || d >= minValue) && (!maxValue || d <= maxValue);
              const isCurrentMonth = isSameMonth(d, currentDate);
              const isTodayDate = isToday(d);

              return (
                <div
                  key={index}
                  className={clsx(
                    "flex items-center justify-center text-sm text-center rounded-lg transition-all",
                    !isCurrentMonth && "text-gray-300 dark:text-gray-600",
                    isCurrentMonth && isAllowedDate && "cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700",
                    !isAllowedDate && "cursor-not-allowed opacity-40"
                  )}
                  onMouseEnter={() => isAllowedDate && isCurrentMonth && handleMouseEnter(d)}
                  onClick={() => isAllowedDate && isCurrentMonth && handleDateClick(d)}
                >
                  <div
                    className={clsx(
                      "w-8 h-8 flex items-center justify-center rounded-lg text-sm font-medium transition-all",
                      (isStart || isEnd || currentHover) && isAllowedDate && "bg-blue-500 text-white",
                      !isStart && !isEnd && !currentHover && isTodayDate && "bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300",
                      !isStart && !isEnd && !currentHover && !isTodayDate && isCurrentMonth && "text-gray-700 dark:text-gray-200",
                      isInRange && !isStart && !isEnd && !currentHover && "bg-blue-50 dark:bg-blue-900/30 rounded-none"
                    )}
                  >
                    {format(d, "d")}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Footer with current month quick select */}
          <div className="mt-4 pt-3 border-t border-gray-200 dark:border-gray-600">
            <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400">
              <span>点击两次选择范围</span>
              <button
                type="button"
                onClick={() => {
                  onChange({ start: startOfDay(new Date()), end: endOfDay(new Date()) });
                  setIsOpen(false);
                }}
                className="hover:text-blue-500 dark:hover:text-blue-400"
              >
                今天
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Calendar;
