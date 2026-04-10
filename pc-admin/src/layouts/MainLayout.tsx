import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence, useMotionValue, useTransform } from 'framer-motion'
import {
  LayoutDashboard,
  Clock,
  BarChart3,
  ClipboardList,
  AlertTriangle,
  Calendar,
  Users,
  MapPin,
  Timer,
  Menu,
  X,
  ChevronLeft,
  Sun,
  Moon,
  Utensils,
} from 'lucide-react'
import { cn } from '@/lib/utils'

const menuItems = [
  { id: 'attendance-dashboard', label: '考勤数据总览', icon: LayoutDashboard, path: '/' },
  { id: 'work-hours', label: '工时排行榜', icon: Timer, path: '/work-hours' },
  { id: 'dayreport-dashboard', label: '工作报告统计', icon: BarChart3, path: '/dayreport' },
  { id: 'overtime-apply', label: '加班申请查询', icon: Clock, path: '/overtime' },
  { id: 'leave-apply', label: '调休申请查询', icon: ClipboardList, path: '/leave' },
  { id: 'attendance-abnormal', label: '考勤异常汇总', icon: AlertTriangle, path: '/abnormal' },
  { id: 'week-overtime', label: '周末加班统计', icon: Calendar, path: '/week-overtime' },
  { id: 'yinuo', label: '使用情况汇总', icon: Users, path: '/yinuo' },
  { id: 'zhengzhou-punch-card', label: '郑州打卡查询', icon: MapPin, path: '/punch-card' },
  { id: 'pmis-work-time', label: 'PMIS工时', icon: Timer, path: '/pmis-work-time' },
  { id: 'meal-subsidy', label: '餐补查询', icon: Utensils, path: '/meal-subsidy' },
]

interface SidebarProps {
  isOpen: boolean
  onClose: () => void
  isDark: boolean
}

