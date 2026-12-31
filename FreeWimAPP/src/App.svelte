<script>
  import { onMount } from 'svelte';
  import { createSpring } from './lib/motion/spring.js';
  import OvertimeLeavePage from './lib/pages/OvertimeLeavePage.svelte';
  import WorkHoursPage from './lib/pages/WorkHoursPage.svelte';
  import ZentaoApplyPage from './lib/pages/ZentaoApplyPage.svelte';
  import ProfilePage from './lib/pages/ProfilePage.svelte';
  import PunchCardPage from './lib/pages/PunchCardPage.svelte';
  import DashboardPage from './lib/pages/DashboardPage.svelte';

  const VALID_TABS = ['dash', 'punch', 'ot', 'hours', 'report', 'me'];
  const initialTab = (() => {
    try { const q = new URLSearchParams(window.location.search).get('tab'); if (q && VALID_TABS.includes(q)) return q; } catch {}
    return 'dash';
  })();
  let activeTab = $state(initialTab);
  let barEl = $state(null);
  let thumbEl = $state(null);
  let curW = 0;
  let thumbReady = false;
  const xSpring = createSpring({
    value: 0, response: 0.42, damping: 0.78,
    onUpdate: (x) => renderThumb(x)
  });
  function renderThumb(x) {
    if (!thumbEl || !curW) return;
    const v = xSpring.velocity;
    const stretch = Math.max(-0.12, Math.min(0.18, v / 4800));
    const sx = 1 + stretch;
    const sy = 1 - stretch * 0.4;
    const left = x - (curW * sx) / 2;
    thumbEl.style.width = curW + 'px';
    thumbEl.style.transform = 'translate3d(' + left.toFixed(2) + 'px,0,0) scale(1,' + sy.toFixed(4) + ')';
  }
  function measureThumb(animate) {
    if (!barEl) return;
    const items = barEl.querySelectorAll('.tab-item');
    const idx = tabs.findIndex((t) => t.id === activeTab);
    const el = items[idx];
    if (!el) return;
    curW = Math.max(32, el.offsetWidth - 8);
    const cx = el.offsetLeft + el.offsetWidth / 2;
    if (animate && thumbReady) xSpring.animateTo(cx, { velocity: xSpring.velocity });
    else { xSpring.setImmediate(cx, 0); renderThumb(cx); }
    thumbReady = true;
  }
  $effect(() => { activeTab; measureThumb(true); });
  function setActiveTab(id) {
    activeTab = id;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('tab', id);
      window.history.replaceState(window.history.state, '', url);
    } catch {}
  }
  onMount(() => {
    measureThumb(false);
    const ro = new ResizeObserver(() => measureThumb(false));
    if (barEl) ro.observe(barEl);
    const onSwitch = (e) => { const id = e && e.detail && (e.detail.tab || e.detail); if (VALID_TABS.includes(id)) setActiveTab(id); };
    window.addEventListener('freewim:switch-tab', onSwitch);
    return () => { ro.disconnect(); xSpring.stop(); window.removeEventListener('freewim:switch-tab', onSwitch); };
  });

  const tabs = [
    {
      id: 'dash',
      label: '总览',
      icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`
    },
    {
      id: 'punch',
      label: '打卡',
      icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`
    },
    {
      id: 'ot',
      label: '加班',
      icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`
    },
    {
      id: 'hours',
      label: '工时',
      icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`
    },
    {
      id: 'report',
      label: '工单',
      icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`
    },
    {
      id: 'me',
      label: '调度',
      icon: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>`
    }
  ];
</script>


<div class="app-shell">
  <!-- Page Content -->
  <div class="page-content">
    {#if activeTab === 'dash'}
      <DashboardPage />
    {:else if activeTab === 'punch'}
      <PunchCardPage />
    {:else if activeTab === 'ot'}
      <OvertimeLeavePage />
    {:else if activeTab === 'hours'}
      <WorkHoursPage />
    {:else if activeTab === 'report'}
      <ZentaoApplyPage />
    {:else if activeTab === 'me'}
      <ProfilePage />
    {/if}
  </div>

  <!-- Bottom Tab Bar -->
  <nav class="tab-bar" bind:this={barEl}>
    <div class="lg-tab-thumb" bind:this={thumbEl} aria-hidden="true"></div>
    {#each tabs as tab}
      <button
        class="tab-item"
        class:active={activeTab === tab.id}
        onclick={() => setActiveTab(tab.id)}
      >
        <span class="tab-icon">{@html tab.icon}</span>
        <span class="tab-label">{tab.label}</span>
      </button>
    {/each}
  </nav>
</div>

<style>
  :global(*) { box-sizing: border-box; margin: 0; padding: 0; }
  :global(html), :global(body) { height: 100%; font-family: var(--a-font); background: var(--a-bg); color: var(--a-label); -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; -webkit-tap-highlight-color: transparent; }
  .app-shell { position: relative; display: flex; flex-direction: column; height: 100vh; height: 100dvh; max-width: 960px; margin: 0 auto; background: transparent; overflow: hidden; }
  .page-content { flex: 1; overflow: hidden; display: flex; flex-direction: column; min-height: 0; }
  .tab-bar { position: absolute; left: 14px; right: 14px; bottom: calc(10px + env(safe-area-inset-bottom, 0px)); display: flex; background: var(--a-tabbar-bg); backdrop-filter: var(--lg-blur-thick); -webkit-backdrop-filter: var(--lg-blur-thick); border-radius: 999px; border: 0.5px solid rgba(255,255,255,0.28); box-shadow: var(--lg-shadow-float); padding: 6px; margin: 0; z-index: 100; }
  .lg-tab-thumb { position: absolute; top: 6px; height: calc(100% - 12px); left: 0; border-radius: 999px; background: var(--lg-thumb-bg); backdrop-filter: blur(14px) saturate(180%); -webkit-backdrop-filter: blur(14px) saturate(180%); box-shadow: var(--lg-inner-top), 0 4px 14px rgba(0,122,255,0.15), 0 1px 3px rgba(0,0,0,0.06); border: 0.5px solid rgba(255,255,255,0.45); pointer-events: none; will-change: transform; z-index: 0; }
  .tab-item { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 5px 2px; border: none; background: transparent; color: var(--a-tertiary); cursor: pointer; transition: transform 0.28s var(--a-spring), color 0.2s ease; -webkit-tap-highlight-color: transparent; min-height: 48px; border-radius: 999px; position: relative; z-index: 1; }
  .tab-item:hover { color: var(--a-tint); }
  .tab-item:active { transform: scale(0.93); }
  .tab-item.active { color: var(--a-tint); background: transparent; box-shadow: none; }
  .tab-icon { display: flex; align-items: center; justify-content: center; transition: transform 0.32s var(--a-spring); }
  .tab-item.active .tab-icon { transform: scale(1.08); filter: none; }
  .tab-label { font-size: 10.5px; font-weight: 500; letter-spacing: 0.01em; transition: color 0.2s ease; }
  .tab-item.active .tab-label { color: var(--a-tint); font-weight: 600; }
</style>
