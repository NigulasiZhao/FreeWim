<script>
  import { pullToRefresh } from '../motion/pullToRefresh.js';
  import { sheetDrag } from '../motion/sheetDrag.js';
  import { onMount } from 'svelte';

  // ============================================================
  // Svelte 5 Overtime & Compensatory Leave Query Page
  // Design: Architectural Minimalist - Soft Indigo/Violet
  // ============================================================

  // --- State ---
  let activeTab = $state('overtime'); // 'overtime' | 'leave'
  let loading = $state(false);
  let loadingMore = $state(false);
  let items = $state([]);
  let total = $state(0);
  let page = $state(1);
  let pageSize = $state(20);
  let hasMore = $derived(items.length < total);

  // Filters
  let startDate = $state('');
  let endDate = $state('');
  let orgName = $state('管网产品组');
  let applicant = $state('');
  let status = $state('');

  // Quick date range
  let quickDateRange = $state('7d');
  let showCustomDatePicker = $state(false);
  let customStartDate = $state('');
  let customEndDate = $state('');
  let showFilterSheet = $state(false);

  const quickDateOptions = [
    { value: 'today', label: '今天' },
    { value: 'week', label: '本周' },
    { value: 'month', label: '本月' },
    { value: 'lastMonth', label: '上月' },
    { value: '7d', label: '近7天' },
    { value: '30d', label: '近30天' },
    { value: 'custom', label: '自定义' },
  ];

  // Detail modal
  let selectedItem = $state(null);
  let showModal = $state(false);

  // Load more trigger element
  let loadMoreTrigger = $state(null);

  // Status options
  const overtimeStatusOptions = [
    { value: '', label: '所有状态' },
    { value: 'plan_is_pass:1', label: '计划已通过' },
    { value: 'plan_is_pass:0', label: '计划已拒绝' },
    { value: 'is_pass:1', label: '实际已通过' },
    { value: 'is_pass:0', label: '实际已拒绝' },
  ];

  const leaveStatusOptions = [
    { value: '', label: '所有状态' },
    { value: 'DRAFT', label: '草稿' },
    { value: 'PROCESS', label: '审批中' },
    { value: 'APPROVED', label: '已通过' },
    { value: 'COMPLETED', label: '已完成' },
    { value: 'REJECTED', label: '已拒绝' },
    { value: 'CANCELED', label: '已取消' },
  ];

  // Active filter count
  let activeFilterCount = $derived(
    (quickDateRange !== '7d' ? 1 : 0) +
    (orgName ? 1 : 0) +
    (applicant ? 1 : 0) +
    (status ? 1 : 0)
  );

  // --- Helpers ---
  function formatDate(dateStr) {
    if (!dateStr) return '-';
    try {
      return dateStr.replace('T', ' ').substring(0, 16);
    } catch {
      return dateStr;
    }
  }

  function formatDateRange(start, end) {
    if (!start || !end) return '-';
    try {
      const s = start.replace('T', ' ').trim().substring(0, 16);
      const e = end.replace('T', ' ').trim().substring(0, 16);
      const sDate = s.split(' ')[0];
      const eDate = e.split(' ')[0];
      const sTime = s.split(' ')[1] || '';
      const eTime = e.split(' ')[1] || '';
      if (sDate === eDate) return `${sDate} ${sTime}-${eTime}`;
      return `${sDate} ${sTime} - ${eDate} ${eTime}`;
    } catch {
      return '-';
    }
  }

  function getOTStatusBadge(status) {
    if (status === "1") return { text: '通过', class: 'bg-emerald-100 text-emerald-700' };
    if (status === "0") return { text: '拒绝', class: 'bg-rose-100 text-rose-700' };
    return { text: '待定', class: 'bg-slate-100 text-slate-600' };
  }

  function getLeaveStatusBadge(status) {
    const map = {
      'APPROVED': { text: '已通过', class: 'bg-emerald-100 text-emerald-700' },
      'COMPLETED': { text: '已完成', class: 'bg-emerald-100 text-emerald-700' },
      'REJECTED': { text: '已拒绝', class: 'bg-rose-100 text-rose-700' },
      'PROCESS': { text: '审批中', class: 'bg-amber-100 text-amber-700' },
      'DRAFT': { text: '草稿', class: 'bg-slate-100 text-slate-600' },
      'CANCELED': { text: '已取消', class: 'bg-slate-100 text-slate-600' },
    };
    const config = map[status] || { text: status || '未知', class: 'bg-slate-100 text-slate-600' };
    return config;
  }

  function getInitials(name) {
    if (!name) return '?';
    return name[0].toUpperCase();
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
      // Initialize custom dates with current range
      customStartDate = startDate;
      customEndDate = endDate;
      showCustomDatePicker = true;
      return;
    }

    const now = new Date();
    let s = new Date();
    let e = new Date();

    switch (range) {
      case 'today':
        s = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        e = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        break;
      case 'week':
        const dayOfWeek = now.getDay() || 7;
        s = new Date(now);
        s.setDate(now.getDate() - dayOfWeek + 1);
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

  // --- API Calls ---
  async function fetchOvertime(p = page) {
    const payload = {
      index: p,
      size: pageSize,
      startDate: startDate ? new Date(startDate) : null,
      endDate: endDate ? new Date(endDate) : null,
      departmentName: orgName,
      applicantName: applicant,
      status: status
    };

    const res = await fetch('/api/Overtime/QueryOvertimePlan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) throw new Error('请求失败');
    const data = await res.json();
    if (data.Code === 0 && data.Response) {
      return { rows: data.Response.rows || [], total: data.Response.total || 0 };
    }
    throw new Error(data.Message || '加载失败');
  }

  async function fetchLeave(p = page) {
    const payload = {
      index: p,
      size: pageSize,
      startDate: startDate || null,
      endDate: endDate || null,
      departmentName: orgName,
      applicantName: applicant,
      status: status
    };

    const res = await fetch('/api/Leave/QueryLeaveApply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    if (!res.ok) throw new Error('请求失败');
    const data = await res.json();
    if (data.Code === 0 && data.Response) {
      return { rows: data.Response.rows || [], total: data.Response.total || 0 };
    }
    throw new Error(data.Message || '加载失败');
  }

  async function loadData(isRefresh = false) {
    if (isRefresh) {
      loading = true;
      page = 1;
    } else {
      loadingMore = true;
    }

    try {
      const result = activeTab === 'overtime' ? await fetchOvertime() : await fetchLeave();
      if (isRefresh) {
        items = result.rows;
      } else {
        items = [...items, ...result.rows];
      }
      total = result.total;
    } catch (err) {
      console.error('加载失败:', err);
      if (isRefresh) {
        items = [];
        total = 0;
      }
    } finally {
      loading = false;
      loadingMore = false;
    }
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    page += 1;
    await loadData(false);
  }

  function search() {
    loadData(true);
    showFilterSheet = false;
  }

  function openDetail(item) {
    selectedItem = item;
    showModal = true;
  }

  function closeModal() {
    showModal = false;
    selectedItem = null;
  }

  // Init dates
  function initDates() {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - 7);
    end.setDate(end.getDate() + 7);

    startDate = fmtDate(start);
    endDate = fmtDate(end);
  }

  // Switch tab
  function switchTab(tab) {
    activeTab = tab;
    status = '';
    items = [];
    loadData(true);
  }

  // Infinite scroll observer
  let observer;

  onMount(() => {
    initDates();
    loadData(true);

    observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore && !loading) {
          loadMore();
        }
      },
      { threshold: 0.1 }
    );

    if (loadMoreTrigger) {
      observer.observe(loadMoreTrigger);
    }

    return () => {
      if (observer) observer.disconnect();
    };
  });

  // Re-observe when trigger element changes
  $effect(() => {
    if (observer && loadMoreTrigger) {
      observer.observe(loadMoreTrigger);
    }
  });
