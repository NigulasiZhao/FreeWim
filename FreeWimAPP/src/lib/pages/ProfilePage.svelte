<script>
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

  <!-- Schedule Form -->
  <section class="schedule-section">
    <div class="schedule-card">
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
        <button class="quick-btn" onclick={setTonight}>
          今晚19:30
        </button>
        <button class="quick-btn" onclick={setTonight2030}>
          今晚20:30
        </button>
        <button class="quick-btn" onclick={setTomorrowMorning}>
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
  </section>

  <!-- Records -->
  <section class="records-section">
    <div class="records-header">
      <h2 class="records-title">执行记录</h2>
      <button class="refresh-btn" onclick={refreshList} aria-label="刷新">
        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class:spin={loading}>
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
        </svg>
      </button>
    </div>

    <!-- List -->
    <div class="records-list" bind:this={listEl} onscroll={onScroll}>
      {#each records as item, i (item.jobid + '-' + i)}
        {@const st = getStatusInfo(item.clockinstate)}
        <div class="record-card">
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
    background: #F8FAFC;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    overflow: hidden;
  }

  .schedule-section {
    padding: 16px 16px 0;
    flex-shrink: 0;
  }

  .schedule-card {
    background: white;
    border-radius: 16px;
    padding: 18px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.06);
  }

  .field-label {
    display: block;
    font-size: 13px;
    font-weight: 600;
    color: #374151;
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
    color: #6366F1;
    display: flex;
    pointer-events: none;
  }

  .datetime-input {
    width: 100%;
    padding: 12px 40px 12px 42px;
    background: #F8FAFC;
    border: 1.5px solid #E5E7EB;
    border-radius: 12px;
    font-size: 15px;
    font-family: 'Inter', sans-serif;
    color: #1F2937;
    outline: none;
    transition: border-color 0.2s;
    -webkit-appearance: none;
  }

  .datetime-input:focus {
    border-color: #6366F1;
    background: white;
  }

  /* Dark mode support */
  @media (prefers-color-scheme: dark) {
    .datetime-wrapper {
      background: #1E293B;
    }
    .datetime-input {
      background: #1E293B !important;
      border-color: #475569 !important;
      color: #F8FAFC !important;
      color-scheme: dark;
    }
    .datetime-input:focus {
      background: #334155 !important;
      border-color: #6366F1 !important;
    }
    .datetime-icon {
      color: #818CF8;
    }
    .datetime-arrow {
      color: #9CA3AF;
    }
  }

  .datetime-arrow {
    position: absolute;
    right: 14px;
    color: #9CA3AF;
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
    background: #F1F5F9;
    border: 1px solid #E5E7EB;
    border-radius: 20px;
    font-size: 13px;
    font-weight: 500;
    color: #475569;
    cursor: pointer;
    white-space: nowrap;
    transition: all 0.15s;
  }

  .quick-btn:hover {
    background: #EEF2FF;
    border-color: #C7D2FE;
    color: #4F46E5;
  }

  .quick-btn:active {
    transform: scale(0.97);
  }

  .submit-btn {
    width: 100%;
    margin-top: 14px;
    padding: 13px;
    background: linear-gradient(135deg, #6366F1, #818CF8);
    color: white;
    border: none;
    border-radius: 12px;
    font-size: 16px;
    font-weight: 600;
    font-family: 'Manrope', sans-serif;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    transition: all 0.15s;
    box-shadow: 0 4px 14px rgba(99, 102, 241, 0.3);
  }

  .submit-btn:hover:not(:disabled) {
    background: linear-gradient(135deg, #4F46E5, #6366F1);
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
    font-family: 'Manrope', sans-serif;
    font-size: 16px;
    font-weight: 700;
    color: #1E293B;
    margin: 0;
  }

  .refresh-btn {
    width: 34px;
    height: 34px;
    border-radius: 10px;
    background: white;
    border: 1px solid #E5E7EB;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #64748B;
    cursor: pointer;
    transition: all 0.15s;
  }

  .refresh-btn:hover {
    background: #F8FAFC;
    color: #6366F1;
    border-color: #C7D2FE;
  }

  .records-list {
    flex: 1;
    overflow-y: auto;
    padding-right: 2px;
  }

  .records-list::-webkit-scrollbar { width: 4px; }
  .records-list::-webkit-scrollbar-track { background: transparent; }
  .records-list::-webkit-scrollbar-thumb { background: #E5E7EB; border-radius: 2px; }

  .record-card {
    display: flex;
    align-items: center;
    gap: 12px;
    background: white;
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

  .record-icon.green { background: #F0FDF4; color: #16A34A; }
  .record-icon.red { background: #FEF2F2; color: #DC2626; }
  .record-icon.blue { background: #EFF6FF; color: #2563EB; }

  .record-info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .record-time {
    font-family: 'Manrope', sans-serif;
    font-size: 16px;
    font-weight: 700;
    color: #1E293B;
  }

  .record-date {
    font-size: 12px;
    color: #94A3B8;
  }

  .record-jobid {
    font-size: 11px;
    color: #CBD5E1;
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

  .status-badge.green { background: #F0FDF4; color: #16A34A; }
  .status-badge.red { background: #FEF2F2; color: #DC2626; }
  .status-badge.blue { background: #EFF6FF; color: #2563EB; }

  .cancel-btn {
    padding: 4px 10px;
    border-radius: 8px;
    border: 1px solid #FECACA;
    background: white;
    color: #DC2626;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s;
  }

  .cancel-btn:hover {
    background: #FEF2F2;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 40px 0;
    color: #CBD5E1;
    gap: 8px;
  }

  .empty-state p {
    font-size: 14px;
    color: #94A3B8;
    margin: 0;
  }

  .load-more, .load-done {
    text-align: center;
    padding: 16px;
    font-size: 13px;
    color: #94A3B8;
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
    background: #10B981;
    color: white;
  }

  .toast-error {
    background: #EF4444;
    color: white;
  }

  @keyframes toastIn {
    from { opacity: 0; transform: translateX(-50%) translateY(-10px); }
    to { opacity: 1; transform: translateX(-50%) translateY(0); }
  }
</style>
