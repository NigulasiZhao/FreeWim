<script>
  import { untrack } from 'svelte';

  // ============================================================
  // Work Report Statistics Page
  // ============================================================

  let loading = $state(false);
  let items = $state([]); // flattened: date + dept rows
  let columns = $state([]); // date columns from pivot

  // Filters
  let startDate = $state('');
  let endDate = $state('');

  // Sheet states
  let showFilterSheet = $state(false);
  let selectedDate = $state('');
  let showDetailModal = $state(false);
  let detailLoading = $state(false);
  let detailData = $state([]);

  // Report type: 'daily' | 'weekly'
  let reportType = $state('daily');
  let quickDateRange = $state('week');
  let showCustomDatePicker = $state(false);
  let customStartDate = $state('');
  let customEndDate = $state('');

  const quickDateOptions = [
    { value: 'week', label: '本周' },
    { value: 'month', label: '本月' },
    { value: 'lastMonth', label: '上月' },
    { value: '7d', label: '近7天' },
    { value: '14d', label: '近14天' },
    { value: '30d', label: '近30天' },
    { value: 'custom', label: '自定义' },
  ];

  let activeFilterCount = $derived(
    (quickDateRange !== 'week' ? 1 : 0)
  );

  // Group items by date for display
  let groupedByDate = $derived(() => {
    const groups = new Map();
    for (const item of items) {
      const date = item.date;
      if (!groups.has(date)) {
        groups.set(date, []);
      }
      groups.get(date).push(item);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  });

  // Format date as YYYY-MM-DD using local time
  function fmtDate(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function applyQuickRange(range) {
    quickDateRange = range;
    if (range === 'custom') {
      customStartDate = startDate;
      customEndDate = endDate;
      showCustomDatePicker = true;
      return;
    }

    const now = new Date();
    let s = new Date();
    let e = new Date();

    switch (range) {
      case 'week':
        const day = now.getDay() || 7;
        s = new Date(now);
        s.setDate(now.getDate() - day + 1);
        e = new Date(s);
        e.setDate(s.getDate() + 6);
        break;
      case 'month':
        s = new Date(now.getFullYear(), now.getMonth(), 1);
        e = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        break;
      case 'lastMonth':
        s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        e = new Date(now.getFullYear(), now.getMonth(), 0);
        break;
      case '7d':
        s = new Date(now);
        s.setDate(now.getDate() - 6);
        e = new Date(now);
        break;
      case '14d':
        s = new Date(now);
        s.setDate(now.getDate() - 13);
        e = new Date(now);
        break;
      case '30d':
        s = new Date(now);
        s.setDate(now.getDate() - 29);
        e = new Date(now);
        break;
    }

    startDate = fmtDate(s);
    endDate = fmtDate(e);
    search();
  }

  function applyCustomDateRange() {
    if (customStartDate && customEndDate) {
      startDate = customStartDate;
      endDate = customEndDate;
      search();
    }
    showCustomDatePicker = false;
  }

  function initDates() {
    const now = new Date();

    if (reportType === 'daily') {
      // 日报：前10天到今天
      const s = new Date(now);
      s.setDate(now.getDate() - 9);
      startDate = fmtDate(s);
      endDate = fmtDate(now);
    } else {
      // 周报：前1个月到今天
      const s = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());
      startDate = fmtDate(s);
      endDate = fmtDate(now);
    }
  }

  async function fetchData() {
    loading = true;
    items = [];

    try {
      const apiUrl = reportType === 'daily'
        ? '/api/PmisAndZentao/QueryJobUserWorkSum'
        : '/api/PmisAndZentao/QueryJobUserWorkWeekSum';

      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          StartDate: startDate,
          EndDate: endDate
        })
      });

      if (!res.ok) throw new Error('请求失败');
      const data = await res.json();

      if (data.Success && data.Response?.columns && data.Response?.rows?.rows) {
        const rawColumns = data.Response.columns || [];
        const rawRows = data.Response.rows.rows || [];
        columns = rawColumns;

        const flattened = [];
        for (const dateCol of rawColumns) {
          for (const deptRow of rawRows) {
            const dayData = deptRow[dateCol];
            if (dayData) {
              flattened.push({
                date: dateCol,
                detailDate: dayData.weekStart || dayData.createDate || dateCol,
                systemName: deptRow.systemName,
                groupName: deptRow.groupName,
                className: deptRow.className,
                alreadyReport: dayData.alreadyNumberReport || 0,
                shouldReport: dayData.shouldNumberReport || 0,
                absent: dayData.numberAbsences || 0,
                rate: dayData.escalationRate || '0.00',
              });
            }
          }
        }
        flattened.sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return (a.groupName || '').localeCompare(b.groupName || '');
        });
        items = flattened;
      } else if (Array.isArray(data)) {
        items = data;
        columns = [];
      }
    } catch (err) {
      console.error('加载失败:', err);
      items = [];
    } finally {
      loading = false;
    }
  }

  function search() {
    showFilterSheet = false;
    fetchData();
  }

  async function openDetail(item) {
    selectedDate = item.detailDate;
    showDetailModal = true;
    detailLoading = true;
    detailData = [];

    try {
      const apiUrl = reportType === 'daily'
        ? '/api/PmisAndZentao/QueryUserWorkSumDetail'
        : '/api/PmisAndZentao/QueryUserWorkWeekSumDetail';
      const body = reportType === 'daily'
        ? { CreateDate: item.detailDate }
        : { WeekStart: item.detailDate };

      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (!res.ok) throw new Error('请求失败');
      const data = await res.json();

      if (data.Success && data.Response?.rows) {
        detailData = data.Response.rows;
      } else if (Array.isArray(data)) {
        detailData = data;
      } else if (data.Response?.rows) {
        detailData = Array.isArray(data.Response.rows) ? data.Response.rows : [];
      }
      console.log('Detail response:', data, detailData);
    } catch (err) {
      console.error('加载详情失败:', err);
    } finally {
      detailLoading = false;
    }
  }

  function getRateClass(rate) {
    const r = parseFloat(rate);
    if (r >= 100) return 'rate-perfect';
    if (r >= 80) return 'rate-good';
    if (r >= 50) return 'rate-warning';
    return 'rate-danger';
  }

  // Re-init when report type changes
  $effect(() => {
    const rt = reportType;
    untrack(() => {
      initDates();
      fetchData();
    });
  });