</script>

<!-- ============================================================
  Main Layout
============================================================ -->
<div class="app-shell">
  <!-- Header -->
  <header class="app-header">
    <div class="header-inner">
      <h1 class="header-title">加班调休查询</h1>
      <button class="refresh-btn lg-glass" onclick={loadData} disabled={loading}>
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class:spinning={loading}>
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
          <path d="M21 3v5h-5"/>
        </svg>
      </button>
    </div>

    <!-- Tab Switcher -->
    <div class="tab-bar">
      <button
        class="tab-btn lg-glass"
        class:active={activeTab === 'overtime'}
        onclick={() => switchTab('overtime')}
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="10"/>
          <polyline points="12 6 12 12 16 14"/>
        </svg>
        加班申请
      </button>
      <button
        class="tab-btn lg-glass"
        class:active={activeTab === 'leave'}
        onclick={() => switchTab('leave')}
      >
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
          <circle cx="9" cy="7" r="4"/>
          <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
          <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
        </svg>
        调休申请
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
  <main class="content-area" use:pullToRefresh={{ onRefresh: () => loadData(true) }}>
    {#if loading}
      <div class="loading-state">
        <div class="spinner"></div>
        <span>加载中...</span>
      </div>
    {:else if items.length === 0}
      <div class="empty-state">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="empty-icon">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
          <polyline points="14 2 14 8 20 8"/>
          <line x1="9" y1="15" x2="15" y2="15"/>
        </svg>
        <p class="empty-title">暂无数据</p>
        <p class="empty-desc">请尝试调整筛选条件</p>
      </div>
    {:else}
      <!-- Data List -->
      <div class="data-list">
        {#each items as item, i}
          <button class="data-card lg-glass" onclick={() => openDetail(item)}>
            <!-- Card Header -->
            <div class="card-header">
              <div class="card-avatar">
                {getInitials(activeTab === 'overtime' ? (item.user_id$$text || item.user_id) : (item.user_name))}
              </div>
              <div class="card-title-group">
                <span class="card-name">{activeTab === 'overtime' ? (item.user_id$$text || item.user_id) : (item.user_name)}</span>
                <span class="card-dept">{activeTab === 'overtime' ? (item.org_id$$text || item.org_id) : (item.org_name)}</span>
              </div>
              <div class="card-status">
                {#if activeTab === 'overtime'}
                  {@const planBadge = getOTStatusBadge(item.plan_is_pass)}
                  <span class="status-badge {planBadge.class}">{planBadge.text}</span>
                {:else}
                  {@const leaveBadge = getLeaveStatusBadge(item.hddev_proc_status)}
                  <span class="status-badge {leaveBadge.class}">{leaveBadge.text}</span>
                {/if}
              </div>
            </div>

            <!-- Card Body -->
            <div class="card-body">
              {#if activeTab === 'overtime'}
                <div class="card-row">
                  <span class="card-label">工单号</span>
                  <span class="card-value font-mono">{item.order_no || '-'}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">类型</span>
                  <span class="card-value">{item.work_overtime_type$$text || '-'}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">计划时间</span>
                  <span class="card-value font-mono">{formatDateRange(item.plan_start_time, item.plan_end_time)}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">计划时长</span>
                  <span class="card-value highlight">{item.plan_work_overtime_hour || 0}h</span>
                </div>
                {#if item.start_time}
                  <div class="card-row">
                    <span class="card-label">实际时间</span>
                    <span class="card-value font-mono">{formatDateRange(item.start_time, item.end_time)}</span>
                  </div>
                  <div class="card-row">
                    <span class="card-label">实际时长</span>
                    <span class="card-value highlight secondary">{item.work_overtime_hour || 0}h</span>
                  </div>
                {/if}
              {:else}
                <div class="card-row">
                  <span class="card-label">工单号</span>
                  <span class="card-value font-mono">{item.sn || '-'}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">类型</span>
                  <span class="card-value">{item.leave_type$$text || '-'}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">时间范围</span>
                  <span class="card-value font-mono">{formatDate(item.leave_start_time)} ~ {formatDate(item.leave_end_time)}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">时长</span>
                  <span class="card-value highlight">{item.leave_hours || 0}h</span>
                </div>
                <div class="card-row">
                  <span class="card-label">剩余调休</span>
                  <span class="card-value highlight secondary">{item.tx_time || 0}h</span>
                </div>
              {/if}
            </div>

            <!-- Card Footer -->
            <div class="card-footer">
              <span class="card-action">查看详情</span>
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            </div>
          </button>
        {/each}
      </div>

      <!-- Load More Trigger -->
      {#if hasMore || loadingMore}
        <div class="load-more" bind:this={loadMoreTrigger}>
          {#if loadingMore}
            <div class="spinner-small"></div>
            <span>加载中...</span>
          {:else}
            <span>上拉加载更多</span>
          {/if}
        </div>
      {:else if items.length > 0}
        <div class="no-more">没有更多数据了</div>
      {/if}
    {/if}
  </main>
</div>

<!-- Detail Modal -->
{#if showModal && selectedItem}
  <div class="modal-overlay" onclick={closeModal}>
    <div use:sheetDrag class="modal-sheet" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <div class="modal-title-group">
          <h2 class="modal-title">
            {activeTab === 'overtime' ? (selectedItem.user_id$$text || selectedItem.user_id) : (selectedItem.user_name)}
          </h2>
          <p class="modal-subtitle">
            {activeTab === 'overtime' ? (selectedItem.org_id$$text || selectedItem.org_id) : (selectedItem.org_name)}
            ·
            {activeTab === 'overtime' ? (selectedItem.work_overtime_type$$text || '加班申请') : (selectedItem.leave_type$$text || '调休申请')}
          </p>
        </div>
        <button class="modal-close" onclick={closeModal}>
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>

      <div class="modal-body">
        {#if activeTab === 'overtime'}
          <!-- Overtime Detail -->
          <div class="detail-section">
            <h3 class="detail-section-title">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
              计划信息
            </h3>
            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">时间范围</span>
                <span class="detail-value font-mono">{formatDateRange(selectedItem.plan_start_time, selectedItem.plan_end_time)}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">计划时长</span>
                <span class="detail-value highlight">{selectedItem.plan_work_overtime_hour || 0} 小时</span>
              </div>
              <div class="detail-item full">
                <span class="detail-label">加班事由</span>
                <span class="detail-value">{selectedItem.subject_matter || '无'}</span>
              </div>
              {#if selectedItem.plan_approval_opinion}
                <div class="detail-item full">
                  <span class="detail-label">审批意见</span>
                  <span class="detail-value accent">{selectedItem.plan_approval_opinion}</span>
                </div>
              {/if}
              <div class="detail-item">
                <span class="detail-label">审批状态</span>
                {#if true}
                  {@const planBadge = getOTStatusBadge(selectedItem.plan_is_pass)}
                  <span class="detail-value">
                    <span class="status-badge {planBadge.class}">{planBadge.text}</span>
                  </span>
                {/if}
              </div>
            </div>
          </div>

          <div class="detail-section">
            <h3 class="detail-section-title">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                <polyline points="22 4 12 14.01 9 11.01"/>
              </svg>
              实际执行
            </h3>
            {#if selectedItem.start_time}
              <div class="detail-grid">
                <div class="detail-item">
                  <span class="detail-label">实际时间</span>
                  <span class="detail-value font-mono">{formatDateRange(selectedItem.start_time, selectedItem.end_time)}</span>
                </div>
                <div class="detail-item">
                  <span class="detail-label">实际时长</span>
                  <span class="detail-value highlight secondary">{selectedItem.work_overtime_hour || 0} 小时</span>
                </div>
                <div class="detail-item full">
                  <span class="detail-label">工作内容</span>
                  <span class="detail-value">{selectedItem.real_subject_matter || '无'}</span>
                </div>
                {#if selectedItem.approval_opinion}
                  <div class="detail-item full">
                    <span class="detail-label">审批意见</span>
                    <span class="detail-value accent">{selectedItem.approval_opinion}</span>
                  </div>
                {/if}
                {#if selectedItem.is_pass}
                  {#if true}
                    {@const actualBadge = getOTStatusBadge(selectedItem.is_pass)}
                    <div class="detail-item">
                      <span class="detail-label">审批状态</span>
                      <span class="detail-value">
                        <span class="status-badge {actualBadge.class}">{actualBadge.text}</span>
                      </span>
                    </div>
                  {/if}
                {/if}
              </div>
            {:else}
              <div class="detail-empty">
                <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="10"/>
                  <polyline points="12 6 12 12 16 14"/>
                </svg>
                <p>尚未填报实际加班</p>
              </div>
            {/if}
          </div>
        {:else}
          <!-- Leave Detail -->
          <div class="detail-section">
            <h3 class="detail-section-title">
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                <circle cx="9" cy="7" r="4"/>
                <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
                <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
              </svg>
              调休详情
            </h3>
            <div class="detail-grid">
              <div class="detail-item">
                <span class="detail-label">部门</span>
                <span class="detail-value">{selectedItem.org_name || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">岗位</span>
                <span class="detail-value">{selectedItem.job || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">类型</span>
                <span class="detail-value">{selectedItem.leave_type$$text || '-'}</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">时长</span>
                <span class="detail-value highlight">{selectedItem.leave_hours || 0} 小时</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">剩余调休</span>
                <span class="detail-value highlight secondary">{selectedItem.tx_time || 0} 小时</span>
              </div>
              <div class="detail-item">
                <span class="detail-label">状态</span>
                {#if true}
                  {@const leaveBadge = getLeaveStatusBadge(selectedItem.hddev_proc_status)}
                  <span class="detail-value">
                    <span class="status-badge {leaveBadge.class}">{leaveBadge.text}</span>
                  </span>
                {/if}
              </div>
              <div class="detail-item full">
                <span class="detail-label">时间范围</span>
                <span class="detail-value font-mono">{formatDate(selectedItem.leave_start_time)} 至 {formatDate(selectedItem.leave_end_time)}</span>
              </div>
              <div class="detail-item full">
                <span class="detail-label">事由</span>
                <span class="detail-value">{selectedItem.leave_reason || '无'}</span>
              </div>
              <div class="detail-item full">
                <span class="detail-label">工单号</span>
                <span class="detail-value font-mono">{selectedItem.sn || '-'}</span>
              </div>
            </div>
          </div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<!-- Custom Date Picker Modal -->
{#if showCustomDatePicker}
  <div class="modal-overlay" onclick={() => (showCustomDatePicker = false)}>
    <div use:sheetDrag class="modal-sheet" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <div class="modal-title-group">
          <h2 class="modal-title">自定义日期范围</h2>
        </div>
        <button class="modal-close" onclick={() => (showCustomDatePicker = false)}>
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
        <!-- Date Range -->
        <div class="filter-section-title">日期范围</div>
        <div class="quick-date-bar">
          {#each quickDateOptions as opt}
            <button
              class="quick-date-btn lg-glass"
              class:active={quickDateRange === opt.value}
              onclick={() => applyQuickRange(opt.value)}
            >
              {opt.label}
            </button>
          {/each}
        </div>

        <!-- Department -->
        <div class="filter-section-title" style="margin-top: 20px;">部门</div>
        <input type="text" class="filter-input" style="width: 100%;" placeholder="输入部门名称" bind:value={orgName} />

        <!-- Applicant -->
        <div class="filter-section-title" style="margin-top: 16px;">申请人</div>
        <input type="text" class="filter-input" style="width: 100%;" placeholder="输入姓名" bind:value={applicant} />

        <!-- Status -->
        <div class="filter-section-title" style="margin-top: 16px;">状态</div>
        <select class="filter-select" style="width: 100%;" bind:value={status}>
          {#if activeTab === 'overtime'}
            {#each overtimeStatusOptions as opt}
              <option value={opt.value}>{opt.label}</option>
            {/each}
          {:else}
            {#each leaveStatusOptions as opt}
              <option value={opt.value}>{opt.label}</option>
            {/each}
          {/if}
        </select>

        <!-- Actions -->
        <div class="filter-sheet-actions">
          <button class="btn-reset" onclick={() => { orgName = '管网产品组'; applicant = ''; status = ''; quickDateRange = '7d'; applyQuickRange('7d'); }}>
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

<style>
  /* ============================================================
   Design System: Architectural Minimalist
   Colors: Soft Indigo/Violet
   Typography: Manrope (headings) + Inter (body)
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

  /* Tab Bar */
  .tab-bar {
    display: flex;
    padding: 0 20px 12px;
    gap: 8px;
  }

  .tab-btn {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 10px 16px;
    border-radius: 10px;
    border: none;
    background: transparent;
    color: var(--a-secondary);
    font-family: 'Inter', sans-serif;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .tab-btn:hover {
    background: var(--a-tint-bg);
    color: var(--a-tint);
  }

  .tab-btn.active {
    background: var(--a-tint);
    color: white;
    box-shadow: 0 2px 8px rgba(0, 122, 255, 0.22);
  }

  .tab-btn.active:hover {
    background: var(--a-tint);
    color: white;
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
    position: relative;
  }

  .filter-toggle-btn:hover {
    background: var(--a-tint-bg-strong);
  }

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

  /* Filter Group (used in date picker) */
  .filter-group {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .filter-group.full-width {
    width: 100%;
  }

  .filter-label {
    font-size: 11px;
    font-weight: 600;
    color: var(--a-tertiary);
    text-transform: uppercase;
    letter-spacing: 0.5px;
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

  .filter-input::placeholder {
    color: var(--a-tertiary);
  }

  .date-range {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .date-sep {
    color: var(--a-tertiary);
    font-size: 12px;
  }

  .filter-group.full-width {
    width: 100%;
  }

  .quick-date-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 8px;
  }

  .quick-date-btn {
    padding: 6px 12px;
    border-radius: 16px;
    border: none;
    background: var(--a-fill);
    color: var(--a-secondary);
    font-family: 'Inter', sans-serif;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
  }

  .quick-date-btn:hover {
    background: var(--a-sep);
    color: var(--a-label-2);
  }

  .quick-date-btn.active {
    background: var(--a-tint);
    color: white;
    box-shadow: 0 1px 4px rgba(0, 122, 255, 0.18);
  }

  .date-display {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    color: var(--a-secondary);
    font-family: 'Manrope', monospace;
  }

  .custom-date-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
  }

  .custom-date-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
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
  .search-btn:disabled { opacity: 0.6; cursor: not-allowed; }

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

  /* Data List */
  .data-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .data-card {
    background: var(--lg-card-bg);
    border-radius: 14px;
    padding: 16px;
    text-align: left;
    border: none;
    cursor: pointer;
    transition: transform 0.15s, box-shadow 0.2s;
    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
    width: 100%;
  }

  .data-card:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(0,0,0,0.08);
  }

  .data-card:active {
    transform: scale(0.99);
  }

  .card-header {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 12px;
  }

  .card-avatar {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    background: var(--a-tint);
    color: white;
    font-family: var(--a-font);
    font-size: 16px;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .card-title-group {
    flex: 1;
    min-width: 0;
  }

  .card-name {
    display: block;
    font-family: var(--a-font);
    font-size: 15px;
    font-weight: 700;
    color: var(--a-label);
  }

  .card-dept {
    display: block;
    font-size: 12px;
    color: var(--a-secondary);
    margin-top: 2px;
  }

  .card-status {
    flex-shrink: 0;
  }

  .status-badge {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 20px;
    font-size: 11px;
    font-weight: 600;
  }

  .bg-emerald-100 { background: var(--a-green-bg); }
  .text-emerald-700 { color: var(--a-green-text); }
  .bg-rose-100 { background: var(--a-red-bg); }
  .text-rose-700 { color: var(--a-red-text); }
  .bg-slate-100 { background: var(--a-fill); }
  .text-slate-600 { color: var(--a-label-2); }
  .bg-amber-100 { background: var(--a-orange-bg); }
  .text-amber-700 { color: var(--a-orange-text); }

  .card-body {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .card-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 4px 0;
  }

  .card-label {
    font-size: 12px;
    color: var(--a-tertiary);
    font-weight: 500;
  }

  .card-value {
    font-size: 13px;
    color: var(--a-label-2);
    font-weight: 500;
  }

  .card-value.font-mono {
    font-family: 'Manrope', monospace;
    font-size: 12px;
  }

  .card-value.highlight {
    font-family: var(--a-font);
    font-weight: 700;
    color: var(--a-tint);
  }

  .card-value.highlight.secondary {
    color: var(--a-purple);
  }

  .card-footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 4px;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--a-fill);
    color: var(--a-tint);
    font-size: 12px;
    font-weight: 600;
  }

  /* Load More */
  .load-more {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 20px 0;
    color: var(--a-secondary);
    font-size: 13px;
  }

  .spinner-small {
    width: 18px;
    height: 18px;
    border: 2px solid var(--a-sep);
    border-top-color: var(--a-tint);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  .no-more {
    text-align: center;
    padding: 16px 0;
    color: var(--a-tertiary);
    font-size: 13px;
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

  .modal-subtitle {
    font-size: 13px;
    color: var(--a-secondary);
    margin-top: 4px;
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

  .detail-section {
    margin-bottom: 20px;
  }

  .detail-section:last-child {
    margin-bottom: 0;
  }

  .detail-section-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-family: var(--a-font);
    font-size: 14px;
    font-weight: 700;
    color: var(--a-label);
    margin-bottom: 12px;
  }

  .detail-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  .detail-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px;
    background: var(--a-bg);
    border-radius: 10px;
  }

  .detail-item.full {
    grid-column: 1 / -1;
  }

  .detail-label {
    font-size: 11px;
    color: var(--a-tertiary);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }

  .detail-value {
    font-size: 14px;
    color: var(--a-label);
    font-weight: 500;
  }

  .detail-value.font-mono {
    font-family: 'Manrope', monospace;
    font-size: 13px;
  }

  .detail-value.highlight {
    font-family: var(--a-font);
    font-weight: 700;
    color: var(--a-tint);
  }

  .detail-value.highlight.secondary {
    color: var(--a-purple);
  }

  .detail-value.accent {
    color: var(--a-orange);
  }

  .detail-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 32px;
    background: var(--a-bg);
    border-radius: 10px;
    color: var(--a-tertiary);
    gap: 8px;
  }

  .detail-empty p {
    font-size: 14px;
  }

  /* Responsive */
  @media (min-width: 640px) {
    .filter-grid {
      flex-wrap: nowrap;
    }

    .filter-group:first-child {
      flex-basis: 280px;
    }

    .data-list {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
    }
  }

  @media (min-width: 1024px) {
    .data-list {
      grid-template-columns: repeat(3, 1fr);
    }

    .modal-sheet {
      border-radius: 20px;
      margin: auto;
      max-height: 80vh;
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


  .card-avatar { background: var(--a-tint-bg) !important; color: var(--a-tint) !important; border-radius: 50% !important; font-weight: 600; }
  .card-value.highlight { color: var(--a-tint); }
  .card-footer { border-top: 0.5px solid var(--a-sep); background: transparent; }
  .card-action { color: var(--a-tint); }
  .filter-sheet .modal-body { background: transparent; }
  .custom-date-field { background: var(--lg-card-bg); border-radius: 13px; border-color: rgba(255,255,255,0.25); }
</style>
