<script>
  import { pullToRefresh } from '../motion/pullToRefresh.js';
  import { sheetDrag } from '../motion/sheetDrag.js';
  import { untrack } from 'svelte';
  import { onMount } from 'svelte';

  // ============================================================
  // Work Hours Ranking Page
  // ============================================================

  let loading = $state(false);
  let items = $state([]);
  let page = $state(1);
  let pageSize = $state(50);
  let hasMore = $state(true);
  let nextIndex = $state(0);  // 全局唯一索引

  // Filters
  let startDate = $state('');
  let endDate = $state('');
  let orgName = $state('');
  let userName = $state('');
  let useAdvanced = $state(true);

  // Sheet states
  let showFilterSheet = $state(false);
  let selectedItem = $state(null);
  let showDetailModal = $state(false);
  let detailLoading = $state(false);
  let detailData = $state([]);

  // Quick date range
  let quickDateRange = $state('year');
  let showCustomDatePicker = $state(false);
  let customStartDate = $state('');
  let customEndDate = $state('');

  const quickDateOptions = [
    { value: 'year', label: '本年' },
    { value: 'month', label: '本月' },
    { value: 'lastMonth', label: '上月' },
    { value: 'week', label: '本周' },
    { value: '7d', label: '近7天' },
    { value: '30d', label: '近30天' },
    { value: 'custom', label: '自定义' },
  ];

  // Active filter count
  let activeFilterCount = $derived(
    (quickDateRange !== 'year' ? 1 : 0) +
    (orgName ? 1 : 0) +
    (userName ? 1 : 0)
  );

  // ---- Helpers ----
  function getRankClass(rank) {
    if (rank === 1) return 'rank-gold';
    if (rank === 2) return 'rank-silver';
    if (rank === 3) return 'rank-bronze';
    return '';
  }

  function getRankLabel(rank) {
    if (!rank) return '-';
    return rank <= 3 ? '#' + rank : rank;
  }

  // Format date as YYYY-MM-DD using local time
  function fmtDate(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  // Apply quick date range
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
      case 'year':
        s = new Date(now.getFullYear(), 0, 1);
        e = new Date(now.getFullYear(), 11, 31);
        break;
      case 'month':
        s = new Date(now.getFullYear(), now.getMonth(), 1);
        e = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        break;
      case 'lastMonth':
        s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        e = new Date(now.getFullYear(), now.getMonth(), 0);
        break;
      case 'week':
        const day = now.getDay() || 7;
        s = new Date(now);
        s.setDate(now.getDate() - day + 1);
        e = new Date(s);
        e.setDate(s.getDate() + 6);
        break;
      case '7d':
        s = new Date(now);
        s.setDate(now.getDate() - 6);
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

  // Init dates
  function initDates() {
    const now = new Date();
    const year = now.getFullYear();
    // 用本地日期避免时区偏移
    const s = new Date(year, 0, 1);
    startDate = fmtDate(s);

    if (useAdvanced) {
      // 高级模式：当前年的第一天到前一天
      const y = new Date(now);
      y.setDate(now.getDate() - 1);
      endDate = fmtDate(y);
    } else {
      // 普通模式：当前年的第一天到最后一天
      const e = new Date(year, 11, 31);
      endDate = fmtDate(e);
    }
  }

  // Fetch data
  async function fetchData(isReset = false) {
    if (loading || (!isReset && !hasMore)) return;

    // 立即递增页码（防止多次调用时使用相同页码）
    if (isReset) {
      page = 1;
      hasMore = true;
      items = [];
    } else {
      page++;
    }
    loading = true;

    try {
      const apiUrl = useAdvanced
        ? '/api/AttendanceRecord/AdvancedWorkHoursStatistics'
        : '/api/AttendanceRecord/RankingOfWorkingHours';

      const reqBody = {
        startTime: startDate,
        endTime: endDate,
        orgName: orgName || null,
        userName: userName || null,
        page: page,
        rows: pageSize
      };
      console.log('WorkHours API call:', apiUrl, reqBody);
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqBody)
      });

      if (!res.ok) throw new Error('请求失败');
      const data = await res.json();

      // Handle both array response and object with rows
      const resultData = Array.isArray(data) ? data : (data.Response || data.rows || []);
      console.log('WorkHours API response:', data, resultData);

      if (isReset) {
        items = resultData.map((item, idx) => ({ ...item, _index: idx }));
        nextIndex = resultData.length;
      } else {
        const newItems = resultData.map((item, idx) => ({ ...item, _index: nextIndex + idx }));
        items = [...items, ...newItems];
        nextIndex += resultData.length;
      }

      if (!resultData || resultData.length === 0) {
        hasMore = false;
      } else if (resultData.length < pageSize) {
        hasMore = false;
      } else {
        hasMore = true;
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
    fetchData(true);
  }

  function loadMore() {
    if (!loading && hasMore) fetchData(false);
  }

  async function openDetail(item) {
    selectedItem = item;
    showDetailModal = true;
    detailLoading = true;
    detailData = [];

    try {
      const res = await fetch('/api/AttendanceRecord/GetUserClockInDetails', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: item.userId,
          userName: item.userName,
          startTime: startDate,
          endTime: endDate
        })
      });

      if (!res.ok) throw new Error('请求失败');
      detailData = await res.json();
    } catch (err) {
      console.error('加载详情失败:', err);
    } finally {
      detailLoading = false;
    }
  }

  function closeDetail() {
    showDetailModal = false;
    selectedItem = null;
    detailData = [];
  }

  function formatHours(val) {
    if (!val) return '0.0';
    return Number(val).toFixed(1);
  }

  // Init on mount
  onMount(() => {
    initDates();
    fetchData(true);
  });

  // Reload when mode switches
  function onModeToggle() {
    useAdvanced = !useAdvanced;
    initDates();
    fetchData(true);
  }