function Sidebar({ isOpen, onClose, isDark }: SidebarProps) {
  const dragX = useMotionValue(0)
  const dragOpacity = useTransform(dragX, [-200, 0], [0, 1])

  const handleDragEnd = (_: unknown, info: { offset: { x: number } }) => {
    if (info.offset.x < -100) {
      onClose()
    }
    dragX.set(0)
  }

  const menuVariants = {
    closed: {
      x: '-100%',
      transition: {
        type: 'spring',
        stiffness: 200,
        damping: 30,
        mass: 0.8,
      },
    },
    open: {
      x: 0,
      transition: {
        type: 'spring',
        stiffness: 200,
        damping: 30,
        mass: 0.8,
      },
    },
  }

  const itemVariants = {
    closed: { x: -50, opacity: 0 },
    open: (i: number) => ({
      x: 0,
      opacity: 1,
      transition: {
        delay: 0.1 + i * 0.08,
        type: 'spring',
        stiffness: 250,
        damping: 25,
      },
    }),
  }

  const overlayVariants = {
    closed: {
      opacity: 0,
      transition: {
        duration: 0.3,
      },
    },
    open: {
      opacity: 1,
      transition: {
        duration: 0.4,
      },
    },
  }

  return (
    <>
      {/* Overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            variants={overlayVariants}
            initial="closed"
            animate="open"
            exit="closed"
            onClick={onClose}
            className="fixed inset-0 bg-black/50 z-40"
          />
        )}
      </AnimatePresence>

      {/* Side Menu */}
      <motion.nav
        variants={menuVariants}
        initial="closed"
        animate={isOpen ? 'open' : 'closed'}
        drag="x"
        dragConstraints={{ left: -320, right: 0 }}
        dragElastic={0.2}
        onDragEnd={handleDragEnd}
        style={{ x: dragX }}
        className={cn(
          'fixed top-0 left-0 h-full w-80 z-50 shadow-2xl',
          isDark ? 'bg-gray-800' : 'bg-white'
        )}
      >
        {/* Close Button */}
        <motion.button
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          whileHover={{ scale: 1.1, rotate: 90 }}
          whileTap={{ scale: 0.9 }}
          onClick={onClose}
          className={cn(
            'absolute top-6 right-6 p-2 rounded-full transition-colors',
            isDark
              ? 'bg-gray-700 text-white hover:bg-gray-600'
              : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
          )}
        >
          <X size={24} />
        </motion.button>

        {/* Drag Indicator */}
        <motion.div
          style={{ opacity: dragOpacity }}
          className="absolute top-1/2 right-4 -translate-y-1/2 pointer-events-none"
        >
          <ChevronLeft
            size={32}
            className={isDark ? 'text-gray-600' : 'text-gray-400'}
          />
        </motion.div>

        <div className="p-6 pt-16">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15, type: 'spring', stiffness: 200 }}
            className="mb-8"
          >
            <h2
              className={cn(
                'text-xl font-bold',
                isDark ? 'text-white' : 'text-gray-900'
              )}
            >
              Navigation
            </h2>
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: 60 }}
              transition={{ delay: 0.3, duration: 0.6, ease: 'easeOut' }}
              className={cn(
                'h-1 mt-2 rounded',
                isDark ? 'bg-blue-500' : 'bg-blue-600'
              )}
            />
          </motion.div>

          <ul className="space-y-1">
            {menuItems.map((item, i) => (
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
                    'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-all',
                    isDark
                      ? 'hover:bg-gray-700 text-gray-200'
                      : 'hover:bg-gray-100 text-gray-800',
                    'group'
                  )}
                >
                  <motion.div
                    whileHover={{ scale: 1.1, rotate: 5 }}
                    whileTap={{ scale: 0.95 }}
                    className={cn(
                      'p-1.5 rounded-md',
                      isDark ? 'bg-gray-700' : 'bg-gray-100',
                      'group-hover:bg-blue-500 group-hover:text-white transition-all duration-200'
                    )}
                  >
                    <item.icon size={18} />
                  </motion.div>
                  <span className="text-sm font-medium">{item.label}</span>
                </Link>
              </motion.li>
            ))}
          </ul>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7, duration: 0.5 }}
            className={cn(
              'absolute bottom-6 left-6 right-6 p-3 rounded-lg',
              isDark ? 'bg-gray-700' : 'bg-gray-100'
            )}
          >
            <p
              className={cn(
                'text-xs',
                isDark ? 'text-gray-300' : 'text-gray-600'
              )}
            >
              💡 Drag left to close
            </p>
          </motion.div>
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
  const [isDark, setIsDark] = useState(false)

  const toggleDarkMode = () => {
    setIsDark(!isDark)
    document.documentElement.classList.toggle('dark')
  }

  return (
    <div
      className={cn(
        'w-full min-h-screen transition-colors duration-300',
        isDark ? 'bg-gray-900' : 'bg-gray-50'
      )}
    >
      {/* Orthogonal Grid Background */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <svg width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern
              id="grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke={isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'}
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)" />
        </svg>
      </div>

      {/* Header */}
      <header
        className={cn(
          'relative z-30 px-6 py-4 flex items-center justify-between',
          isDark ? 'bg-gray-800/80' : 'bg-white/80',
          'backdrop-blur-sm shadow-sm'
        )}
      >
        <div className="flex items-center gap-4">
          <motion.button
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setMenuOpen(!menuOpen)}
            className={cn(
              'p-2 rounded-lg transition-colors shadow-lg',
              isDark
                ? 'bg-gray-700 text-white hover:bg-gray-600'
                : 'bg-white text-gray-900 hover:bg-gray-100'
            )}
          >
            {menuOpen ? <X size={24} /> : <Menu size={24} />}
          </motion.button>

          <motion.h1
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              'text-2xl font-bold',
              isDark ? 'text-white' : 'text-gray-900'
            )}
          >
            FreeWim
          </motion.h1>
        </div>

        <motion.button
          whileHover={{ scale: 1.1, rotate: 180 }}
          whileTap={{ scale: 0.95 }}
          onClick={toggleDarkMode}
          className={cn(
            'p-2 rounded-lg transition-colors shadow-lg',
            isDark
              ? 'bg-gray-700 text-yellow-400 hover:bg-gray-600'
              : 'bg-white text-gray-900 hover:bg-gray-100'
          )}
        >
          {isDark ? <Sun size={24} /> : <Moon size={24} />}
        </motion.button>
      </header>

      {/* Sidebar */}
      <Sidebar isOpen={menuOpen} onClose={() => setMenuOpen(false)} isDark={isDark} />

      {/* Main Content */}
      <main className="relative z-10 px-6 py-6">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className={cn(
            'rounded-2xl',
            isDark ? 'bg-gray-800 text-white' : 'bg-transparent text-gray-900'
          )}
        >
          {children}
        </motion.div>
      </main>
    </div>
  )
}
