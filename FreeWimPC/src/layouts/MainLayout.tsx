import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { motion, AnimatePresence, useMotionValue } from 'framer-motion'
import {
  LayoutDashboard,
  Clock,
  BarChart3,
  ClipboardList,
  Calendar,
  MapPin,
  Timer,
  Menu,
  X,
  Sun,
  Moon,
  Utensils,
  PieChart,
  TestTube,
  ClipboardCheck,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const menuItems = [
  { id: 'attendance-dashboard', label: '考勤数据总览', icon: LayoutDashboard, path: '/' },
  { id: 'work-hours', label: '工时排行榜', icon: Timer, path: '/work-hours' },
  { id: 'dayreport-dashboard', label: '工作报告统计', icon: BarChart3, path: '/dayreport' },
  { id: 'overtime-apply', label: '加班申请查询', icon: Clock, path: '/overtime' },
  { id: 'leave-apply', label: '调休申请查询', icon: ClipboardList, path: '/leave' },
  { id: 'leave-stat', label: '请假统计', icon: PieChart, path: '/leave-stat' },
  { id: 'week-overtime', label: '周末加班统计', icon: Calendar, path: '/week-overtime' },
  { id: 'zhengzhou-punch-card', label: '郑州打卡查询', icon: MapPin, path: '/punch-card' },
  { id: 'meal-subsidy', label: '餐补查询', icon: Utensils, path: '/meal-subsidy' },
  { id: 'zentao-task-test', label: '工单提测', icon: TestTube, path: '/zentao-task-test' },
  { id: 'zentao-overtime-apply', label: '禅道加班申请', icon: ClipboardCheck, path: '/zentao-overtime-apply' },
]

function isItemActive(pathname: string, itemPath: string) {
  if (itemPath === '/') return pathname === '/' || pathname === '/dashboard'
  return pathname === itemPath || pathname.startsWith(itemPath + '/')
}

function getInitialDark() {
  try {
    const saved = localStorage.getItem('freewim-pc-theme')
    if (saved === 'dark') return true
    if (saved === 'light') return false
  } catch { /* ignore */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
}

interface SidebarProps {
  isOpen: boolean
  onClose: () => void
  isDark: boolean
}

function Sidebar({ isOpen, onClose, isDark }: SidebarProps) {
  const dragX = useMotionValue(0)
  const location = useLocation()

  const handleDragEnd = (_: unknown, info: { offset: { x: number } }) => {
    if (info.offset.x < -100) {
      onClose()
    }
    dragX.set(0)
  }

  const menuVariants = {
    closed: {
      x: '-120%',
      transition: { type: 'spring', stiffness: 320, damping: 32, mass: 0.85 },
    },
    open: {
      x: 0,
      transition: { type: 'spring', stiffness: 280, damping: 28, mass: 0.9 },
    },
  }

  const itemVariants = {
    closed: { x: -24, opacity: 0 },
    open: (i: number) => ({
      x: 0,
      opacity: 1,
      transition: {
        delay: 0.05 + i * 0.03,
        type: 'spring',
        stiffness: 300,
        damping: 26,
      },
    }),
  }

  const overlayVariants = {
    closed: { opacity: 0, transition: { duration: 0.25 } },
    open: { opacity: 1, transition: { duration: 0.3 } },
  }

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            variants={overlayVariants}
            initial="closed"
            animate="open"
            exit="closed"
            onClick={onClose}
            className="fixed inset-0 bg-black/25 backdrop-blur-[6px] z-40"
          />
        )}
      </AnimatePresence>

      <motion.nav
        variants={menuVariants}
        initial="closed"
        animate={isOpen ? 'open' : 'closed'}
        drag="x"
        dragConstraints={{ left: -320, right: 0 }}
        dragElastic={0.18}
        onDragEnd={handleDragEnd}
        style={{ x: dragX }}
        className="lg-drawer fixed top-3 bottom-3 left-3 h-[calc(100dvh-24px)] w-80 max-w-[86vw] z-50 rounded-[28px] flex flex-col overflow-hidden"
      >
        <motion.button
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.08 }}
          whileHover={{ scale: 1.06 }}
          whileTap={{ scale: 0.9 }}
          onClick={onClose}
          aria-label="关闭导航"
          className={cn(
            'absolute top-4 right-4 z-10 p-2 rounded-full transition-colors backdrop-blur-md',
            isDark ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-white/70 text-gray-700 hover:bg-white'
          )}
        >
          <X size={18} />
        </motion.button>

        <div className="px-5 pt-7 pb-4 flex-shrink-0">
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.05, type: 'spring', stiffness: 260, damping: 24 }}
          >
            <div className="flex items-center gap-2.5">
              <img
                src="/homelogo.png"
                alt="FreeWim"
                className="w-10 h-10 rounded-xl object-contain bg-[#0B0F18] p-0.5 shadow-sm"
              />
              <div>
                <h2 className={cn('text-lg font-bold tracking-tight leading-tight', isDark ? 'text-white' : 'text-gray-900')}>
                  FreeWim
                </h2>
                <p className={cn('text-xs', isDark ? 'text-gray-400' : 'text-gray-500')}>Navigation</p>
              </div>
            </div>
          </motion.div>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 pb-5">
          <ul className="space-y-1">
            {menuItems.map((item, i) => {
              const active = isItemActive(location.pathname, item.path)
              return (
                <motion.li
                  key={item.id}
                  custom={i}
                  variants={itemVariants}
                  initial="closed"
                  animate={isOpen ? 'open' : 'closed'}
                >
                  <Link
                    to={item.path}
                    onClick={onClose}
                    className={cn(
                      'flex items-center gap-3 px-3 py-2.5 rounded-2xl transition-all duration-200 group',
                      active
                        ? 'bg-primary/12 text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] font-semibold'
                        : isDark
                          ? 'hover:bg-white/8 text-gray-200'
                          : 'hover:bg-white/65 text-gray-700'
                    )}
                  >
                    <motion.div
                      whileHover={{ scale: 1.08 }}
                      whileTap={{ scale: 0.92 }}
                      className={cn(
                        'p-1.5 rounded-xl transition-all duration-200',
                        active
                          ? 'bg-primary text-white shadow-[0_4px_12px_rgba(0,122,255,0.28),inset_0_1px_0_rgba(255,255,255,0.35)]'
                          : isDark
                            ? 'bg-white/10 text-gray-300 group-hover:text-primary'
                            : 'bg-white/75 text-gray-600 group-hover:text-primary'
                      )}
                    >
                      <item.icon size={18} />
                    </motion.div>
                    <span className="text-sm font-medium tracking-tight">{item.label}</span>
                    {active && <span className="ml-auto w-1.5 h-1.5 rounded-full bg-primary" />}
                  </Link>
                </motion.li>
              )
            })}
          </ul>
        </div>
      </motion.nav>
    </>
  )
}

