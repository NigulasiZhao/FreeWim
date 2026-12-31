<script>
  import { pullToRefresh } from '../motion/pullToRefresh.js';
  import { themeState, setThemeMode } from '../theme.svelte.js';
  import { untrack } from 'svelte';
  import { onMount } from 'svelte';

  // ============================================================
  // State
  // ============================================================
  let selectedDate = $state('');
  let submitLoading = $state(false);
  let records = $state([]);
  let loading = $state(false);
  let hasMore = $state(true);
  let page = $state(1);
  let listEl;

  // Toast notification
  let toastMessage = $state('');
  let toastType = $state('success'); // 'success' | 'error'
  let toastTimer = $state(null);

  function showToast(message, type = 'success') {
    toastMessage = message;
    toastType = type;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastMessage = ''; }, 3000);
  }

  const ROWS_PER_PAGE = 10;

  // ============================================================
  // Status mapping
  // ============================================================
  function getStatusInfo(state) {
    switch (state) {
      case 1: return { text: '成功', color: 'green' };
      case 2: return { text: '失败', color: 'red' };
      default: return { text: '执行中', color: 'blue' };
    }
  }

  // ============================================================
  // Time helpers
  // ============================================================
  function formatTime(iso) {
    if (!iso) return '--:--:--';
    const d = new Date(iso);
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }

  function formatDate(iso) {
    if (!iso) return '--/--/--';
    const d = new Date(iso);
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function toDatetimeLocal(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  // ============================================================
  // Quick time
  // ============================================================
  function setTonight() {
    const d = new Date();
    d.setHours(19, 30, 0, 0);
    selectedDate = toDatetimeLocal(d);
  }

  function setTonight2030() {
    const d = new Date();
    d.setHours(20, 30, 0, 0);
    selectedDate = toDatetimeLocal(d);
  }

  function setTomorrowMorning() {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    d.setHours(8, 0, 0, 0);
    selectedDate = toDatetimeLocal(d);
  }

  // ============================================================
  // Submit
  // ============================================================
  async function submitPlan() {
    if (!selectedDate) {
      showToast('请选择有效的时间', 'error');
      return;
    }
    submitLoading = true;
    try {
      const resp = await fetch('/api/AttendanceRecord/AutoCheckIn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectTime: selectedDate })
      });
      const data = await resp.json();
      if (data && (data.flag || data.success || data.message?.includes('成功'))) {
        showToast('提交成功！任务已创建。');
        refreshList();
      } else {
        showToast('提交失败：' + (data.message || JSON.stringify(data)), 'error');
      }
    } catch (e) {
      showToast('提交失败：' + e.message, 'error');
    } finally {
      submitLoading = false;
    }
  }

  // ============================================================
  // List loading
  // ============================================================
  async function loadRecords(reset = false) {
    if (loading || (!reset && !hasMore)) return;

    if (reset) {
      page = 1;
      hasMore = true;
      records = [];
    }

    loading = true;
    try {
      const url = `/api/AttendanceRecord/GetAutoCheckInList?Page=${page}&Rows=${ROWS_PER_PAGE}`;
      const resp = await fetch(url);
      if (!resp.ok) throw new Error('Network error');
      const data = await resp.json();
      const items = Array.isArray(data) ? data : (data.rows || data.data || []);

      if (items.length < ROWS_PER_PAGE) hasMore = false;

      if (reset) records = items;
      else records = [...records, ...items];

      page++;
    } catch (e) {
      console.error('加载列表失败:', e);
    } finally {
      loading = false;
    }
  }

  function refreshList() {
    untrack(() => loadRecords(true));
  }

  // ============================================================
  // Cancel
  // ============================================================
  async function cancelTask(jobId) {
    if (!confirm(`确定要取消 Job ID: ${jobId} 的任务吗？`)) return;
    try {
      const resp = await fetch('/api/AttendanceRecord/CancelAutoCheckIn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jobId })
      });
      const data = await resp.json();
      if (data && (data.flag || data.success || data.message?.includes('成功'))) {
        showToast('任务已取消');
        refreshList();
      } else {
        showToast('取消失败：' + (data.message || JSON.stringify(data)), 'error');
      }
    } catch (e) {
      showToast('取消失败：' + e.message, 'error');
    }
  }

  // ============================================================
  // Scroll infinite load
  // ============================================================
  function onScroll() {
    if (!listEl) return;
    const dist = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight;
    if (dist < 60 && !loading && hasMore) loadRecords();
  }

  // ============================================================
  // Init
  // ============================================================
  onMount(() => {
    const d = new Date();
    d.setMinutes(d.getMinutes() + 5);
    selectedDate = toDatetimeLocal(d);
    untrack(() => loadRecords(true));
  });
