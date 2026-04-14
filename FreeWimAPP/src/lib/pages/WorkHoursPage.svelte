<script>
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
      <button class="icon-btn" onclick={search} disabled={loading} title="刷新">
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
            <button class="rank-card" onclick={() => openDetail(item)}>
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
            <button class="rank-card" onclick={() => openDetail(item)}>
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
  <div class="modal-overlay" onclick={closeDetail}>
    <div class="modal-sheet detail-sheet" onclick={(e) => e.stopPropagation()}>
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

  /* Mode Toggle Inline */
  .mode-toggle-inline {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .mode-toggle-inline span {
    font-size: 13px;
    color: #94A3B8;
    font-weight: 500;
    cursor: pointer;
    transition: color 0.2s;
  }

  .mode-toggle-inline span.active {
    color: #6366F1;
    font-weight: 600;
  }

  .toggle-switch {
    width: 44px;
    height: 24px;
    border-radius: 12px;
    border: none;
    background: #E2E8F0;
    cursor: pointer;
    position: relative;
    transition: background 0.3s;
  }

  .toggle-switch.on {
    background: #6366F1;
  }

  .toggle-knob {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: white;
    box-shadow: 0 1px 3px rgba(0,0,0,0.2);
    transition: transform 0.3s;
  }

  .toggle-switch.on .toggle-knob {
    transform: translateX(20px);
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

  /* Loading/Empty */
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

  /* Rank List */
  .rank-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .rank-card {
    background: white;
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
    background: #F1F5F9;
    color: #64748B;
    font-family: 'Manrope', sans-serif;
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
    font-family: 'Manrope', sans-serif;
    font-size: 15px;
    font-weight: 700;
    color: #1E293B;
  }

  .rank-dept {
    font-size: 12px;
    color: #94A3B8;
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
    font-family: 'Manrope', sans-serif;
    font-size: 14px;
    font-weight: 700;
    color: #475569;
  }

  .stat-val.primary { color: #6366F1; }
  .stat-val.accent { color: #F59E0B; }

  .stat-label {
    font-size: 10px;
    color: #94A3B8;
    margin-top: 2px;
  }

  .stat-divider {
    width: 1px;
    height: 24px;
    background: #F1F5F9;
  }

  .rank-arrow {
    color: #CBD5E1;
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
    font-family: 'Manrope', sans-serif;
    font-size: 13px;
    font-weight: 700;
    color: #475569;
  }

  .adv-val.primary { color: #6366F1; }

  .adv-label {
    font-size: 10px;
    color: #94A3B8;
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
    background: white;
    color: #6366F1;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 1px 3px rgba(0,0,0,0.08);
    transition: background 0.2s;
  }

  .load-more-btn:hover:not(:disabled) { background: #EEF2FF; }
  .load-more-btn:disabled { opacity: 0.6; cursor: not-allowed; }

  .no-more {
    text-align: center;
    padding: 16px;
    font-size: 13px;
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

  .detail-sheet {
    max-height: 90vh;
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

  /* Detail Modal */
  .detail-stats-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin-bottom: 20px;
  }

  .detail-stat-card {
    background: #F8FAFC;
    border-radius: 12px;
    padding: 14px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .detail-stat-val {
    font-family: 'Manrope', sans-serif;
    font-size: 22px;
    font-weight: 800;
    color: #475569;
  }

  .detail-stat-val.primary { color: #6366F1; }
  .detail-stat-val.accent { color: #F59E0B; }

  .detail-stat-label {
    font-size: 11px;
    color: #94A3B8;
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
    background: #F8FAFC;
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
    color: #475569;
  }

  .detail-day {
    font-size: 11px;
    color: #94A3B8;
  }

  .detail-info {
    flex: 1;
    display: flex;
    gap: 12px;
    justify-content: center;
  }

  .detail-hours {
    font-family: 'Manrope', sans-serif;
    font-size: 14px;
    font-weight: 700;
    color: #94A3B8;
  }

  .detail-hours.has-data { color: #6366F1; }

  .detail-ot {
    font-family: 'Manrope', sans-serif;
    font-size: 13px;
    color: #F59E0B;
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
    background: #F1F5F9;
    color: #64748B;
  }

  .status-tag.rest { background: #F1F5F9; color: #94A3B8; }
  .status-tag.danger { background: #FFE4E6; color: #E11D48; }
  .status-tag.success { background: #D1FAE5; color: #047857; }
</style>