</script>

<div class="page-shell">
  <!-- Header -->
  <header class="app-header">
    <div class="header-inner">
      <h1 class="header-title">工作报告</h1>
      <button class="icon-btn" onclick={search} disabled={loading} title="刷新">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class:spinning={loading}>
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
          <path d="M21 3v5h-5"/>
        </svg>
      </button>
    </div>

    <!-- Report Type Toggle -->
    <div class="report-toggle">
      <button class="toggle-tab" class:active={reportType === 'daily'} onclick={() => { reportType = 'daily'; search(); }}>
        日报
      </button>
      <button class="toggle-tab" class:active={reportType === 'weekly'} onclick={() => { reportType = 'weekly'; search(); }}>
        周报
      </button>
    </div>
  </header>

  <!-- Compact Filter Bar -->
  <div class="filter-bar">
    <div class="active-range">
      <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
        <line x1="16" y1="2" x2="16" y2="6"/>
        <line x1="8" y1="2" x2="8" y2="6"/>
        <line x1="3" y1="10" x2="21" y2="10"/>
      </svg>
      <span>{startDate} ~ {endDate}</span>
    </div>
    <button class="filter-toggle-btn" onclick={() => (showFilterSheet = true)}>
      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
      </svg>
      筛选
      {#if activeFilterCount > 0}
        <span class="filter-count-badge">{activeFilterCount}</span>
      {/if}
    </button>
  </div>

  <!-- Content -->
  <main class="content-area">
    {#if loading}
      <div class="loading-state">
        <div class="spinner"></div>
        <span>加载中...</span>
      </div>
    {:else if items.length === 0}
      <div class="empty-state">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="16" y1="13" x2="8" y2="13"/>
          <line x1="16" y1="17" x2="8" y2="17"/>
        </svg>
        <p class="empty-title">暂无数据</p>
        <p class="empty-desc">请尝试调整筛选条件</p>
      </div>
    {:else}
      <div class="report-list">
        {#each groupedByDate() as [date, dayItems] (date)}
          {@const totalShould = dayItems.reduce((s, i) => s + parseInt(i.shouldReport || 0), 0)}
          {@const totalAlready = dayItems.reduce((s, i) => s + parseInt(i.alreadyReport || 0), 0)}
          {@const totalRate = totalShould > 0 ? ((totalAlready / totalShould) * 100).toFixed(1) : '0.0'}
          <button class="day-card" onclick={() => openDetail(dayItems[0])}>
            <div class="day-header-left">
              <span class="day-date">{date}</span>
              <span class="day-count">{dayItems.length}个部门</span>
            </div>
            <div class="day-header-right">
              <span class="day-total-stat">
                {totalAlready}/{totalShould}
              </span>
              <span class="day-rate-badge {getRateClass(totalRate)}">
                {totalRate}%
              </span>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="chevron">
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            </div>
          </button>
        {/each}
      </div>
    {/if}
  </main>
</div>

<!-- Filter Sheet -->
{#if showFilterSheet}
  <div class="modal-overlay" onclick={() => (showFilterSheet = false)}>
    <div class="modal-sheet" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <div class="modal-title-group">
          <h2 class="modal-title">筛选条件</h2>
        </div>
        <button class="modal-close-btn" onclick={() => (showFilterSheet = false)}>
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body">
        <div class="filter-section-title">日期范围</div>
        <div class="quick-date-bar">
          {#each quickDateOptions as opt}
            <button class="quick-date-btn" class:active={quickDateRange === opt.value} onclick={() => applyQuickRange(opt.value)}>
              {opt.label}
            </button>
          {/each}
        </div>

        <div class="filter-sheet-actions">
          <button class="btn-reset" onclick={() => { quickDateRange = 'week'; applyQuickRange('week'); }}>
            重置
          </button>
          <button class="search-btn" style="flex: 1;" onclick={() => { showFilterSheet = false; search(); }}>
            应用筛选
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}

<!-- Custom Date Picker -->
{#if showCustomDatePicker}
  <div class="modal-overlay" onclick={() => (showCustomDatePicker = false)}>
    <div class="modal-sheet" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <div class="modal-title-group">
          <h2 class="modal-title">自定义日期范围</h2>
        </div>
        <button class="modal-close-btn" onclick={() => (showCustomDatePicker = false)}>
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body">
        <div class="custom-date-grid">
          <div class="custom-date-field">
            <label class="filter-label">开始日期</label>
            <input type="date" class="filter-input" bind:value={customStartDate} />
          </div>
          <div class="custom-date-field">
            <label class="filter-label">结束日期</label>
            <input type="date" class="filter-input" bind:value={customEndDate} />
          </div>
        </div>
        <button class="search-btn" style="width: 100%; margin-top: 16px;" onclick={applyCustomDateRange}>
          确定
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Detail Modal -->
{#if showDetailModal}
  <div class="modal-overlay" onclick={() => (showDetailModal = false)}>
    <div class="modal-sheet detail-sheet" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <div class="modal-title-group">
          <h2 class="modal-title">{selectedDate}</h2>
          <p class="modal-subtitle">{reportType === 'daily' ? '日报明细' : '周报明细'} · {detailData.length}人</p>
        </div>
        <button class="modal-close-btn" onclick={() => (showDetailModal = false)}>
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body">
        {#if detailLoading}
          <div class="loading-state">
            <div class="spinner"></div>
            <span>加载中...</span>
          </div>
        {:else if detailData.length === 0}
          <div class="empty-state">
            <p class="empty-title">暂无明细数据</p>
          </div>
        {:else}
          <div class="detail-list">
            {#each detailData as row (row.userName + row.systemName)}
              <div class="detail-user-row">
                <div class="user-avatar">
                  {(row.userName || '?')[0].toUpperCase()}
                </div>
                <div class="user-info">
                  <div class="user-header">
                    <span class="user-name">{row.userName || '-'}</span>
                    {#if reportType === 'daily'}
                      <span class="user-status {row.status === '1' ? 'reported' : 'not-reported'}">
                        {row.status === '1' ? '已上报' : '未上报'}
                      </span>
                    {/if}
                  </div>
                  <div class="user-meta">
                    <span>{row.systemName || ''}</span>
                    <span class="meta-sep">·</span>
                    <span>{row.groupName || ''}</span>
                    <span class="meta-sep">·</span>
                    <span>{row.className || ''}</span>
                  </div>
                </div>
                <div class="user-clock">
                  {#if reportType === 'daily'}
                    {#if row.goWorks?.[0]?.time}
                      <span class="clock-in">{row.goWorks[0].time}</span>
                      <span class="clock-out">
                        {row.offWorks?.[0]?.time || '--:--'}
                      </span>
                    {:else}
                      <span class="no-clock">--:--</span>
                    {/if}
                  {:else}
                    <span class="user-status {row.status === 1 ? 'reported' : 'not-reported'}">
                      {row.status === 1 ? '已上报' : '未上报'}
                    </span>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .page-shell {
    display: flex;
    flex-direction: column;
    height: 100%;
    background: #F8FAFC;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    color: #1E293B;
  }

  .app-header {
    background: white;
    box-shadow: 0 1px 3px rgba(0,0,0,0.06);
  }

  .header-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 20px 12px;
  }

  .header-title {
    font-family: 'Manrope', sans-serif;
    font-size: 20px;
    font-weight: 700;
    color: #312E81;
  }

  .icon-btn {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    border: none;
    background: #EEF2FF;
    color: #6366F1;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.2s;
  }

  .icon-btn:hover { background: #E0E7FF; }
  .icon-btn:disabled { opacity: 0.6; cursor: not-allowed; }

  .spinning { animation: spin 1s linear infinite; }
  @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

  /* Report Type Toggle */
  .report-toggle {
    display: flex;
    padding: 0 20px 12px;
    gap: 8px;
  }

  .toggle-tab {
    flex: 1;
    padding: 8px 16px;
    border-radius: 8px;
    border: none;
    background: transparent;
    color: #64748B;
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .toggle-tab.active {
    background: #6366F1;
    color: white;
    box-shadow: 0 2px 6px rgba(99, 102, 241, 0.3);
  }

  /* Filter Bar */
  .filter-bar {
    background: white;
    padding: 10px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    box-shadow: 0 1px 3px rgba(0,0,0,0.06);
  }

  .active-range {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: #64748B;
    font-family: 'Manrope', monospace;
  }

  .filter-toggle-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 14px;
    border-radius: 20px;
    border: none;
    background: #EEF2FF;
    color: #6366F1;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    position: relative;
    transition: background 0.2s;
  }

  .filter-toggle-btn:hover { background: #E0E7FF; }

  .filter-count-badge {
    position: absolute;
    top: -4px;
    right: -4px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #6366F1;
    color: white;
    font-size: 10px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* Content */
  .content-area {
    flex: 1;
    overflow-y: auto;
    padding: 12px 16px;
  }

  .loading-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 60px 20px;
    color: #64748B;
    font-size: 14px;
  }

  .spinner {
    width: 36px;
    height: 36px;
    border: 3px solid #E2E8F0;
    border-top-color: #6366F1;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 60px 20px;
    text-align: center;
    color: #CBD5E1;
  }

  .empty-title {
    font-family: 'Manrope', sans-serif;
    font-size: 16px;
    font-weight: 600;
    color: #475569;
    margin-top: 16px;
    margin-bottom: 4px;
  }

  .empty-desc {
    font-size: 13px;
    color: #94A3B8;
  }

  /* Report List - Day Cards */
  .report-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .day-card {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px;
    background: white;
    border-radius: 14px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.06);
    cursor: pointer;
    transition: background 0.2s;
    text-align: left;
    border: none;
    margin-bottom: 8px;
  }

  .day-card:hover {
    background: #F8FAFC;
  }

  .day-card:active {
    background: #EEF2FF;
  }

  .day-header-left {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .day-date {
    font-family: 'Manrope', sans-serif;
    font-size: 15px;
    font-weight: 700;
    color: #1E293B;
  }

  .day-count {
    font-size: 12px;
    color: #94A3B8;
    background: #F1F5F9;
    padding: 2px 8px;
    border-radius: 10px;
  }

  .day-header-right {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .day-total-stat {
    font-family: 'Manrope', monospace;
    font-size: 13px;
    font-weight: 600;
    color: #475569;
  }

  .day-rate-badge {
    font-family: 'Manrope', sans-serif;
    font-size: 13px;
    font-weight: 700;
    padding: 2px 10px;
    border-radius: 12px;
  }

  .day-rate-badge.rate-perfect {
    background: #D1FAE5;
    color: #047857;
  }

  .day-rate-badge.rate-good {
    background: #DBEAFE;
    color: #1D4ED8;
  }

  .day-rate-badge.rate-warning {
    background: #FEF3C7;
    color: #B45309;
  }

  .day-rate-badge.rate-danger {
    background: #FFE4E6;
    color: #E11D48;
  }

  .chevron {
    color: #94A3B8;
  }

  /* Modal */
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: rgba(15, 23, 42, 0.4);
    backdrop-filter: blur(4px);
    z-index: 1000;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    animation: fadeIn 0.2s ease;
  }

  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

  .modal-sheet {
    background: white;
    width: 100%;
    max-width: 640px;
    max-height: 85vh;
    border-radius: 20px 20px 0 0;
    display: flex;
    flex-direction: column;
    animation: slideUp 0.25s ease;
  }

  @keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }

  .detail-sheet { max-height: 90vh; }

  .modal-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 20px 20px 16px;
    border-bottom: 1px solid #F1F5F9;
  }

  .modal-title {
    font-family: 'Manrope', sans-serif;
    font-size: 18px;
    font-weight: 700;
    color: #1E293B;
  }

  .modal-subtitle {
    font-size: 13px;
    color: #64748B;
    margin-top: 4px;
  }

  .modal-close-btn {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    border: none;
    background: #F1F5F9;
    color: #64748B;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.2s;
  }

  .modal-close-btn:hover { background: #E2E8F0; }

  .modal-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px 32px;
  }

  /* Filter Sheet */
  .filter-section-title {
    font-family: 'Manrope', sans-serif;
    font-size: 13px;
    font-weight: 700;
    color: #312E81;
    margin-bottom: 10px;
  }

  .quick-date-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .quick-date-btn {
    padding: 6px 12px;
    border-radius: 16px;
    border: none;
    background: #F1F5F9;
    color: #64748B;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .quick-date-btn:hover { background: #E2E8F0; }
  .quick-date-btn.active {
    background: #6366F1;
    color: white;
    box-shadow: 0 1px 4px rgba(99, 102, 241, 0.3);
  }

  .filter-input {
    height: 38px;
    padding: 0 12px;
    border-radius: 8px;
    border: none;
    background: #F1F5F9;
    color: #1E293B;
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    width: 100%;
  }

  .filter-input:focus {
    outline: none;
    background: #E2E8F0;
  }

  .filter-label {
    font-size: 11px;
    font-weight: 600;
    color: #94A3B8;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    margin-bottom: 4px;
  }

  .custom-date-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }

  .custom-date-field {
    display: flex;
    flex-direction: column;
  }

  .filter-sheet-actions {
    display: flex;
    gap: 12px;
    margin-top: 24px;
  }

  .btn-reset {
    padding: 10px 20px;
    border-radius: 8px;
    border: 1px solid #E2E8F0;
    background: white;
    color: #64748B;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-reset:hover { background: #F8FAFC; }

  .search-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 38px;
    padding: 0 16px;
    border-radius: 8px;
    border: none;
    background: #6366F1;
    color: white;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s;
    box-shadow: 0 2px 6px rgba(99, 102, 241, 0.3);
  }

  .search-btn:hover { background: #5558E3; }

  /* Detail List */
  .detail-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .detail-user-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    background: #F8FAFC;
    border-radius: 12px;
  }

  .user-avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: #EEF2FF;
    color: #6366F1;
    font-family: 'Manrope', sans-serif;
    font-size: 16px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .user-info {
    flex: 1;
    min-width: 0;
  }

  .user-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 4px;
  }

  .user-name {
    font-family: 'Manrope', sans-serif;
    font-size: 14px;
    font-weight: 700;
    color: #1E293B;
  }

  .user-status {
    font-size: 11px;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 8px;
  }

  .user-status.reported {
    background: #D1FAE5;
    color: #047857;
  }

  .user-status.not-reported {
    background: #FFE4E6;
    color: #E11D48;
  }

  .user-meta {
    font-size: 12px;
    color: #94A3B8;
    display: flex;
    align-items: center;
    gap: 4px;
    flex-wrap: wrap;
  }

  .meta-sep {
    color: #CBD5E1;
  }

  .user-clock {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    flex-shrink: 0;
  }

  .clock-in {
    font-family: 'Manrope', monospace;
    font-size: 13px;
    font-weight: 600;
    color: #475569;
  }

  .clock-out {
    font-family: 'Manrope', monospace;
    font-size: 12px;
    color: #94A3B8;
  }

  .no-clock {
    font-size: 12px;
    color: #E11D48;
  }
</style>
