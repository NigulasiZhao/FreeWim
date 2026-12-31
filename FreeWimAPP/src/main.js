import { mount } from 'svelte';
import App from './App.svelte';
import './lib/styles/apple-skin.css';
import { initTheme } from './lib/theme.svelte.js';
import { enableLiquidGlassSheen } from './lib/motion/liquidGlass.js';

initTheme();
enableLiquidGlassSheen();

// Friendly hint when LanDemoReadOnly rejects a LAN visitor's write/admin request.
let lastToastAt = 0;
if (typeof window !== 'undefined' && typeof window.fetch === 'function') {
  const rawFetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const res = await rawFetch(...args);
    if (res && res.headers && res.headers.get('x-lan-readonly') === '1') {
      let body = {};
      try { body = await res.clone().json(); } catch (_) {}
      const msg = (body && body.message) || '局域网演示模式：访客为只读权限';
      const now = Date.now();
      if (now - lastToastAt > 1600) { lastToastAt = now; showDemoToast(msg); }
      const merged = Object.assign({ rowsCount: 0 }, body, { message: msg, success: false, flag: false });
      return new Response(JSON.stringify(merged), {
        status: 403,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-Lan-Readonly': '1' }
      });
    }
    return res;
  };
}

function showDemoToast(text) {
  if (typeof document === 'undefined') return;
  const el = document.createElement('div');
  el.textContent = text;
  Object.assign(el.style, {
    position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 14px)', left: '50%',
    transform: 'translateX(-50%)', maxWidth: '86vw', padding: '10px 16px', borderRadius: '14px',
    background: 'rgba(28,28,30,0.92)', color: '#FFFFFF', fontSize: '13px', lineHeight: '1.4',
    fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif',
    boxShadow: '0 8px 24px rgba(0,0,0,0.22)', backdropFilter: 'blur(16px)', WebkitBackdropFilter: 'blur(16px)',
    zIndex: '99999', pointerEvents: 'none', textAlign: 'center', transition: 'opacity 0.3s ease'
  });
  document.body.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; }, 2600);
  setTimeout(() => { el.remove(); }, 3000);
}

