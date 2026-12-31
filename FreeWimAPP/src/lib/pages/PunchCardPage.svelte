<script>
  import { pullToRefresh } from '../motion/pullToRefresh.js';
  import { sheetDrag } from '../motion/sheetDrag.js';
  import { onMount } from 'svelte';

  // ============================================================
  // Svelte 5 郑州打卡查询页面
  // Design: Architectural Minimalist - Soft Indigo/Violet
  // ============================================================

  // --- State ---
  let loading = $state(false);
  let items = $state([]);
  let sortColumn = $state(-1);
  let sortDirection = $state('asc');
  let showFilterSheet = $state(false);

  // Filters
  let queryDate = $state('');
  let selectedSn = $state('');

  // 设备列表 - 默认郑州
  const devices = [
    { sn: "COIV222160843", alias: "郑州" },
    { sn: "COIV222160836", alias: "武汉" },
    { sn: "COIV222160767", alias: "济南" },
    { sn: "COIV221860566", alias: "大厅西" },
    { sn: "COIV221860567", alias: "大厅东" },
    { sn: "COIV221860451", alias: "研发大楼负一楼" },
    { sn: "7384233540001", alias: "研发大楼一楼" }
  ];

  // Active device info
  let activeDevice = $derived(devices.find(d => d.sn === selectedSn) || devices[0]);

  // --- Helpers ---
  function formatTime(dateTimeStr) {
    if (!dateTimeStr) return '-';
    try {
      let date;
      if (typeof dateTimeStr === 'string' && dateTimeStr.includes('T')) {
        date = new Date(dateTimeStr.replace('T', ' '));
      } else {
        date = new Date(dateTimeStr);
      }
      if (isNaN(date.getTime())) return '-';
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      const seconds = String(date.getSeconds()).padStart(2, '0');
      return `${hours}:${minutes}:${seconds}`;
    } catch {
      return '-';
    }
  }

  function getInitials(name) {
    if (!name) return '?';
    return name[0].toUpperCase();
  }

  // --- API Call ---
  async function fetchData() {
    if (!queryDate || !selectedSn) return;

    loading = true;
    try {
      const url = `/api/AttendanceRecord/PunchCardQuery?date=${queryDate}&sn=${selectedSn}`;
      const response = await fetch(url);

      if (!response.ok) throw new Error('请求失败');

      const result = await response.json();

      if (result.ret === 0) {
        items = result.data.items || [];
        sortColumn = -1;
        sortDirection = 'asc';
      } else {
        throw new Error(result.msg || '查询失败');
      }
    } catch (err) {
      console.error('加载数据失败:', err);
      items = [];
    } finally {
      loading = false;
    }
  }

  // --- Sort ---
  function sortBy(column) {
    if (sortColumn === column) {
      sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
      sortColumn = column;
      sortDirection = 'asc';
    }

    const sorted = [...items].sort((a, b) => {
      let aValue, bValue;
      switch (column) {
        case 0:
          aValue = a.ename || '';
          bValue = b.ename || '';
          return sortDirection === 'asc'
            ? aValue.localeCompare(bValue, 'zh-CN')
            : bValue.localeCompare(aValue, 'zh-CN');
        case 1:
          aValue = a.startTime ? new Date(a.startTime).getTime() : 0;
          bValue = b.startTime ? new Date(b.startTime).getTime() : 0;
          return sortDirection === 'asc' ? aValue - bValue : bValue - aValue;
        case 2:
          aValue = a.endTime ? new Date(a.endTime).getTime() : 0;
          bValue = b.endTime ? new Date(b.endTime).getTime() : 0;
          return sortDirection === 'asc' ? aValue - bValue : bValue - aValue;
        default:
          return 0;
      }
    });

    items = sorted;
  }

  function getSortIcon(column) {
    if (sortColumn !== column) return 'sort';
    return sortDirection === 'asc' ? 'sort-up' : 'sort-down';
  }

  // Format date as YYYY-MM-DD using local time
  function fmtDate(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // --- Init ---
  function initDate() {
    const today = new Date();
    queryDate = fmtDate(today);
  }

  // Search with filter
  function search() {
    showFilterSheet = false;
    fetchData();
  }

  // Reset filters
  function resetFilters() {
    selectedSn = devices[0].sn;
    queryDate = fmtDate(new Date());
  }

  // Load on mount
  onMount(() => {
    initDate();
    selectedSn = devices[0].sn; // 默认郑州
    fetchData();
  });
</script>

<!-- ============================================================
  Main Layout
============================================================ -->
<div class="app-shell">
  <!-- Header -->
  <header class="app-header">
    <div class="header-inner">
      <h1 class="header-title">打卡查询</h1>
      <button class="refresh-btn lg-glass" onclick={fetchData} disabled={loading}>
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class:spinning={loading} aria-label="刷新">
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
          <path d="M21 3v5h-5"/>
        </svg>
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
      <span>{queryDate}</span>
      <span class="separator">·</span>
      <span class="device-label">{activeDevice.alias}</span>
    </div>
    <button class="filter-toggle-btn lg-glass" onclick={() => (showFilterSheet = true)}>
      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
      </svg>
      筛选
    </button>
  </div>

  <!-- Content -->
  <main class="content-area" use:pullToRefresh={{ onRefresh: fetchData }}>
    {#if loading}
      <div class="loading-state">
        <div class="spinner"></div>
        <span>加载中...</span>
      </div>
    {:else if items.length === 0}
      <div class="empty-state">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="empty-icon">
          <circle cx="12" cy="12" r="10"/>
          <polyline points="12 6 12 12 16 14"/>
        </svg>
        <p class="empty-title">暂无数据</p>
        <p class="empty-desc">{queryDate ? '该日期无打卡记录' : '请选择日期'}</p>
      </div>
    {:else}
      <!-- Table -->
      <div class="table-wrapper lg-glass">
        <table class="data-table">
          <thead>
            <tr>
              <th class="sortable" onclick={() => sortBy(0)}>
                <span>姓名</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="sort-icon {getSortIcon(0)}">
                  {#if getSortIcon(0) === 'sort-up'}
                    <polyline points="18 15 12 9 6 15"/>
                  {:else if getSortIcon(0) === 'sort-down'}
                    <polyline points="6 9 12 15 18 9"/>
                  {:else}
                    <polyline points="8 9 12 5 16 9"/>
                    <polyline points="8 15 12 19 16 15"/>
                  {/if}
                </svg>
              </th>
              <th class="sortable" onclick={() => sortBy(1)}>
                <span>上班时间</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="sort-icon {getSortIcon(1)}">
                  {#if getSortIcon(1) === 'sort-up'}
                    <polyline points="18 15 12 9 6 15"/>
                  {:else if getSortIcon(1) === 'sort-down'}
                    <polyline points="6 9 12 15 18 9"/>
                  {:else}
                    <polyline points="8 9 12 5 16 9"/>
                    <polyline points="8 15 12 19 16 15"/>
                  {/if}
                </svg>
              </th>
              <th class="sortable" onclick={() => sortBy(2)}>
                <span>下班时间</span>
                <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="sort-icon {getSortIcon(2)}">
                  {#if getSortIcon(2) === 'sort-up'}
                    <polyline points="18 15 12 9 6 15"/>
                  {:else if getSortIcon(2) === 'sort-down'}
                    <polyline points="6 9 12 15 18 9"/>
                  {:else}
                    <polyline points="8 9 12 5 16 9"/>
                    <polyline points="8 15 12 19 16 15"/>
                  {/if}
                </svg>
              </th>
            </tr>
          </thead>
          <tbody>
            {#each items as item, i}
              <tr key={item.ename + '-' + i}>
                <td class="name-cell">
                  <div class="avatar">{getInitials(item.ename)}</div>
                  <span class="name">{item.ename || '-'}</span>
                </td>
                <td class="time-cell font-mono">{formatTime(item.startTime)}</td>
                <td class="time-cell font-mono">{formatTime(item.endTime)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  </main>
</div>

<!-- Filter Sheet Modal -->
{#if showFilterSheet}
  <div class="modal-overlay" onclick={() => (showFilterSheet = false)}>
    <div use:sheetDrag class="modal-sheet filter-sheet" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <div class="modal-title-group">
          <h2 class="modal-title">筛选条件</h2>
        </div>
        <button class="modal-close" onclick={() => (showFilterSheet = false)}>
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
      <div class="modal-body">
        <!-- Date -->
        <div class="filter-section-title">日期</div>
        <input type="date" class="filter-input" style="width: 100%;" bind:value={queryDate} />

        <!-- Device -->
        <div class="filter-section-title" style="margin-top: 20px;">设备</div>
        <select class="filter-select" style="width: 100%;" bind:value={selectedSn}>
          {#each devices as device}
            <option value={device.sn}>{device.alias}</option>
          {/each}
        </select>

        <!-- Actions -->
        <div class="filter-sheet-actions">
          <button class="btn-reset" onclick={resetFilters}>
            重置
          </button>
          <button class="search-btn" style="flex: 1;" onclick={search}>
            应用筛选
          </button>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
  /* ============================================================
   Design System: Architectural Minimalist
   Colors: Soft Indigo/Violet
   ============================================================ */

  :global(*) {
    box-sizing: border-box;
  }

  .app-shell {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    background: var(--a-bg);
    font-family: var(--a-font);
    color: var(--a-label);
  }

  /* Header */
  .app-header {
    background: var(--lg-card-bg);
    box-shadow: 0 1px 3px rgba(0,0,0,0.06);
    position: sticky;
    top: 0;
    z-index: 100;
  }

  .header-inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 16px 20px 12px;
  }

  .header-title {
    font-family: var(--a-font);
    font-size: 20px;
    font-weight: 700;
    color: var(--a-label);
    letter-spacing: -0.3px;
  }

  .refresh-btn {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    border: none;
    background: var(--a-tint-bg);
    color: var(--a-tint);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: background 0.2s, transform 0.2s;
  }

  .refresh-btn:hover { background: var(--a-tint-bg-strong); }
  .refresh-btn:active { transform: scale(0.95); }
  .refresh-btn:disabled { opacity: 0.6; cursor: not-allowed; }

  .spinning {
    animation: spin 1s linear infinite;
  }

  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }

  /* Filter Bar (compact mobile) */
  .filter-bar {
    background: var(--lg-card-bg);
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
    color: var(--a-secondary);
    font-family: 'Manrope', monospace;
  }

  .separator {
    color: var(--a-border);
  }

  .device-label {
    color: var(--a-tint);
    font-weight: 600;
  }

  .filter-toggle-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 14px;
    border-radius: 20px;
    border: none;
    background: var(--a-tint-bg);
    color: var(--a-tint);
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .filter-toggle-btn:hover {
    background: var(--a-tint-bg-strong);
  }

  /* Filter Sheet */
  .filter-sheet .modal-body {
    padding-bottom: 32px;
  }

  .filter-section-title {
    font-family: var(--a-font);
    font-size: 13px;
    font-weight: 700;
    color: var(--a-label);
    margin-bottom: 10px;
  }

  .filter-sheet-actions {
    display: flex;
    gap: 12px;
    margin-top: 24px;
  }

  .btn-reset {
    padding: 10px 20px;
    border-radius: 8px;
    border: 1px solid var(--a-sep);
    background: var(--lg-card-bg);
    color: var(--a-secondary);
    font-family: 'Inter', sans-serif;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-reset:hover {
    background: var(--a-bg);
    border-color: var(--a-border);
  }

  .filter-input,
  .filter-select {
    height: 38px;
    padding: 0 12px;
    border-radius: 8px;
    border: none;
    background: var(--a-fill);
    color: var(--a-label);
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    transition: background 0.2s;
  }

  .filter-input:focus,
  .filter-select:focus {
    outline: none;
    background: var(--a-sep);
  }

  .search-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 38px;
    padding: 0 16px;
    border-radius: 8px;
    border: none;
    background: var(--a-tint);
    color: white;
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s, transform 0.15s;
    box-shadow: 0 2px 6px rgba(0, 122, 255, 0.18);
  }

  .search-btn:hover { background: var(--a-tint); }
  .search-btn:active { transform: scale(0.97); }

  /* Modal */
  .modal-overlay {
    position: fixed;
    inset: 0;
    background: var(--a-scrim);
    backdrop-filter: blur(4px);
    z-index: 1000;
    display: flex;
    align-items: flex-end;
    justify-content: center;
    animation: fadeIn 0.2s ease;
  }

  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

  .modal-sheet {
    background: var(--lg-card-bg);
    width: 100%;
    max-width: 640px;
    max-height: 85vh;
    border-radius: 20px 20px 0 0;
    display: flex;
    flex-direction: column;
    animation: slideUp 0.25s ease;
  }

  @keyframes slideUp {
    from { transform: translateY(100%); }
    to { transform: translateY(0); }
  }

  .modal-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    padding: 20px 20px 16px;
    border-bottom: 1px solid var(--a-fill);
  }

  .modal-title {
    font-family: var(--a-font);
    font-size: 18px;
    font-weight: 700;
    color: var(--a-label);
  }

  .modal-close {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    border: none;
    background: var(--a-fill);
    color: var(--a-secondary);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    transition: all 0.2s;
    flex-shrink: 0;
  }

  .modal-close:hover {
    background: var(--a-sep);
    color: var(--a-label);
  }

  .modal-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px 32px;
  }
  .filter-bar {
    background: var(--lg-card-bg);
    padding: 12px 20px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    box-shadow: 0 1px 3px rgba(0,0,0,0.06);
  }

  /* Content Area */
  .content-area {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px;
  }

  /* Loading State */
  .loading-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 60px 20px;
    color: var(--a-secondary);
    font-size: 14px;
  }

  .spinner {
    width: 36px;
    height: 36px;
    border: 3px solid var(--a-sep);
    border-top-color: var(--a-tint);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  /* Empty State */
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 60px 20px;
    text-align: center;
  }

  .empty-icon {
    color: var(--a-border);
    margin-bottom: 16px;
  }

  .empty-title {
    font-family: var(--a-font);
    font-size: 16px;
    font-weight: 600;
    color: var(--a-label-2);
    margin-bottom: 4px;
  }

  .empty-desc {
    font-size: 13px;
    color: var(--a-tertiary);
  }

  /* Table */
  .table-wrapper {
    background: var(--lg-card-bg);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
  }

  .data-table th {
    background: var(--a-bg);
    padding: 14px 16px;
    text-align: left;
    font-size: 12px;
    font-weight: 600;
    color: var(--a-secondary);
    text-transform: uppercase;
    letter-spacing: 0.5px;
    border-bottom: 1px solid var(--a-sep);
    white-space: nowrap;
  }

  .data-table th.sortable {
    cursor: pointer;
    user-select: none;
  }

  .data-table th.sortable:hover {
    background: var(--a-fill);
  }

  .data-table th span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .sort-icon {
    opacity: 0.4;
    transition: opacity 0.2s;
  }

  .sort-icon.sort-up,
  .sort-icon.sort-down {
    opacity: 1;
    color: var(--a-tint);
  }

  .data-table td {
    padding: 14px 16px;
    border-bottom: 1px solid var(--a-fill);
    font-size: 14px;
    color: var(--a-label-2);
  }

  .data-table tr:last-child td {
    border-bottom: none;
  }

  .data-table tr:hover td {
    background: var(--a-card-2);
  }

  .name-cell {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .avatar {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: var(--a-tint);
    color: white;
    font-family: var(--a-font);
    font-size: 13px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .name {
    font-weight: 600;
    color: var(--a-label);
  }

  .time-cell {
    font-family: 'Manrope', monospace;
    font-size: 13px;
  }

  .font-mono {
    font-family: 'Manrope', monospace;
  }

  /* Responsive */
  @media (max-width: 400px) {
    .filter-bar {
      padding: 10px 16px;
    }

    .content-area {
      padding: 12px 16px;
    }

    .data-table th,
    .data-table td {
      padding: 12px;
    }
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


  .table-wrapper { background: var(--lg-card-bg); border-radius: 20px; overflow: hidden; box-shadow: var(--lg-shadow-card); }
  .data-table thead th { background: var(--lg-pill-bg); color: var(--a-secondary); font-weight: 600; font-size: 11.5px; letter-spacing: 0.01em; border-bottom: 0.5px solid var(--a-sep); padding: 12px 10px; }
  .data-table tbody td { border-bottom: 0.5px solid var(--a-sep); color: var(--a-label); }
  .data-table tbody tr:last-child td { border-bottom: none; }
  .data-table tbody tr:hover { background: var(--a-fill); }
  .avatar { background: var(--a-tint-bg); color: var(--a-tint); font-weight: 600; }
  .name { color: var(--a-label); font-weight: 600; }
  .time-cell { color: var(--a-label); font-family: var(--a-mono); font-variant-numeric: tabular-nums; }
  .sort-icon { color: var(--a-tertiary); }
  th.sortable:hover .sort-icon { color: var(--a-tint); }
</style>