</script>

<div class="profile-shell">
  <!-- Toast -->
  {#if toastMessage}
    <div class="toast toast-{toastType}">
      {#if toastType === 'success'}
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
      {:else}
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      {/if}
      <span>{toastMessage}</span>
    </div>
  {/if}

  <!-- Header -->
  <header class="app-header">
    <div class="header-inner">
      <div>
        <h1 class="header-title">自动打卡调度</h1>
        <p class="profile-sub">定时任务计划与执行记录</p>
      </div>
    </div>
  </header>

  <!-- Schedule Form -->
  <section class="schedule-section">
    <div class="schedule-card lg-glass">
      <label class="field-label">执行时间</label>
      <div class="datetime-wrapper">
        <div class="datetime-icon">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
        </div>
        <input
          type="datetime-local"
          class="datetime-input"
          bind:value={selectedDate}
          step="60"
        />
        <div class="datetime-arrow">
          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </div>
      </div>

      <!-- Quick buttons -->
      <div class="quick-btns">
        <button class="quick-btn lg-glass" onclick={setTonight}>
          今晚19:30
        </button>
        <button class="quick-btn lg-glass" onclick={setTonight2030}>
          今晚20:30
        </button>
        <button class="quick-btn lg-glass" onclick={setTomorrowMorning}>
          明早8:00
        </button>
      </div>

      <!-- Submit -->
      <button class="submit-btn" onclick={submitPlan} disabled={submitLoading}>
        {#if submitLoading}
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="spin">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
          </svg>
          处理中...
        {:else}
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/>
          </svg>
          提交计划
        {/if}
      </button>
    </div>

    <div class="appearance-card lg-glass">
      <span class="appearance-title">外观</span>
      <div class="appearance-seg">
        <button class:active={themeState.mode === 'system'} onclick={() => setThemeMode('system')}>跟随系统</button>
        <button class:active={themeState.mode === 'light'} onclick={() => setThemeMode('light')}>浅色</button>
        <button class:active={themeState.mode === 'dark'} onclick={() => setThemeMode('dark')}>深色</button>
      </div>
    </div>
  </section>

  <!-- Records -->
  <section class="records-section">
    <div class="records-header">
      <h2 class="records-title">执行记录</h2>
      <button class="refresh-btn lg-glass" onclick={refreshList} aria-label="刷新">
        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class:spin={loading}>
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
        </svg>
      </button>
    </div>

    <!-- List -->
    <div class="records-list" bind:this={listEl} onscroll={onScroll} use:pullToRefresh={{ onRefresh: async () => { refreshList(); } }}>
      {#each records as item, i (item.jobid + '-' + i)}
        {@const st = getStatusInfo(item.clockinstate)}
        <div class="record-card lg-glass">
          <div class="record-icon {st.color}">
            {#if item.clockinstate === 1}
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            {:else if item.clockinstate === 2}
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            {:else}
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="spin"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/></svg>
            {/if}
          </div>
          <div class="record-info">
            <span class="record-time">{formatTime(item.clockintime)}</span>
            <span class="record-date">{formatDate(item.clockintime)}</span>
            <span class="record-jobid">Job #{item.jobid}</span>
          </div>
          <div class="record-right">
            <span class="status-badge {st.color}">{st.text}</span>
            {#if st.color === 'blue'}
              <button class="cancel-btn" onclick={() => cancelTask(item.jobid)}>取消</button>
            {/if}
          </div>
        </div>
      {:else}
        {#if !loading}
          <div class="empty-state">
            <svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>
            </svg>
            <p>暂无任务记录</p>
          </div>
        {/if}
      {/each}

      {#if loading}
        <div class="load-more">
          <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="spin">
            <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
          </svg>
          加载中...
        </div>
      {:else if !hasMore && records.length > 0}
        <div class="load-done">— 已加载全部 —</div>
      {/if}
    </div>
  </section>
</div>

<style>
  .profile-shell {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: var(--a-bg);
    font-family: var(--a-font);
    overflow: hidden;
  }

  .schedule-section {
    padding: 16px 16px 0;
    flex-shrink: 0;
  }

  .schedule-card {
    background: var(--lg-card-bg);
    border-radius: 16px;
    padding: 18px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.06);
  }

  .field-label {
    display: block;
    font-size: 13px;
    font-weight: 600;
    color: var(--a-label-2);
    margin-bottom: 8px;
    padding-left: 2px;
  }

  .datetime-wrapper {
    position: relative;
    display: flex;
    align-items: center;
  }

  .datetime-icon {
    position: absolute;
    left: 14px;
    color: var(--a-tint);
    display: flex;
    pointer-events: none;
  }

  .datetime-input {
    width: 100%;
    padding: 12px 40px 12px 42px;
    background: var(--a-bg);
    border: 1.5px solid var(--a-sep);
    border-radius: 12px;
    font-size: 15px;
    font-family: 'Inter', sans-serif;
    color: var(--a-label);
    outline: none;
    transition: border-color 0.2s;
    -webkit-appearance: none;
  }

  .datetime-input:focus {
    border-color: var(--a-tint);
    background: var(--lg-card-bg);
  }

  /* Dark mode support */
  

  .datetime-arrow {
    position: absolute;
    right: 14px;
    color: var(--a-tertiary);
    display: flex;
    pointer-events: none;
  }

  .quick-btns {
    display: flex;
    gap: 8px;
    margin-top: 10px;
    overflow-x: auto;
    padding-bottom: 2px;
  }

  .quick-btns::-webkit-scrollbar { display: none; }

  .quick-btn {
    padding: 7px 14px;
    background: var(--a-fill);
    border: 1px solid var(--a-sep);
    border-radius: 20px;
    font-size: 13px;
    font-weight: 500;
    color: var(--a-label-2);
    cursor: pointer;
    white-space: nowrap;
    transition: all 0.15s;
  }

  .quick-btn:hover {
    background: var(--a-tint-bg);
    border-color: var(--a-tint-border);
    color: var(--a-tint);
  }

  .quick-btn:active {
    transform: scale(0.97);
  }

  .submit-btn {
    width: 100%;
    margin-top: 14px;
    padding: 13px;
    background: var(--a-tint);
    color: white;
    border: none;
    border-radius: 12px;
    font-size: 16px;
    font-weight: 600;
    font-family: var(--a-font);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    transition: all 0.15s;
    box-shadow: 0 4px 14px rgba(0, 122, 255, 0.18);
  }

  .submit-btn:hover:not(:disabled) {
    background: var(--a-tint);
  }

  .submit-btn:active:not(:disabled) {
    transform: scale(0.98);
  }

  .submit-btn:disabled {
    opacity: 0.7;
    cursor: not-allowed;
  }

  .records-section {
    flex: 1;
    display: flex;
    flex-direction: column;
    padding: 16px;
    overflow: hidden;
    min-height: 0;
  }

  .records-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
    flex-shrink: 0;
  }

  .records-title {
    font-family: var(--a-font);
    font-size: 16px;
    font-weight: 700;
    color: var(--a-label);
    margin: 0;
  }

  .refresh-btn {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: var(--lg-card-bg);
    border: 1px solid var(--a-sep);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--a-secondary);
    cursor: pointer;
    transition: all 0.15s;
  }

  .refresh-btn:hover {
    background: var(--a-bg);
    color: var(--a-tint);
    border-color: var(--a-tint-border);
  }

  .records-list {
    flex: 1;
    overflow-y: auto;
    padding-right: 2px;
  }

  .records-list::-webkit-scrollbar { width: 4px; }
  .records-list::-webkit-scrollbar-track { background: transparent; }
  .records-list::-webkit-scrollbar-thumb { background: var(--a-sep); border-radius: 2px; }

  .record-card {
    display: flex;
    align-items: center;
    gap: 12px;
    background: var(--lg-card-bg);
    padding: 14px;
    border-radius: 14px;
    margin-bottom: 8px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  }

  .record-icon {
    width: 40px;
    height: 40px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .record-icon.green { background: var(--a-green-bg); color: var(--a-green-text); }
  .record-icon.red { background: var(--a-red-bg); color: var(--a-red-text); }
  .record-icon.blue { background: var(--a-tint-bg); color: var(--a-tint); }

  .record-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .record-time {
    font-family: var(--a-font);
    font-size: 16px;
    font-weight: 700;
    color: var(--a-label);
  }

  .record-date {
    font-size: 12px;
    color: var(--a-tertiary);
  }

  .record-jobid {
    font-size: 11px;
    color: var(--a-border);
    font-family: monospace;
  }

  .record-right {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .status-badge {
    padding: 4px 10px;
    border-radius: 8px;
    font-size: 12px;
    font-weight: 600;
  }

  .status-badge.green { background: var(--a-green-bg); color: var(--a-green-text); }
  .status-badge.red { background: var(--a-red-bg); color: var(--a-red-text); }
  .status-badge.blue { background: var(--a-tint-bg); color: var(--a-tint); }

  .cancel-btn {
    padding: 4px 10px;
    border-radius: 8px;
    border: 1px solid rgba(255, 59, 48, 0.28);
    background: var(--lg-card-bg);
    color: var(--a-red-text);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s;
  }

  .cancel-btn:hover {
    background: var(--a-red-bg);
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 40px 0;
    color: var(--a-border);
    gap: 8px;
  }

  .empty-state p {
    font-size: 14px;
    color: var(--a-tertiary);
    margin: 0;
  }

  .load-more, .load-done {
    text-align: center;
    padding: 16px;
    font-size: 13px;
    color: var(--a-tertiary);
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
  }

  :global(.spin) {
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }

  /* Toast */
  .toast {
    position: fixed;
    top: 16px;
    left: 50%;
    transform: translateX(-50%);
    padding: 12px 20px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 8px;
    z-index: 9999;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    animation: toastIn 0.25s ease;
  }

  .toast-success {
    background: var(--a-green);
    color: white;
  }

  .toast-error {
    background: var(--a-red);
    color: white;
  }

  @keyframes toastIn {
    from { opacity: 0; transform: translateX(-50%) translateY(-10px); }
    to { opacity: 1; transform: translateX(-50%) translateY(0); }
  }


  /* ===== Apple Liquid Glass skin on original layout ===== */
  .app-shell, .page-shell, .profile-shell {
    background: transparent;
    font-family: var(--a-font);
    color: var(--a-label);
  }
  .lg-glass { border-color: transparent; }
  .app-header {
    background: var(--a-header-bg);
    backdrop-filter: var(--lg-blur);
    -webkit-backdrop-filter: var(--lg-blur);
    box-shadow: none;
    border-bottom: 0.5px solid var(--a-sep);
    padding-top: env(safe-area-inset-top, 0px);
    flex-shrink: 0;
  }
  .header-inner { padding: 12px 18px 10px; gap: 10px; }
  .header-title {
    font-family: var(--a-font);
    font-size: 25px;
    font-weight: 700;
    letter-spacing: -0.026em;
    color: var(--a-label);
  }
  .refresh-btn, .icon-btn {
    width: 35px; height: 35px;
    flex-shrink: 0;
    border-radius: 50%;
    background: var(--lg-pill-bg);
    backdrop-filter: var(--lg-blur);
    -webkit-backdrop-filter: var(--lg-blur);
    color: var(--a-tint);
    border: none;
    box-shadow: var(--lg-inner-top), 0 3px 12px rgba(15,35,80,0.07);
    transition: transform 0.25s var(--a-spring), background 0.2s ease;
  }
  .refresh-btn:hover, .icon-btn:hover { background: var(--lg-pill-bg); }
  .refresh-btn:active, .icon-btn:active { transform: scale(0.88); }
  .content-area {
    background: transparent;
    padding: 14px 16px 104px;
    -webkit-overflow-scrolling: touch;
  }
  .card, .stat-card, .data-card, .rank-card, .group-card, .day-card, .schedule-card, .record-card {
    background: var(--lg-card-bg);
    backdrop-filter: var(--lg-blur);
    -webkit-backdrop-filter: var(--lg-blur);
    border-radius: 20px;
    border: 0.5px solid transparent;
    box-shadow: var(--lg-shadow-card);
  }
  button.rank-card, .data-card {
    transition: transform 0.26s var(--a-spring), background 0.2s ease;
  }
  button.rank-card:active, .data-card:active { transform: scale(0.985); }
  .card-title { font-family: var(--a-font); font-size: 16px; font-weight: 600; letter-spacing: -0.01em; color: var(--a-label); }
  .stat-value { font-family: var(--a-font); font-size: 25px; letter-spacing: -0.03em; font-weight: 700; color: var(--a-label); }
  .stat-value.primary { color: var(--a-tint); }
  .stat-value.violet { color: var(--a-purple); }
  .font-mono { font-family: var(--a-mono); font-variant-numeric: tabular-nums; }
  .stat-icon { border-radius: 11px; width: 36px; height: 36px; }
  .spinner, .spinner-small { border-color: var(--a-tint-bg-strong); border-top-color: var(--a-tint); }

  .filter-bar {
    background: transparent;
    border-bottom: none;
    padding: 10px 16px 4px;
    box-shadow: none;
  }
  .active-range {
    background: var(--lg-pill-bg);
    backdrop-filter: var(--lg-blur);
    -webkit-backdrop-filter: var(--lg-blur);
    border: 0.5px solid transparent;
    border-radius: 999px;
    color: var(--a-secondary);
    font-weight: 500;
    box-shadow: var(--lg-inner-top);
  }
  .filter-toggle-btn, .tool-btn {
    background: var(--lg-pill-bg);
    backdrop-filter: var(--lg-blur);
    -webkit-backdrop-filter: var(--lg-blur);
    color: var(--a-tint);
    border: none;
    border-radius: 999px;
    font-weight: 600;
    box-shadow: var(--lg-inner-top), 0 3px 12px rgba(15,35,80,0.06);
    transition: transform 0.22s var(--a-spring), background 0.2s ease;
  }
  .tool-btn.sync { background: var(--a-tint); color: #fff; }
  .filter-toggle-btn:active, .tool-btn:active { transform: scale(0.94); }
  .filter-count-badge { background: var(--a-tint); color: #fff; }
  .toolbar { background: transparent; border-bottom: none; padding: 4px 16px 8px; }

  /* Liquid Glass segmented control */
  .tab-bar {
    background: var(--lg-track-bg);
    backdrop-filter: var(--lg-blur);
    -webkit-backdrop-filter: var(--lg-blur);
    margin: 6px 16px 6px;
    padding: 3px;
    border-radius: 13px;
    gap: 2px;
  }
  .tab-btn {
    flex: 1;
    justify-content: center;
    border-radius: 10px;
    background: transparent;
    color: var(--a-secondary);
    box-shadow: none;
    font-size: 13px;
    font-weight: 600;
    transition: background 0.3s var(--a-spring), color 0.2s ease, box-shadow 0.3s var(--a-spring);
  }
  .tab-btn.active {
    background: var(--lg-thumb-bg);
    color: var(--a-label);
    box-shadow: var(--lg-inner-top), 0 3px 10px rgba(15,35,80,0.12);
  }
  .tab-btn.active svg { color: var(--a-tint); }

  /* Inputs & buttons */
  .filter-input, .filter-select, .edit-textarea, .datetime-input {
    background: var(--lg-pill-bg);
    color: var(--a-label);
    border: 0.5px solid var(--a-border);
    border-radius: 12px;
    box-shadow: none;
    outline: none;
    transition: box-shadow 0.2s ease, border-color 0.2s ease;
  }
  .filter-input:focus, .filter-select:focus, .edit-textarea:focus, .datetime-input:focus {
    border-color: var(--a-tint);
    box-shadow: 0 0 0 3.5px var(--a-tint-bg);
  }
  .search-btn, .btn-save, .submit-btn, .load-more-btn {
    background: var(--a-tint);
    color: #fff;
    border-radius: 14px;
    border: 0.5px solid rgba(255,255,255,0.22);
    font-weight: 600;
    box-shadow: inset 0 1px 1px rgba(255,255,255,0.38), 0 6px 18px rgba(0,122,255,0.26);
    transition: transform 0.22s var(--a-spring), opacity 0.2s ease;
  }
  .search-btn:hover, .btn-save:hover, .submit-btn:hover { background: var(--a-tint); opacity: 0.92; }
  .search-btn:active, .btn-save:active, .submit-btn:active, .load-more-btn:active { transform: scale(0.97); }
  .btn-reset, .btn-cancel, .quick-btn, .quick-date-btn {
    background: var(--lg-pill-bg);
    backdrop-filter: var(--lg-blur);
    -webkit-backdrop-filter: var(--lg-blur);
    color: var(--a-label-2);
    border: none;
    border-radius: 11px;
    font-weight: 500;
    box-shadow: var(--lg-inner-top);
    transition: transform 0.22s var(--a-spring), background 0.2s ease;
  }
  .btn-reset:active, .btn-cancel:active, .quick-btn:active, .quick-date-btn:active { transform: scale(0.95); }
  .quick-date-btn.active { background: var(--a-tint-bg-strong); color: var(--a-tint); font-weight: 600; }
  .load-more { color: var(--a-secondary); }
  .no-more { color: var(--a-tertiary); }

  /* Modals -> Liquid Glass sheets */
  .modal-overlay {
    background: var(--a-scrim);
    backdrop-filter: blur(10px) saturate(130%);
    -webkit-backdrop-filter: blur(10px) saturate(130%);
    animation: fadeIn 0.26s ease;
  }
  .modal-sheet {
    background: var(--lg-sheet-bg);
    backdrop-filter: var(--lg-blur-thick);
    -webkit-backdrop-filter: var(--lg-blur-thick);
    border-radius: 28px 28px 0 0;
    box-shadow: 0 -12px 48px rgba(0,0,0,0.18), inset 0 1px 0.5px var(--lg-rim);
    animation: appleSheetIn 0.46s cubic-bezier(0.32, 0.72, 0, 1);
    padding-bottom: env(safe-area-inset-bottom, 0px);
    will-change: transform;
    max-height: 88vh;
  }
  @keyframes appleSheetIn {
    from { transform: translate3d(0, 105%, 0); }
    to { transform: translate3d(0, 0, 0); }
  }
  .modal-header {
    background: transparent;
    border-bottom: 0.5px solid var(--a-sep);
    padding: 6px 18px 12px;
    cursor: grab;
  }
  .modal-title { font-family: var(--a-font); font-size: 17px; font-weight: 700; letter-spacing: -0.015em; color: var(--a-label); }
  .modal-subtitle { color: var(--a-secondary); }
  .modal-close, .modal-close-btn {
    width: 30px; height: 30px;
    border-radius: 50%;
    background: var(--lg-track-bg);
    color: var(--a-secondary);
    border: none;
    display: flex; align-items: center; justify-content: center;
    transition: transform 0.2s var(--a-spring);
  }
  .modal-close:hover, .modal-close-btn:hover { background: var(--lg-track-bg); }
  .modal-close:active, .modal-close-btn:active { transform: scale(0.9); }
  .modal-body { background: transparent; padding: 16px 18px 24px; }
  .modal-footer { background: var(--lg-sheet-bg); backdrop-filter: var(--lg-blur); border-top: 0.5px solid var(--a-sep); }
  .detail-section, .detail-stat-card, .adv-stat {
    background: var(--lg-card-bg);
    backdrop-filter: var(--lg-blur);
    border: 0.5px solid rgba(255,255,255,0.2);
    border-radius: 16px;
    box-shadow: none;
  }
  .detail-item { background: var(--lg-track-bg); border-radius: 11px; }
  .detail-label { color: var(--a-secondary); }
  .detail-value { color: var(--a-label); }
  .detail-value.highlight, .detail-value.accent, .stat-val.primary, .stat-val.accent, .adv-val.primary { color: var(--a-tint); }
  .detail-section-title { color: var(--a-label); font-weight: 600; }
  .detail-section-title svg { color: var(--a-tint); }
  .status-tag { border-radius: 999px; font-weight: 600; }
  .empty-title { color: var(--a-label); font-weight: 600; }
  .empty-desc { color: var(--a-secondary); }
  .empty-icon { color: var(--a-tertiary); }
  .toast {
    background: var(--lg-sheet-bg);
    backdrop-filter: var(--lg-blur);
    color: var(--a-label);
    border-radius: 14px;
    border: 0.5px solid rgba(255,255,255,0.25);
    box-shadow: var(--lg-shadow-float);
  }
  @media (min-width: 1024px) {
    .modal-sheet { border-radius: 26px; }
  }


  .profile-sub { margin: 3px 0 0; font-size: 13px; color: var(--a-secondary); }
  .schedule-section { background: transparent; padding: 12px 16px 0; flex-shrink: 0; }
  .field-label { color: var(--a-label); font-weight: 600; }
  .datetime-wrapper { background: var(--lg-track-bg); border-radius: 13px; border: 0.5px solid rgba(255,255,255,0.18); }
  .datetime-input, .datetime-input:focus { background: transparent !important; color: var(--a-label) !important; border: none !important; box-shadow: none !important; }
  .datetime-icon { color: var(--a-tint); }
  .datetime-arrow { color: var(--a-tertiary); }
  .quick-btns { gap: 8px; }
  .quick-btn { background: var(--a-tint-bg); color: var(--a-tint); border-radius: 11px; font-weight: 600; }
  .submit-btn { height: 46px; border-radius: 14px; font-size: 15px; font-weight: 600; margin-top: 12px; }
  .appearance-card {
    margin-top: 10px;
    background: var(--lg-card-bg);
    backdrop-filter: var(--lg-blur);
    -webkit-backdrop-filter: var(--lg-blur);
    border: 0.5px solid transparent;
    border-radius: 16px;
    padding: 8px 12px 8px 14px;
    display: flex; align-items: center; justify-content: space-between;
    box-shadow: var(--lg-shadow-card);
  }
  .appearance-title { font-size: 14px; font-weight: 500; color: var(--a-label); }
  .appearance-seg { display: flex; background: var(--lg-track-bg); border-radius: 10px; padding: 2px; gap: 2px; }
  .appearance-seg button {
    border: none; background: transparent; color: var(--a-secondary);
    font-size: 12px; font-weight: 500; padding: 5px 10px; border-radius: 8px; cursor: pointer;
    transition: background 0.25s var(--a-spring), color 0.2s ease;
  }
  .appearance-seg button.active { background: var(--lg-thumb-bg); color: var(--a-label); font-weight: 600; box-shadow: 0 2px 6px rgba(0,0,0,0.08); }
  .records-section { background: transparent; flex: 1; min-height: 0; padding: 12px 16px 0; display: flex; flex-direction: column; }
  .records-title { color: var(--a-label); font-size: 17px; font-weight: 700; letter-spacing: -0.02em; }
  .records-header { background: transparent; border: none; padding: 0 0 10px; }
  .records-header .refresh-btn { width: 32px; height: 32px; box-shadow: none; border: none; }
  .records-list { padding-right: 0; padding-bottom: 104px; }
  .record-card { background: var(--lg-card-bg); backdrop-filter: var(--lg-blur); border-radius: 16px; box-shadow: var(--lg-shadow-card); margin-bottom: 10px; padding: 12px 14px; }
  .record-time { color: var(--a-label); font-weight: 600; }
  .record-date, .record-jobid { color: var(--a-secondary); }
  .cancel-btn { background: var(--a-red-bg); color: var(--a-red-text); border: none; border-radius: 999px; padding: 5px 12px; font-weight: 600; }
  .load-done { color: var(--a-tertiary); }
  .empty-state { color: var(--a-tertiary); }
</style>