function initPwaInstallEntry() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) return;
  try { if (sessionStorage.getItem('fw-pwa-pill-hide') === '1') return; } catch (_) {}

  let deferredPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredPrompt = e; });

  const iconUrl = '/views/overtime_leave_query/icons/icon-192.png';
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.id = 'fw-pwa-install-pill';
  pill.setAttribute('aria-label', '安装 FreeWim App');
  Object.assign(pill.style, {
    position: 'fixed', right: '14px', bottom: 'calc(92px + env(safe-area-inset-bottom, 0px))',
    zIndex: '95', display: 'flex', alignItems: 'center', gap: '6px',
    padding: '7px 10px 7px 8px', borderRadius: '999px', border: '0.5px solid rgba(255,255,255,0.4)',
    background: 'var(--lg-pill-bg, rgba(255,255,255,0.82))', backdropFilter: 'blur(20px) saturate(180%)',
    WebkitBackdropFilter: 'blur(20px) saturate(180%)', boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
    color: 'var(--a-tint, #007AFF)', fontSize: '12px', fontWeight: '600', cursor: 'pointer'
  });

  const iconImg = document.createElement('img');
  iconImg.src = iconUrl;
  iconImg.alt = '';
  Object.assign(iconImg.style, { width: '22px', height: '22px', borderRadius: '6px' });
  const label = document.createElement('span');
  label.textContent = 'PWA 安装';
  const closeBtn = document.createElement('span');
  closeBtn.textContent = '×';
  closeBtn.setAttribute('data-close', '1');
  Object.assign(closeBtn.style, { color: '#8E8E93', fontSize: '14px', padding: '0 2px' });
  pill.append(iconImg, label, closeBtn);

  pill.addEventListener('pointerdown', () => { pill.style.transform = 'scale(0.94)'; });
  pill.addEventListener('pointerup', () => { pill.style.transform = 'scale(1)'; });

  function openGuide() {
    if (document.getElementById('fw-pwa-guide')) return;
    const ua = navigator.userAgent || '';
    const isIOS = /iP(hone|od|ad)/.test(ua) || (/Macintosh/.test(ua) && 'ontouchend' in document);
    const isAndroid = /Android/i.test(ua);
    const isLanHttp = location.protocol === 'http:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1';

    const steps = isIOS
      ? ['点 Safari 底部的「分享」按钮（方框向上箭头）', '在菜单里选「添加到主屏幕」', '桌面出现原版 Logo 图标，点开就是全屏独立 App']
      : isAndroid
        ? ['点浏览器右上角菜单（⋮）', '选择「安装应用」或「添加到主屏幕」']
        : ['点浏览器地址栏最右侧的「安装」图标（带向下箭头的方框）', '或点浏览器右上角菜单 →「应用」→「安装 FreeWim」', '安装后桌面与开始菜单会出现 FreeWim，独立窗口运行'];

    const overlay = document.createElement('div');
    overlay.id = 'fw-pwa-guide';
    Object.assign(overlay.style, {
      position: 'fixed', inset: '0', zIndex: '2000', display: 'flex', alignItems: 'flex-end',
      justifyContent: 'center', padding: '20px 20px calc(100px + env(safe-area-inset-bottom, 0px))',
      background: 'rgba(0,0,0,0.22)', backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)'
    });

    const card = document.createElement('div');
    Object.assign(card.style, {
      maxWidth: '370px', width: '100%', borderRadius: '22px', padding: '18px',
      background: 'var(--lg-sheet-bg, rgba(255,255,255,0.95))', backdropFilter: 'blur(28px)',
      WebkitBackdropFilter: 'blur(28px)', boxShadow: '0 18px 48px rgba(0,0,0,0.2)', color: 'var(--a-label, #1C1C1E)'
    });

    const title = document.createElement('div');
    title.textContent = '把 FreeWim 安装到桌面';
    Object.assign(title.style, { fontSize: '16px', fontWeight: '700', marginBottom: '8px' });

    const list = document.createElement('div');
    list.style.cssText = 'font-size:13px;line-height:1.8;color:var(--a-label-2,#3C3C43);';
    steps.forEach((s, i) => {
      const row = document.createElement('div');
      row.textContent = (i + 1) + '. ' + s;
      list.appendChild(row);
    });

    card.append(title, list);

    if (isLanHttp) {
      const note = document.createElement('div');
      note.textContent = '注意：当前是局域网 HTTP 地址，浏览器限制非 HTTPS 不能离线安装完整 PWA。在自己电脑上用 http://localhost:5299/app 打开可立即完整安装；iPhone 仍可用「分享 → 添加到主屏幕」全屏运行。';
      note.style.cssText = 'margin-top:10px;padding:9px 10px;border-radius:10px;background:rgba(255,149,0,0.13);color:#B85C00;font-size:12px;line-height:1.5;';
      card.appendChild(note);
    }

    const ok = document.createElement('button');
    ok.type = 'button';
    ok.textContent = '知道了';
    ok.style.cssText = 'margin-top:14px;width:100%;height:38px;border:none;border-radius:12px;background:var(--a-tint,#007AFF);color:#fff;font-size:14px;font-weight:600;cursor:pointer;';
    ok.addEventListener('click', () => overlay.remove());
    card.appendChild(ok);
    overlay.appendChild(card);
    overlay.addEventListener('click', (ev) => { if (ev.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
  }

  pill.addEventListener('click', async (e) => {
    if (e.target && e.target.closest('[data-close]')) {
      e.stopPropagation();
      try { sessionStorage.setItem('fw-pwa-pill-hide', '1'); } catch (_) {}
      pill.remove();
      return;
    }
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        if (choice && choice.outcome === 'accepted') pill.remove();
        return;
      } catch (_) { deferredPrompt = null; }
    }
    openGuide();
  });

  window.addEventListener('appinstalled', () => pill.remove());
  const mountPill = () => { if (!document.getElementById('fw-pwa-install-pill')) document.body.appendChild(pill); };
  if (document.body) mountPill();
  else document.addEventListener('DOMContentLoaded', mountPill, { once: true });
}

initPwaInstallEntry();

const app = mount(App, { target: document.getElementById('app') });

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' })
      .catch((err) => console.warn('[PWA] SW registration failed:', err));
  });
}

export default app;
