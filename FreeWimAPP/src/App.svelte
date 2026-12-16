<script>
  import OvertimeLeavePage from './lib/pages/OvertimeLeavePage.svelte';
  import WorkHoursPage from './lib/pages/WorkHoursPage.svelte';
  import ZentaoApplyPage from './lib/pages/ZentaoApplyPage.svelte';
  import ProfilePage from './lib/pages/ProfilePage.svelte';
  import PunchCardPage from './lib/pages/PunchCardPage.svelte';
  import DashboardPage from './lib/pages/DashboardPage.svelte';

  let activeTab = $state('dash'); // 'dash' | 'punch' | 'ot' | 'hours' | 'report' | 'me'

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
  <nav class="tab-bar">
    {#each tabs as tab}
      <button
        class="tab-item"
        class:active={activeTab === tab.id}
        onclick={() => (activeTab = tab.id)}
      >
        <span class="tab-icon">{@html tab.icon}</span>
        <span class="tab-label">{tab.label}</span>
      </button>
    {/each}
  </nav>
</div>

<style>
  :global(*) {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }

  :global(html), :global(body) {
    height: 100%;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    background: #F8FAFC;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  .app-shell {
    display: flex;
    flex-direction: column;
    height: 100vh;
    height: 100dvh;
    background: #F8FAFC;
    overflow: hidden;
  }

  .page-content {
    flex: 1;
    overflow: hidden;
    display: flex;
    flex-direction: column;
  }

  /* Bottom Tab Bar */
  .tab-bar {
    display: flex;
    background: rgba(255, 255, 255, 0.92);
    backdrop-filter: blur(20px);
    -webkit-backdrop-filter: blur(20px);
    padding: 6px 8px;
    padding-bottom: calc(6px + env(safe-area-inset-bottom, 0));
    flex-shrink: 0;
    z-index: 100;
    position: relative;
  }

  .tab-bar::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 1px;
    background: linear-gradient(90deg, transparent, rgba(99, 102, 241, 0.15), transparent);
  }

  .tab-item {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    padding: 5px 2px;
    border: none;
    background: transparent;
    color: #94A3B8;
    cursor: pointer;
    transition: all 0.2s ease;
    -webkit-tap-highlight-color: transparent;
    min-height: 48px;
    border-radius: 10px;
    position: relative;
  }

  .tab-item:hover {
    color: #818CF8;
  }

  .tab-item.active {
    color: #6366F1;
    background: linear-gradient(135deg, rgba(99, 102, 241, 0.1), rgba(139, 92, 246, 0.06));
    box-shadow: 0 3px 10px rgba(99, 102, 241, 0.12);
  }

  .tab-icon {
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.2s ease;
  }

  .tab-item.active .tab-icon {
    transform: scale(1.1);
    filter: drop-shadow(0 1px 3px rgba(99, 102, 241, 0.25));
  }

  .tab-label {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.2px;
    transition: all 0.2s ease;
  }

  .tab-item.active .tab-label {
    color: #6366F1;
    font-weight: 700;
  }
</style>