</script>

<div class="page-shell">
  <!-- Header -->
  <header class="app-header">
    <div class="header-inner">
      <h1 class="header-title">工时排行榜</h1>
      <!-- Mode Toggle -->
      <div class="mode-toggle-inline">
        <span class:active={!useAdvanced} onclick={() => { useAdvanced = false; initDates(); fetchData(true); }}>普通</span>
        <button class="toggle-switch" class:on={useAdvanced} onclick={onModeToggle}>
          <span class="toggle-knob"></span>
        </button>
        <span class:active={useAdvanced} onclick={() => { useAdvanced = true; initDates(); fetchData(true); }}>高级</span>
      </div>
      <button class="icon-btn lg-glass" onclick={search} disabled={loading} title="刷新">
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class:spinning={loading}>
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
      <span>{startDate} ~ {endDate}</span>
    </div>
    <button class="filter-toggle-btn lg-glass" onclick={() => (showFilterSheet = true)}>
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
  <main class="content-area" use:pullToRefresh={{ onRefresh: () => fetchData(true) }}>
    {#if loading && items.length === 0}
      <div class="loading-state">
        <div class="spinner"></div>
        <span>加载中...</span>
      </div>
    {:else if items.length === 0}
      <div class="empty-state">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
          <circle cx="9" cy="7" r="4"/>
          <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
          <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
        </svg>
        <p class="empty-title">暂无数据</p>
        <p class="empty-desc">请尝试调整筛选条件</p>
      </div>
    {:else}
      <!-- Stats Mode -->
      {#if !useAdvanced}
        <div class="rank-list">
          {#each items as item, i (item._index ?? i)}
            <button class="rank-card lg-glass" onclick={() => openDetail(item)}>
              <div class="rank-left">
                <div class="rank-num {getRankClass(item.workRank)}">
                  {getRankLabel(item.workRank)}
                </div>
              </div>
              <div class="rank-body">
                <div class="rank-header">
                  <span class="rank-name">{item.userName}</span>
                  <span class="rank-dept">{item.orgName}</span>
                </div>
                <div class="rank-stats">
                  <div class="stat-item">
                    <span class="stat-val primary">{formatHours(item.totalWorkHours)}</span>
                    <span class="stat-label">总工时</span>
                  </div>
                  <div class="stat-divider"></div>
                  <div class="stat-item">
                    <span class="stat-val accent">{formatHours(item.totalOvertime)}</span>
                    <span class="stat-label">加班</span>
                  </div>
                  <div class="stat-divider"></div>
                  <div class="stat-item">
                    <span class="stat-val">{item.workSurpassedPercent || 0}%</span>
                    <span class="stat-label">超越</span>
                  </div>
                </div>
              </div>
              <div class="rank-arrow">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </div>
            </button>
          {/each}
        </div>
      {:else}
        <!-- Advanced Stats Mode -->
        <div class="rank-list">
          {#each items as item, i (item._index ?? i)}
            <button class="rank-card lg-glass" onclick={() => openDetail(item)}>
              <div class="rank-body">
                <div class="rank-header">
                  <span class="rank-name">{item.userName}</span>
                  <span class="rank-dept">{item.orgName}</span>
                </div>
                <div class="adv-stats-grid">
                  <div class="adv-stat">
                    <span class="adv-val">{item.actualAttendanceDays || 0}</span>
                    <span class="adv-label">出勤天数</span>
                  </div>
                  <div class="adv-stat">
                    <span class="adv-val">{item.totalOvertimeHours ? formatHours(item.totalOvertimeHours) : '0.0'}</span>
                    <span class="adv-label">加班时长</span>
                  </div>
                  <div class="adv-stat">
                    <span class="adv-val primary">{item.totalActualWorkHours ? formatHours(item.totalActualWorkHours) : '0.0'}</span>
                    <span class="adv-label">实际工时</span>
                  </div>
                  <div class="adv-stat">
                    <span class="adv-val">{item.dailyAvgWorkHours ? formatHours(item.dailyAvgWorkHours) : '0.0'}</span>
                    <span class="adv-label">日均</span>
                  </div>
                </div>
              </div>
              <div class="rank-arrow">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="9 18 15 12 9 6"/>
                </svg>
              </div>
            </button>
          {/each}
        </div>
      {/if}

      <!-- Load More -->
      {#if hasMore}
        <div class="load-more">
          <button class="load-more-btn" onclick={loadMore} disabled={loading}>
            {#if loading}
              <div class="spinner small"></div> 加载中...
            {:else}
              加载更多
            {/if}
          </button>
        </div>
      {:else}
        <div class="no-more">没有更多数据了</div>
      {/if}
    {/if}
  </main>
</div>

<!-- Filter Sheet -->
{#if showFilterSheet}
  <div class="modal-overlay" onclick={() => (showFilterSheet = false)}>
    <div use:sheetDrag class="modal-sheet" onclick={(e) => e.stopPropagation()}>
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
            <button class="quick-date-btn lg-glass" class:active={quickDateRange === opt.value} onclick={() => applyQuickRange(opt.value)}>
              {opt.label}
            </button>
          {/each}
        </div>

        <div class="filter-section-title" style="margin-top: 20px;">部门</div>
        <input type="text" class="filter-input" style="width: 100%;" placeholder="输入部门名称" bind:value={orgName} />

        <div class="filter-section-title" style="margin-top: 16px;">姓名</div>
        <input type="text" class="filter-input" style="width: 100%;" placeholder="输入姓名" bind:value={userName} />

        <div class="filter-sheet-actions">
          <button class="btn-reset" onclick={() => { orgName = ''; userName = ''; quickDateRange = 'year'; applyQuickRange('year'); }}>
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
    <div use:sheetDrag class="modal-sheet" onclick={(e) => e.stopPropagation()}>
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
  <div class="modal-overlay" onclick={closeDetail}>
    <div use:sheetDrag class="modal-sheet detail-sheet" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <div class="modal-title-group">
          <h2 class="modal-title">{selectedItem?.userName || ''}</h2>
          <p class="modal-subtitle">{selectedItem?.orgName || ''} · 考勤详情</p>
        </div>
        <button class="modal-close-btn" onclick={closeDetail}>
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
            <p class="empty-title">暂无数据</p>
          </div>
        {:else}
          <!-- Summary Cards -->
          {@const totalDays = detailData.filter(d => d.workHours > 0).length}
          {@const totalHours = detailData.reduce((sum, d) => sum + (d.workHours || 0), 0)}
          {@const totalOt = detailData.reduce((sum, d) => sum + (d.workOvertime || 0), 0)}
          <div class="detail-stats-grid">
            <div class="detail-stat-card">
              <span class="detail-stat-val">{totalDays}</span>
              <span class="detail-stat-label">打卡天数</span>
            </div>
            <div class="detail-stat-card">
              <span class="detail-stat-val primary">{totalHours.toFixed(1)}</span>
              <span class="detail-stat-label">总工时</span>
            </div>
            <div class="detail-stat-card">
              <span class="detail-stat-val accent">{(totalOt / 60).toFixed(1)}</span>
              <span class="detail-stat-label">总加班(h)</span>
            </div>
          </div>

          <!-- Daily List -->
          <div class="detail-list">
            {#each detailData as day}
              <div class="detail-row">
                <div class="detail-date">
                  <span class="detail-date-text">{day.clockInDate?.substring(5) || ''}</span>
                  <span class="detail-day">{day.dayOfWeek || ''}</span>
                </div>
                <div class="detail-info">
                  <span class="detail-hours {day.workHours > 0 ? 'has-data' : ''}">{day.workHours ? day.workHours.toFixed(1) + 'h' : '-'}</span>
                  <span class="detail-ot">{(day.workOvertime ? (day.workOvertime / 60).toFixed(1) + 'h' : '-')}</span>
                </div>
                <div class="detail-status">
                  {#if day.isRest === '1'}
                    <span class="status-tag rest">休息</span>
                  {:else if day.isAbsenteeism === '1'}
                    <span class="status-tag danger">旷工</span>
                  {:else}
                    {@const badges = []}
                    {#if day.isLate === '1'}{badges.push('迟到')}{/if}
                    {#if day.isEarly === '1'}{badges.push('早退')}{/if}
                    {#if day.isOut === '1'}{badges.push('出差')}{/if}
                    {#if badges.length > 0}
                      {#each badges as badge}
                        <span class="status-tag">{badge}</span>
                      {/each}
                    {:else}
                      <span class="status-tag success">正常</span>
                    {/if}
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
    background: var(--a-bg);
    font-family: var(--a-font);
    color: var(--a-label);
  }

  .app-header {
    background: var(--lg-card-bg);
    box-shadow: 0 1px 3px rgba(0,0,0,0.06);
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
  }

  .icon-btn {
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
    transition: background 0.2s;
  }

  .icon-btn:hover { background: var(--a-tint-bg-strong); }
  .icon-btn:disabled { opacity: 0.6; cursor: not-allowed; }

  .spinning { animation: spin 1s linear infinite; }
  @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }

  /* Mode Toggle Inline */
  .mode-toggle-inline {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .mode-toggle-inline span {
    font-size: 13px;
    color: var(--a-tertiary);
    font-weight: 500;
    cursor: pointer;
    transition: color 0.2s;
  }

  .mode-toggle-inline span.active {
    color: var(--a-tint);
    font-weight: 600;
  }

  .toggle-switch {
    width: 44px;
    height: 24px;
    border-radius: 12px;
    border: none;
    background: var(--a-sep);
    cursor: pointer;
    position: relative;
    transition: background 0.3s;
  }

  .toggle-switch.on {
    background: var(--a-tint);
  }

  .toggle-knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--lg-card-bg);
    box-shadow: 0 1px 3px rgba(0,0,0,0.2);
    transition: transform 0.3s;
  }

  .toggle-switch.on .toggle-knob {
    transform: translateX(20px);
  }

  /* Filter Bar */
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

  .filter-toggle-btn {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 14px;
    border-radius: 20px;
    border: none;
    background: var(--a-tint-bg);
    color: var(--a-tint);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    position: relative;
    transition: background 0.2s;
  }

  .filter-toggle-btn:hover { background: var(--a-tint-bg-strong); }

  .filter-count-badge {
    position: absolute;
    top: -4px;
    right: -4px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--a-tint);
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

  /* Loading/Empty */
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

  .spinner.small {
    width: 16px;
    height: 16px;
    border-width: 2px;
    display: inline-block;
    margin-right: 8px;
    vertical-align: middle;
  }

  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 60px 20px;
    text-align: center;
    color: var(--a-border);
  }

  .empty-title {
    font-family: var(--a-font);
    font-size: 16px;
    font-weight: 600;
    color: var(--a-label-2);
    margin-top: 16px;
    margin-bottom: 4px;
  }

  .empty-desc {
    font-size: 13px;
    color: var(--a-tertiary);
  }

  /* Rank List */
  .rank-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .rank-card {
    background: var(--lg-card-bg);
    border-radius: 14px;
    padding: 14px;
    display: flex;
    align-items: center;
    gap: 12px;
    border: none;
    cursor: pointer;
    text-align: left;
    width: 100%;
    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
    transition: transform 0.15s, box-shadow 0.2s;
  }

  .rank-card:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(0,0,0,0.08);
  }

  .rank-left {
    flex-shrink: 0;
  }

  .rank-num {
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: var(--a-fill);
    color: var(--a-secondary);
    font-family: var(--a-font);
    font-size: 14px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .rank-num.rank-gold {
    background: linear-gradient(135deg, #FFD700, #FFA500);
    color: white;
    box-shadow: 0 2px 8px rgba(255, 165, 0, 0.4);
  }

  .rank-num.rank-silver {
    background: linear-gradient(135deg, #C0C0C0, #A8A8A8);
    color: white;
    box-shadow: 0 2px 8px rgba(168, 168, 168, 0.4);
  }

  .rank-num.rank-bronze {
    background: linear-gradient(135deg, #CD7F32, #B8860B);
    color: white;
    box-shadow: 0 2px 8px rgba(205, 127, 50, 0.4);
  }

  .rank-body {
    flex: 1;
    min-width: 0;
  }

  .rank-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 8px;
  }

  .rank-name {
    font-family: var(--a-font);
    font-size: 15px;
    font-weight: 700;
    color: var(--a-label);
  }

  .rank-dept {
    font-size: 12px;
    color: var(--a-tertiary);
  }

  .rank-stats {
    display: flex;
    align-items: center;
    gap: 0;
  }

  .stat-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    flex: 1;
  }

  .stat-val {
    font-family: var(--a-font);
    font-size: 14px;
    font-weight: 700;
    color: var(--a-label-2);
  }

  .stat-val.primary { color: var(--a-tint); }
  .stat-val.accent { color: var(--a-orange); }

  .stat-label {
    font-size: 10px;
    color: var(--a-tertiary);
    margin-top: 2px;
  }

  .stat-divider {
    width: 1px;
    height: 24px;
    background: var(--a-fill);
  }

  .rank-arrow {
    color: var(--a-border);
    flex-shrink: 0;
  }

  /* Advanced Stats */
  .adv-stats-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
  }

  .adv-stat {
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .adv-val {
    font-family: var(--a-font);
    font-size: 13px;
    font-weight: 700;
    color: var(--a-label-2);
  }

  .adv-val.primary { color: var(--a-tint); }

  .adv-label {
    font-size: 10px;
    color: var(--a-tertiary);
    margin-top: 2px;
  }

  /* Load More */
  .load-more {
    padding: 16px 0;
  }

  .load-more-btn {
    width: 100%;
    padding: 12px;
    border-radius: 10px;
    border: none;
    background: var(--lg-card-bg);
    color: var(--a-tint);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 1px 3px rgba(0,0,0,0.08);
    transition: background 0.2s;
  }

  .load-more-btn:hover:not(:disabled) { background: var(--a-tint-bg); }
  .load-more-btn:disabled { opacity: 0.6; cursor: not-allowed; }

  .no-more {
    text-align: center;
    padding: 16px;
    font-size: 13px;
    color: var(--a-tertiary);
  }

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

  @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }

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

  @keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }

  .detail-sheet {
    max-height: 90vh;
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

  .modal-subtitle {
    font-size: 13px;
    color: var(--a-secondary);
    margin-top: 4px;
  }

  .modal-close-btn {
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
  }

  .modal-close-btn:hover { background: var(--a-sep); }

  .modal-body {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px 32px;
  }

  /* Filter Sheet */
  .filter-section-title {
    font-family: var(--a-font);
    font-size: 13px;
    font-weight: 700;
    color: var(--a-label);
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
    background: var(--a-fill);
    color: var(--a-secondary);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .quick-date-btn:hover { background: var(--a-sep); }
  .quick-date-btn.active {
    background: var(--a-tint);
    color: white;
    box-shadow: 0 1px 4px rgba(0, 122, 255, 0.18);
  }

  .filter-input {
    height: 38px;
    padding: 0 12px;
    border-radius: 8px;
    border: none;
    background: var(--a-fill);
    color: var(--a-label);
    font-family: 'Inter', sans-serif;
    font-size: 13px;
  }

  .filter-input:focus {
    outline: none;
    background: var(--a-sep);
  }

  .filter-label {
    font-size: 11px;
    font-weight: 600;
    color: var(--a-tertiary);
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
    border: 1px solid var(--a-sep);
    background: var(--lg-card-bg);
    color: var(--a-secondary);
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .btn-reset:hover { background: var(--a-bg); }

  .search-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 38px;
    padding: 0 16px;
    border-radius: 8px;
    border: none;
    background: var(--a-tint);
    color: white;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s;
    box-shadow: 0 2px 6px rgba(0, 122, 255, 0.18);
  }

  .search-btn:hover { background: var(--a-tint); }

  /* Detail Modal */
  .detail-stats-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin-bottom: 20px;
  }

  .detail-stat-card {
    background: var(--a-bg);
    border-radius: 12px;
    padding: 14px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .detail-stat-val {
    font-family: var(--a-font);
    font-size: 22px;
    font-weight: 800;
    color: var(--a-label-2);
  }

  .detail-stat-val.primary { color: var(--a-tint); }
  .detail-stat-val.accent { color: var(--a-orange); }

  .detail-stat-label {
    font-size: 11px;
    color: var(--a-tertiary);
    margin-top: 4px;
  }

  .detail-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .detail-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    background: var(--a-bg);
    border-radius: 10px;
  }

  .detail-date {
    display: flex;
    flex-direction: column;
    min-width: 44px;
  }

  .detail-date-text {
    font-family: 'Manrope', monospace;
    font-size: 13px;
    font-weight: 600;
    color: var(--a-label-2);
  }

  .detail-day {
    font-size: 11px;
    color: var(--a-tertiary);
  }

  .detail-info {
    flex: 1;
    display: flex;
    gap: 12px;
    justify-content: center;
  }

  .detail-hours {
    font-family: var(--a-font);
    font-size: 14px;
    font-weight: 700;
    color: var(--a-tertiary);
  }

  .detail-hours.has-data { color: var(--a-tint); }

  .detail-ot {
    font-family: var(--a-font);
    font-size: 13px;
    color: var(--a-orange);
  }

  .detail-status {
    display: flex;
    gap: 4px;
    flex-wrap: wrap;
  }

  .status-tag {
    padding: 2px 8px;
    border-radius: 12px;
    font-size: 10px;
    font-weight: 600;
    background: var(--a-fill);
    color: var(--a-secondary);
  }

  .status-tag.rest { background: var(--a-fill); color: var(--a-tertiary); }
  .status-tag.danger { background: var(--a-red-bg); color: var(--a-red-text); }
  .status-tag.success { background: var(--a-green-bg); color: var(--a-green-text); }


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


  .page-shell .header-inner { padding: 12px 14px 10px; gap: 8px; }
  .page-shell .header-title { font-size: 21px; white-space: nowrap; flex-shrink: 0; }
  .toggle-switch {
    width: 44px; height: 26px;
    border-radius: 999px;
    background: rgba(120, 120, 128, 0.2);
    transition: background 0.28s var(--a-spring);
    flex-shrink: 0;
    padding: 0;
  }
  .toggle-switch.on { background: var(--a-green); }
  .toggle-knob {
    width: 22px; height: 22px;
    top: 2px; left: 2px;
    background: #FFFFFF;
    border-radius: 50%;
    box-shadow: 0 2px 6px rgba(0,0,0,0.16), inset 0 1px 0 rgba(255,255,255,0.9);
    transition: transform 0.34s var(--a-spring);
  }
  .toggle-switch.on .toggle-knob { transform: translateX(18px); }
  .mode-toggle-inline { gap: 5px; background: var(--lg-pill-bg); backdrop-filter: var(--lg-blur); border: none; border-radius: 999px; padding: 3px 7px; margin-left: auto; box-shadow: var(--lg-inner-top); }
  .mode-toggle-inline span { color: var(--a-secondary); font-size: 12px; cursor: pointer; }
  .mode-toggle-inline span.active { color: var(--a-tint); font-weight: 600; }
  .rank-card { background: var(--lg-card-bg); }
  .rank-name { color: var(--a-label); font-weight: 600; }
  .rank-dept { color: var(--a-secondary); }
  .stat-divider { background: var(--a-sep); }
  .adv-stats-grid { background: transparent; }
  .adv-label { color: var(--a-secondary); }
  .detail-row { border-bottom: 0.5px solid var(--a-sep); background: transparent; }
  .detail-date-text { color: var(--a-label); }
  .detail-day, .detail-ot { color: var(--a-secondary); }
</style>
