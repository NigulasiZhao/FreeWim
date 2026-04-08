<script>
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
      <button class="refresh-btn" onclick={fetchData} disabled={loading}>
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
    <button class="filter-toggle-btn" onclick={() => (showFilterSheet = true)}>
      <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>
      </svg>
      筛选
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
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="empty-icon">
          <circle cx="12" cy="12" r="10"/>
          <polyline points="12 6 12 12 16 14"/>
        </svg>
        <p class="empty-title">暂无数据</p>
        <p class="empty-desc">{queryDate ? '该日期无打卡记录' : '请选择日期'}</p>
      </div>
    {:else}
      <!-- Table -->
      <div class="table-wrapper">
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
    <div class="modal-sheet filter-sheet" onclick={(e) => e.stopPropagation()}>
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
    background: #F8FAFC;
    font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
    color: #1E293B;
  }

  /* Header */
  .app-header {
    background: white;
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
    font-family: 'Manrope', sans-serif;
    font-size: 20px;
    font-weight: 700;
    color: #312E81;
    letter-spacing: -0.3px;
  }

  .refresh-btn {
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
    transition: background 0.2s, transform 0.2s;
  }

  .refresh-btn:hover { background: #E0E7FF; }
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

  .separator {
    color: #CBD5E1;
  }

  .device-label {
    color: #6366F1;
    font-weight: 600;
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
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .filter-toggle-btn:hover {
    background: #E0E7FF;
  }

  /* Filter Sheet */
  .filter-sheet .modal-body {
    padding-bottom: 32px;
  }

  .filter-section-title {
    font-family: 'Manrope', sans-serif;
    font-size: 13px;
    font-weight: 700;
    color: #312E81;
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
    border: 1px solid #E2E8F0;
    background: white;
    color: #64748B;
    font-family: 'Inter', sans-serif;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-reset:hover {
    background: #F8FAFC;
    border-color: #CBD5E1;
  }

  .filter-input,
  .filter-select {
    height: 38px;
    padding: 0 12px;
    border-radius: 8px;
    border: none;
    background: #F1F5F9;
    color: #1E293B;
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    transition: background 0.2s;
  }

  .filter-input:focus,
  .filter-select:focus {
    outline: none;
    background: #E2E8F0;
  }

  .search-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 38px;
    padding: 0 16px;
    border-radius: 8px;
    border: none;
    background: #6366F1;
    color: white;
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s, transform 0.15s;
    box-shadow: 0 2px 6px rgba(99, 102, 241, 0.3);
  }

  .search-btn:hover { background: #5558E3; }
  .search-btn:active { transform: scale(0.97); }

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

  @keyframes fadeIn {
    from { opacity: 0; }
    to { opacity: 1; }
  }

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

  @keyframes slideUp {
    from { transform: translateY(100%); }
    to { transform: translateY(0); }
  }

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

  .modal-close {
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
    flex-shrink: 0;
  }

  .modal-close:hover {
    background: #E2E8F0;
    color: #1E293B;
  }

  .modal-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px 32px;
  }
  .filter-bar {
    background: white;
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
    color: #CBD5E1;
    margin-bottom: 16px;
  }

  .empty-title {
    font-family: 'Manrope', sans-serif;
    font-size: 16px;
    font-weight: 600;
    color: #475569;
    margin-bottom: 4px;
  }

  .empty-desc {
    font-size: 13px;
    color: #94A3B8;
  }

  /* Table */
  .table-wrapper {
    background: white;
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  }

  .data-table {
    width: 100%;
    border-collapse: collapse;
  }

  .data-table th {
    background: #F8FAFC;
    padding: 14px 16px;
    text-align: left;
    font-size: 12px;
    font-weight: 600;
    color: #64748B;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    border-bottom: 1px solid #E2E8F0;
    white-space: nowrap;
  }

  .data-table th.sortable {
    cursor: pointer;
    user-select: none;
  }

  .data-table th.sortable:hover {
    background: #F1F5F9;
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
    color: #6366F1;
  }

  .data-table td {
    padding: 14px 16px;
    border-bottom: 1px solid #F1F5F9;
    font-size: 14px;
    color: #475569;
  }

  .data-table tr:last-child td {
    border-bottom: none;
  }

  .data-table tr:hover td {
    background: #FAFAFA;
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
    background: linear-gradient(135deg, #818CF8, #6366F1);
    color: white;
    font-family: 'Manrope', sans-serif;
    font-size: 13px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .name {
    font-weight: 600;
    color: #1E293B;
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
</style>
