// Theme management: light / dark / system (跟随系统)
import { browser } from './env.js';

const STORAGE_KEY = 'freewim-theme-mode';

function getInitialMode() {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('theme');
    if (fromUrl === 'light' || fromUrl === 'dark' || fromUrl === 'system') return fromUrl;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
  } catch {}
  return 'system';
}

export const themeState = $state({
  mode: 'system',
  resolved: 'light'
});

let media = null;

function resolve(mode) {
  if (mode === 'light' || mode === 'dark') return mode;
  return media?.matches ? 'dark' : 'light';
}

function applyTheme() {
  themeState.resolved = resolve(themeState.mode);
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = themeState.resolved;
  root.style.colorScheme = themeState.resolved;
  const meta = document.querySelector('meta[name="theme-color"]:not([media])') || document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', themeState.resolved === 'dark' ? '#000000' : '#F2F2F7');
  window.dispatchEvent(new CustomEvent('freewim-theme-changed', { detail: themeState.resolved }));
}

export function initTheme() {
  if (typeof window === 'undefined') return;
  media = window.matchMedia('(prefers-color-scheme: dark)');
  themeState.mode = getInitialMode();
  applyTheme();
  const onChange = () => { if (themeState.mode === 'system') applyTheme(); };
  media.addEventListener('change', onChange);
  return () => media?.removeEventListener('change', onChange);
}

export function setThemeMode(mode) {
  themeState.mode = mode;
  try { localStorage.setItem(STORAGE_KEY, mode); } catch {}
  applyTheme();
}

export function cycleThemeMode() {
  const order = ['system', 'light', 'dark'];
  const next = order[(order.indexOf(themeState.mode) + 1) % order.length];
  setThemeMode(next);
  return next;
}