interface MainLayoutProps {
  children: React.ReactNode
}

export function MainLayout({ children }: MainLayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [isDark, setIsDark] = useState(getInitialDark)
  const location = useLocation()

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark)
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
    try { localStorage.setItem('freewim-pc-theme', isDark ? 'dark' : 'light') } catch { /* ignore */ }
  }, [isDark])

  const currentLabel =
    menuItems.find((m) => isItemActive(location.pathname, m.path))?.label || '考勤数据总览'

  const toggleDarkMode = () => {
    setIsDark(!isDark)
  }

  return (
    <div className="relative w-full min-h-screen transition-colors duration-300 text-foreground">
      {/* Orthogonal Grid Background (kept from original, softened over ambient wash) */}
      <div className="fixed inset-0 pointer-events-none z-0 opacity-70">
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke={isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,35,80,0.045)'}
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
      </div>

      {/* Floating Liquid Glass Header Capsule */}
      <div className="sticky top-3 z-30 px-4 md:px-6 pointer-events-none">
        <header className="lg-bar lg-glass pointer-events-auto mx-auto max-w-[1600px] rounded-[22px] px-4 md:px-5 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-3.5 min-w-0">
            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.9 }}
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label="打开导航菜单"
              className={cn(
                'p-2.5 rounded-full transition-all border border-white/30 shadow-sm backdrop-blur-md flex-shrink-0',
                isDark
                  ? 'bg-white/10 text-white hover:bg-white/15'
                  : 'bg-white/75 text-gray-800 hover:bg-white'
              )}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </motion.button>

            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 24 }}
              className="flex items-center gap-3 min-w-0"
            >
              <img src="/homelogo.png" alt="FreeWim" className="w-8 h-8 rounded-lg object-contain bg-[#0B0F18] p-0.5 flex-shrink-0" />
              <h1 className={cn('text-xl md:text-2xl font-bold tracking-tight truncate', isDark ? 'text-white' : 'text-gray-900')}>
                FreeWim
              </h1>
              <span className={cn('hidden sm:inline-block text-sm truncate border-l pl-3', isDark ? 'text-gray-400 border-white/10' : 'text-gray-500 border-black/10')}>
                {currentLabel}
              </span>
            </motion.div>
          </div>

          <motion.button
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.92 }}
            onClick={toggleDarkMode}
            aria-label="切换深浅色主题"
            className={cn(
              'p-2.5 rounded-full transition-all border border-white/30 shadow-sm backdrop-blur-md flex-shrink-0',
              isDark
                ? 'bg-white/10 text-yellow-300 hover:bg-white/15'
                : 'bg-white/75 text-gray-800 hover:bg-white'
            )}
          >
            {isDark ? <Sun size={20} /> : <Moon size={20} />}
          </motion.button>
        </header>
      </div>

      {/* Sidebar */}
      <Sidebar isOpen={menuOpen} onClose={() => setMenuOpen(false)} isDark={isDark} />

      {/* Main Content */}
      <main className="relative z-10 px-4 md:px-6 py-5 pb-12 mx-auto max-w-[1600px]">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-2xl bg-transparent text-foreground"
        >
          {children}
        </motion.div>
      </main>
    </div>
  )
}
