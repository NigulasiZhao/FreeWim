import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { FeedbackHost, toast } from './components/ui/feedback'
import { enableLiquidGlassSheen } from './lib/liquid-glass'
import './index.css'

enableLiquidGlassSheen()

// Friendly non-blocking hint when LanDemoReadOnly blocks a remote visitor's write/admin request.
if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
  const rawFetch = window.fetch.bind(window)
  let lastToastAt = 0
  window.fetch = async (...args: Parameters<typeof fetch>) => {
    const res = await rawFetch(...args)
    if (res && res.headers && res.headers.get('x-lan-readonly') === '1') {
      let body: Record<string, unknown> = {}
      try { body = await res.clone().json() } catch { /* ignore */ }
      const msg = (body && typeof body.message === 'string' && body.message) || '局域网演示模式：访客为只读权限'
      const now = Date.now()
      if (now - lastToastAt > 1500) {
        lastToastAt = now
        toast.info(msg)
      }
      const merged = Object.assign({ rowsCount: 0 }, body, { message: msg, success: false, flag: false })
      return new Response(JSON.stringify(merged), {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Lan-Readonly': '1' },
      })
    }
    return res
  }
}

// Fix production route: /dashboard and /views/dashboard both serve this SPA,
// and BrowserRouter routes are rooted at '/'.
const basename = window.location.pathname.startsWith('/views/dashboard')
  ? '/views/dashboard'
  : undefined

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter basename={basename}>
      <App />
      <FeedbackHost />
    </BrowserRouter>
  </React.StrictMode>,
)
