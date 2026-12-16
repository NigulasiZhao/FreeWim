<script>
  import { onMount } from 'svelte';

  // ============================================================
  // Svelte 5 禅道任务加班申请页
  // 展示与 PC 端等效（卡片替代表格），编辑逻辑完全一致
  // ============================================================

  // --- 列表状态 ---
  let loading = $state(false);
  let loadingMore = $state(false);
  let items = $state([]);
  let page = $state(1);
  const pageSize = 30;
  let hasMore = $state(true);
  let loaded = $state(false);

  // --- 日期筛选（按 eststarted 过滤）---
  let startDate = $state('');
  let endDate = $state('');
  let showFilterSheet = $state(false);

  // --- 同步 ---
  let syncing = $state(false);
  let syncMessage = $state('');

  // --- 操作（取消/恢复）---
  let operatingId = $state(null);

  // --- 详情弹窗 ---
  let selectedItem = $state(null);
  let showModal = $state(false);

  // --- 编辑草稿 ---
  let editPriority = $state(0);
  let editWorkContent = $state('');
  let editTarget = $state('');
  let editPlanFinishAct = $state('');
  let editRealJob = $state('');
  let saving = $state(false);

  // --- 提示 ---
  let toastMsg = $state('');
  let toastType = $state('success');
  let toastTimer = null;

  function toast(message, type = 'error') {
    toastMsg = message;
    toastType = type;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toastMsg = ''), 2500);
  }

  // --- 辅助 ---
  function fmtDate(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function todayStr() {
    return fmtDate(new Date());
  }

  function getTaskStatusBadge(status) {
    if (status === 'done') return { text: '已完成', class: 'bg-emerald-100 text-emerald-700' };
    if (status === 'wait') return { text: '进行中', class: 'bg-indigo-100 text-indigo-700' };
    return { text: status || '-', class: 'bg-slate-100 text-slate-600' };
  }

  function getPriorityBadge(value) {
    if (value === 1) return { text: '优先', class: 'bg-rose-100 text-rose-700', hint: '' };
    if (value === 2) return { text: '已选用', class: 'bg-indigo-100 text-indigo-700', hint: '当日多条任务中被算法按排序选用' };
    return { text: '常规', class: 'bg-slate-100 text-slate-600', hint: '' };
  }

  function getApplicationBadge(status) {
    if (status === '已申请') return { text: '已申请', class: 'bg-emerald-100 text-emerald-700' };
    if (status === '已取消') return { text: '已取消', class: 'bg-amber-100 text-amber-700' };
    return { text: '未申请', class: 'bg-slate-100 text-slate-600' };
  }

  // 编辑权限（与 PC 一致）：已申请锁定；需有子表 ID
  function canEditWorkContent(item) {
    return item.applicationStatus !== '已申请' && !!item.zentaoTaskContractInfoId;
  }

  // 操作按钮（与 PC 一致）：仅今天及以后的 eststarted
  function canOperate(item) {
    return !!item.estStarted && item.estStarted >= todayStr();
  }

  // --- API ---
  async function fetchTasks(p) {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    params.set('index', String(p));
    params.set('size', String(pageSize));
    const res = await fetch('/api/ZentaoTask/QueryOvertimeApplyTasks?' + params.toString());
    if (!res.ok) throw new Error('请求失败');
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  }

  async function loadData(isRefresh = false) {
    if (isRefresh) {
      loading = true;
      page = 1;
    } else {
      loadingMore = true;
    }
    try {
      const list = await fetchTasks(isRefresh ? 1 : page);
      if (isRefresh) {
        items = list;
      } else {
        items = [...items, ...list];
      }
      hasMore = list.length >= pageSize;
      loaded = true;
    } catch (err) {
      console.error('加载失败:', err);
      if (isRefresh) {
        items = [];
        hasMore = false;
      }
    } finally {
      loading = false;
      loadingMore = false;
    }
  }

  async function loadMore() {
    if (loadingMore || loading || !hasMore) return;
    page += 1;
    await loadData(false);
  }

  // 同步（等待接口返回）
  async function handleSync() {
    if (syncing) return;
    syncing = true;
    syncMessage = '';
    try {
      const res = await fetch('/api/PmisAndZentao/GetZentaoTask');
      if (!res.ok) throw new Error('请求失败');
      const result = await res.json();
      if (result === false) {
        syncMessage = '同步失败';
      } else {
        syncMessage = '同步成功';
        loadData(true);
      }
    } catch (e) {
      syncMessage = '同步失败: ' + e.message;
    } finally {
      syncing = false;
    }
  }

  // 取消/恢复（日期使用 eststarted，仅今天及以后）
  async function handleCancelOvertime(item) {
    if (operatingId !== null || !item.estStarted) return;
    operatingId = item.id;
    try {
      const res = await fetch('/api/AttendanceRecord/CancelOverTimeWork?workDate=' + item.estStarted, { method: 'POST' });
      if (!res.ok) throw new Error('请求失败');
      const data = await res.json();
      if (data && data.rowsCount >= 0) {
        loadData(true);
      } else {
        toast(data?.message || '取消失败');
      }
    } catch (e) {
      toast('取消失败: ' + e.message);
    } finally {
      operatingId = null;
    }
  }

  async function handleRestoreOvertime(item) {
    if (operatingId !== null || !item.estStarted) return;
    operatingId = item.id;
    try {
      const res = await fetch('/api/AttendanceRecord/RestoreOverTimeWork?workDate=' + item.estStarted, { method: 'POST' });
      if (!res.ok) throw new Error('请求失败');
      const data = await res.json();
      if (data && data.rowsCount >= 0) {
        loadData(true);
      } else {
        toast(data?.message || '恢复失败');
      }
    } catch (e) {
      toast('恢复失败: ' + e.message);
    } finally {
      operatingId = null;
    }
  }

  // --- 详情弹窗 ---
  function openDetail(item) {
    selectedItem = item;
    editPriority = item.isPriority ?? 0;
    editWorkContent = item.workContent ?? '';
    editTarget = item.target ?? '';
    editPlanFinishAct = item.planFinishAct ?? '';
    editRealJob = item.realJob ?? '';
    showModal = true;
  }

  function closeModal() {
    showModal = false;
    selectedItem = null;
  }

  let hasChange = $derived(
    selectedItem
      ? editPriority !== (selectedItem.isPriority ?? 0) ||
        editTarget !== (selectedItem.target ?? '') ||
        editPlanFinishAct !== (selectedItem.planFinishAct ?? '') ||
        editRealJob !== (selectedItem.realJob ?? '') ||
        (editWorkContent !== (selectedItem.workContent ?? '') && canEditWorkContent(selectedItem))
      : false
  );

  // 保存（与 PC 一致：只提交改动字段，并行请求）
  async function saveEdits() {
    if (!selectedItem || !hasChange || saving) return;
    saving = true;
    try {
      const item = selectedItem;
      const priorityChanged = editPriority !== (item.isPriority ?? 0);
      const taskContentChanged =
        editTarget !== (item.target ?? '') ||
        editPlanFinishAct !== (item.planFinishAct ?? '') ||
        editRealJob !== (item.realJob ?? '');
      const contentChanged = editWorkContent !== (item.workContent ?? '');

      const requests = [];
      if (priorityChanged) {
        requests.push(
          fetch('/api/ZentaoTask/UpdateIsPriority', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: item.id, isPriority: editPriority })
          }).then(r => r.json())
        );
      }
      if (taskContentChanged) {
        requests.push(
          fetch('/api/ZentaoTask/UpdateTaskContent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: item.id, target: editTarget, planFinishAct: editPlanFinishAct, realJob: editRealJob })
          }).then(r => r.json())
        );
      }
      if (contentChanged && canEditWorkContent(item) && item.zentaoTaskContractInfoId) {
        requests.push(
          fetch('/api/ZentaoTask/UpdateWorkContent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ id: item.zentaoTaskContractInfoId, workContent: editWorkContent })
          }).then(r => r.json())
        );
      }

      const results = await Promise.all(requests);
      const failed = results.find(r => !r || r.success === false);
      if (failed) {
        toast(failed?.message || '保存失败');
        return;
      }
      closeModal();
      loadData(true);
    } catch (e) {
      toast('保存失败: ' + e.message);
    } finally {
      saving = false;
    }
  }

  // --- 筛选 ---
  function applyFilter() {
    showFilterSheet = false;
    loadData(true);
  }

  function resetFilter() {
    startDate = '';
    endDate = '';
  }

  // --- 无限滚动 ---
  let loadMoreTrigger = $state(null);
  let observer;

  onMount(() => {
    loadData(true);

    observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore && !loading) {
          loadMore();
        }
      },
      { threshold: 0.1 }
    );

    return () => {
      if (observer) observer.disconnect();
    };
  });

  $effect(() => {
    if (observer && loadMoreTrigger) {
      observer.observe(loadMoreTrigger);
    }
  });
</script>

<div class="app-shell">
  <!-- Header -->
  <header class="app-header">
    <div class="header-inner">
      <h1 class="header-title">工单及加班管理</h1>
      <button class="refresh-btn" aria-label="刷新" onclick={() => loadData(true)} disabled={loading}>
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class:spinning={loading}>
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
          <path d="M21 3v5h-5"/>
        </svg>
      </button>
    </div>

    <!-- 工具栏：日期筛选 + 同步 -->
    <div class="toolbar">
      <button class="tool-btn" onclick={() => (showFilterSheet = true)}>
        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
          <line x1="16" y1="2" x2="16" y2="6"/>
          <line x1="8" y1="2" x2="8" y2="6"/>
          <line x1="3" y1="10" x2="21" y2="10"/>
        </svg>
        {startDate || endDate ? `${startDate || '不限'} ~ ${endDate || '不限'}` : '日期筛选'}
      </button>
      <button class="tool-btn sync" onclick={handleSync} disabled={syncing}>
        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class:spinning={syncing}>
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
          <path d="M21 3v5h-5"/>
        </svg>
        {syncing ? '同步中...' : '同步'}
      </button>
    </div>
    {#if syncMessage}
      <div class="sync-message" class:success={syncMessage === '同步成功'}>{syncMessage}</div>
    {/if}
  </header>

  <!-- Content -->
  <main class="content-area">
    {#if loading}
      <div class="loading-state">
        <div class="spinner"></div>
        <span>加载中...</span>
      </div>
    {:else if !loaded}
      <div class="empty-state">
        <p class="empty-title">选择日期范围后查询</p>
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
      <div class="list-meta">已加载 {items.length} 条，按开始日期倒序，滚动到底部自动加载更多</div>

      <div class="data-list">
        {#each items as item (item.id + '-' + (item.zentaoTaskContractInfoId || ''))}
          {@const taskBadge = getTaskStatusBadge(item.taskStatus)}
          {@const priorityBadge = getPriorityBadge(item.isPriority)}
          {@const appBadge = getApplicationBadge(item.applicationStatus)}
          <div
            class="data-card"
            role="button"
            tabindex="0"
            onclick={() => openDetail(item)}
            onkeydown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(item); } }}
          >
            <!-- 头部：ID + 任务名称 + 申请状态 -->
            <div class="card-header">
              <div class="card-title-group">
                <div class="card-title-line">
                  <span class="card-id">#{item.id}</span>
                  <span class="card-name">{item.taskName || '-'}</span>
                </div>
              </div>
              <div class="card-status">
                <span class="status-badge {appBadge.class}">{appBadge.text}</span>
              </div>
            </div>

            <!-- 数据行（等效 PC 列表列） -->
            <div class="card-body">
              <div class="card-grid">
                <div class="card-row">
                  <span class="card-label">开始日期</span>
                  <span class="card-value font-mono">{item.estStarted || '-'}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">截止日期</span>
                  <span class="card-value font-mono">{item.deadline || '-'}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">预估工时</span>
                  <span class="card-value highlight">{item.estimate ?? '-'}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">剩余工时</span>
                  <span class="card-value highlight secondary">{item.timeLeft ?? '-'}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">任务状态</span>
                  <span class="status-badge {taskBadge.class}">{taskBadge.text}</span>
                </div>
                <div class="card-row">
                  <span class="card-label">优先</span>
                  <span class="status-badge {priorityBadge.class}" title={priorityBadge.hint}>{priorityBadge.text}</span>
                </div>
                <div class="card-row full">
                  <span class="card-label">合同ID</span>
                  <span class="card-value font-mono">{item.contractId || '-'}</span>
                </div>
                <div class="card-row full">
                  <span class="card-label">PMS项目名称</span>
                  <span class="card-value">{item.pmsProjectName || '-'}</span>
                </div>
              </div>
            </div>

            <!-- 底部：操作 + 详情 -->
            <div class="card-footer">
              {#if canOperate(item) && item.applicationStatus === '未申请'}
                <button
                  class="op-btn danger"
                  disabled={operatingId !== null}
                  onclick={(e) => { e.stopPropagation(); handleCancelOvertime(item); }}
                >
                  {operatingId === item.id ? '处理中...' : '取消'}
                </button>
              {:else if canOperate(item) && item.applicationStatus === '已取消'}
                <button
                  class="op-btn"
                  disabled={operatingId !== null}
                  onclick={(e) => { e.stopPropagation(); handleRestoreOvertime(item); }}
                >
                  {operatingId === item.id ? '处理中...' : '恢复'}
                </button>
              {/if}
              <span class="card-action">查看详情</span>
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 18 15 12 9 6"/>
              </svg>
            </div>
          </div>
        {/each}
      </div>

      <!-- 加载更多 -->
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

<!-- 详情/编辑弹窗 -->
{#if showModal && selectedItem}
  {@const taskBadge = getTaskStatusBadge(selectedItem.taskStatus)}
  {@const appBadge = getApplicationBadge(selectedItem.applicationStatus)}
  <div class="modal-overlay" onclick={closeModal}>
    <div class="modal-sheet" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <div class="modal-title-group">
          <h2 class="modal-title">任务</h2>
          <p class="modal-subtitle">
            <span class="subtitle-id">#{selectedItem.id}</span>
            开始 {selectedItem.estStarted || '-'} · 结束 {selectedItem.deadline || '-'}
          </p>
        </div>
        <button class="modal-close" aria-label="关闭" onclick={closeModal}>
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>

      <div class="modal-body">
        <!-- 可编辑信息 -->
        <div class="detail-section">
          <h3 class="detail-section-title">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
            可编辑信息
          </h3>

          <!-- 优先申请加班（与 PC 一致：Switch，值为 2 时禁用） -->
          <div class="edit-row">
            <div class="edit-row-text">
              <span class="edit-label">优先申请加班（同一日期仅一条）</span>
            </div>
            <div class="switch-wrap">
              <button
                class="switch"
                aria-label="优先申请加班"
                class:checked={editPriority === 1}
                class:disabled={selectedItem.isPriority === 2}
                role="switch"
                aria-checked={editPriority === 1}
                disabled={selectedItem.isPriority === 2}
                onclick={() => (editPriority = editPriority === 1 ? 0 : 1)}
              >
                <span class="switch-thumb"></span>
              </button>
              <span class="switch-text priority-{editPriority === 1 ? 'on' : editPriority === 2 ? 'used' : 'off'}">
                {editPriority === 1 ? '优先' : editPriority === 2 ? '已选用' : '常规'}
              </span>
            </div>
          </div>

          <!-- 工作内容（已申请锁定，与 PC 一致） -->
          <div class="edit-field">
            <span class="edit-label">
              工作内容
              {#if !canEditWorkContent(selectedItem)}
                <span class="edit-hint warn">
                  {selectedItem.applicationStatus === '已申请' ? '（已申请加班，不可修改）' : '（缺少项目信息，不可修改）'}
                </span>
              {:else if selectedItem.applicationStatus === '已取消'}
                <span class="edit-hint">（已取消加班）</span>
              {/if}
            </span>
            <textarea
              class="edit-textarea"
              rows="4"
              placeholder="请输入工作内容"
              disabled={!canEditWorkContent(selectedItem)}
              bind:value={editWorkContent}
            ></textarea>
          </div>

          <!-- 衡量目标 -->
          <div class="edit-field">
            <span class="edit-label">衡量目标</span>
            <textarea class="edit-textarea" rows="3" placeholder="请输入衡量目标" bind:value={editTarget}></textarea>
          </div>

          <!-- 计划完成成果 -->
          <div class="edit-field">
            <span class="edit-label">计划完成成果</span>
            <textarea class="edit-textarea" rows="3" placeholder="请输入计划完成成果" bind:value={editPlanFinishAct}></textarea>
          </div>

          <!-- 实际从事工作与成果 -->
          <div class="edit-field">
            <span class="edit-label">实际从事工作与成果</span>
            <textarea class="edit-textarea" rows="3" placeholder="请输入实际从事工作与成果" bind:value={editRealJob}></textarea>
          </div>
        </div>

        <!-- 任务信息（只读） -->
        <div class="detail-section">
          <h3 class="detail-section-title">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
              <polyline points="14 2 14 8 20 8"/>
            </svg>
            任务信息
          </h3>
          <div class="detail-grid">
            <div class="detail-item">
              <span class="detail-label">预估工时</span>
              <span class="detail-value">{selectedItem.estimate ?? '-'}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">剩余工时</span>
              <span class="detail-value">{selectedItem.timeLeft ?? '-'}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">任务状态</span>
              <span class="detail-value"><span class="status-badge {taskBadge.class}">{taskBadge.text}</span></span>
            </div>
            <div class="detail-item">
              <span class="detail-label">申请状态</span>
              <span class="detail-value"><span class="status-badge {appBadge.class}">{appBadge.text}</span></span>
            </div>
            <div class="detail-item full">
              <span class="detail-label">任务名称</span>
              <span class="detail-value">{selectedItem.taskName || '-'}</span>
            </div>
            <div class="detail-item full">
              <span class="detail-label">任务说明</span>
              <span class="detail-value">{selectedItem.taskDesc || '-'}</span>
            </div>
          </div>
        </div>

        <!-- 项目信息（只读，与 PC 一致，不含订单编号） -->
        <div class="detail-section">
          <h3 class="detail-section-title">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
            </svg>
            项目信息
          </h3>
          <div class="detail-grid">
            <div class="detail-item">
              <span class="detail-label">合同 ID</span>
              <span class="detail-value">{selectedItem.contractId || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">合同单位</span>
              <span class="detail-value">{selectedItem.contractUnit || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">项目名称</span>
              <span class="detail-value">{selectedItem.projectName || '-'}</span>
            </div>
            <div class="detail-item">
              <span class="detail-label">客户 ID</span>
              <span class="detail-value">{selectedItem.cusId || '-'}</span>
            </div>
            <div class="detail-item full">
              <span class="detail-label">PMS 项目名称</span>
              <span class="detail-value">{selectedItem.pmsProjectName || '-'}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 底部操作：保存 -->
      <div class="modal-footer">
        <button class="btn-cancel" onclick={closeModal}>关闭</button>
        <button class="btn-save" disabled={!hasChange || saving} onclick={saveEdits}>
          {#if saving}
            <span class="spinner-small"></span> 保存中...
          {:else}
            保存
          {/if}
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- 日期筛选 -->
{#if showFilterSheet}
  <div class="modal-overlay" onclick={() => (showFilterSheet = false)}>
    <div class="modal-sheet filter-sheet" onclick={(e) => e.stopPropagation()}>
      <div class="modal-header">
        <div class="modal-title-group">
          <h2 class="modal-title">日期范围（按开始日期过滤）</h2>
        </div>
        <button class="modal-close" aria-label="关闭" onclick={() => (showFilterSheet = false)}>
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
            <input type="date" class="filter-input" bind:value={startDate} />
          </div>
          <div class="custom-date-field">
            <label class="filter-label">结束日期</label>
            <input type="date" class="filter-input" bind:value={endDate} />
          </div>
        </div>
        <div class="filter-sheet-actions">
          <button class="btn-reset" onclick={resetFilter}>重置</button>
          <button class="search-btn" style="flex: 1;" onclick={applyFilter}>查询</button>
        </div>
      </div>
    </div>
  </div>
{/if}

<!-- Toast -->
{#if toastMsg}
  <div class="toast" class:error={toastType === 'error'}>{toastMsg}</div>
{/if}

<style>
  /* ============================================================
   Design System: Architectural Minimalist（与加班调休页一致）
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

  /* Toolbar */
  .toolbar {
    display: flex;
    padding: 0 20px 12px;
    gap: 8px;
  }

  .tool-btn {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 9px 12px;
    border-radius: 10px;
    border: none;
    background: #EEF2FF;
    color: #6366F1;
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
    white-space: nowrap;
    overflow: hidden;
  }

  .tool-btn:hover { background: #E0E7FF; }
  .tool-btn:active { transform: scale(0.97); }
  .tool-btn:disabled { opacity: 0.6; cursor: not-allowed; }

  .sync-message {
    padding: 0 20px 10px;
    font-size: 12px;
    color: #E11D48;
  }

  .sync-message.success {
    color: #047857;
  }

  /* Content Area */
  .content-area {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px;
  }

  .list-meta {
    font-size: 12px;
    color: #94A3B8;
    margin-bottom: 12px;
  }

  /* Loading / Empty */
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

  /* Data List */
  .data-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .data-card {
    background: white;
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
    align-items: flex-start;
    gap: 12px;
    margin-bottom: 12px;
  }

  .card-title-group {
    flex: 1;
    min-width: 0;
  }

  .card-title-line {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }

  .card-id {
    font-family: 'Manrope', monospace;
    font-size: 12px;
    font-weight: 700;
    color: #6366F1;
    flex-shrink: 0;
  }

  .card-name {
    font-family: 'Manrope', sans-serif;
    font-size: 15px;
    font-weight: 700;
    color: #1E293B;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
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
    white-space: nowrap;
  }

  .bg-emerald-100 { background: #D1FAE5; }
  .text-emerald-700 { color: #047857; }
  .bg-rose-100 { background: #FFE4E6; }
  .text-rose-700 { color: #E11D48; }
  .bg-slate-100 { background: #F1F5F9; }
  .text-slate-600 { color: #475569; }
  .bg-amber-100 { background: #FEF3C7; }
  .text-amber-700 { color: #B45309; }
  .bg-indigo-100 { background: #E0E7FF; }
  .text-indigo-700 { color: #4338CA; }

  .card-body {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .card-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2px 12px;
  }

  .card-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 4px 0;
    gap: 8px;
  }

  .card-row.full {
    grid-column: 1 / -1;
  }

  .card-label {
    font-size: 12px;
    color: #94A3B8;
    font-weight: 500;
    flex-shrink: 0;
  }

  .card-value {
    font-size: 13px;
    color: #475569;
    font-weight: 500;
    text-align: right;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .card-value.font-mono {
    font-family: 'Manrope', monospace;
    font-size: 12px;
  }

  .card-value.highlight {
    font-family: 'Manrope', sans-serif;
    font-weight: 700;
    color: #6366F1;
  }

  .card-value.highlight.secondary {
    color: #8B5CF6;
  }

  .card-footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid #F1F5F9;
    color: #6366F1;
    font-size: 12px;
    font-weight: 600;
  }

  .op-btn {
    margin-right: auto;
    padding: 6px 14px;
    border-radius: 8px;
    border: 1px solid #E2E8F0;
    background: white;
    color: #475569;
    font-family: 'Inter', sans-serif;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .op-btn:hover { background: #F1F5F9; }
  .op-btn:disabled { opacity: 0.6; cursor: not-allowed; }

  .op-btn.danger {
    background: #FFF1F2;
    border-color: #FFE4E6;
    color: #E11D48;
  }

  .op-btn.danger:hover { background: #FFE4E6; }

  /* Load More */
  .load-more {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 20px 0;
    color: #64748B;
    font-size: 13px;
  }

  .spinner-small {
    width: 18px;
    height: 18px;
    border: 2px solid #E2E8F0;
    border-top-color: #6366F1;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
    display: inline-block;
  }

  .no-more {
    text-align: center;
    padding: 16px 0;
    color: #94A3B8;
    font-size: 13px;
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

  .modal-subtitle {
    font-size: 13px;
    color: #64748B;
    margin-top: 4px;
    font-family: 'Manrope', monospace;
  }

  .subtitle-id {
    display: inline-block;
    padding: 1px 8px;
    margin-right: 6px;
    border-radius: 6px;
    background: #E0E7FF;
    color: #4338CA;
    font-weight: 700;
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
    padding: 16px 20px;
  }

  .modal-footer {
    display: flex;
    gap: 12px;
    padding: 12px 20px 20px;
    border-top: 1px solid #F1F5F9;
    background: white;
  }

  .btn-cancel {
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

  .btn-cancel:hover {
    background: #F8FAFC;
    border-color: #CBD5E1;
  }

  .btn-save {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 20px;
    border-radius: 8px;
    border: none;
    background: #6366F1;
    color: white;
    font-family: 'Inter', sans-serif;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
    transition: background 0.2s, transform 0.15s;
    box-shadow: 0 2px 6px rgba(99, 102, 241, 0.3);
  }

  .btn-save:hover { background: #5558E3; }
  .btn-save:active { transform: scale(0.97); }
  .btn-save:disabled { opacity: 0.5; cursor: not-allowed; box-shadow: none; }

  /* Detail Sections */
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
    font-family: 'Manrope', sans-serif;
    font-size: 14px;
    font-weight: 700;
    color: #312E81;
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
    background: #F8FAFC;
    border-radius: 10px;
  }

  .detail-item.full {
    grid-column: 1 / -1;
  }

  .detail-label {
    font-size: 11px;
    color: #94A3B8;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }

  .detail-value {
    font-size: 14px;
    color: #1E293B;
    font-weight: 500;
    word-break: break-word;
    white-space: pre-wrap;
  }

  /* Editable */
  .edit-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 12px;
    background: #F8FAFC;
    border-radius: 10px;
    margin-bottom: 12px;
  }

  .edit-row-text {
    min-width: 0;
  }

  .edit-label {
    font-size: 11px;
    color: #94A3B8;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }

  .edit-hint {
    color: #94A3B8;
    text-transform: none;
    letter-spacing: 0;
    font-weight: 500;
  }

  .edit-hint.warn {
    color: #B45309;
    text-transform: none;
    letter-spacing: 0;
    font-weight: 500;
  }

  .switch-wrap {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .switch {
    width: 44px;
    height: 24px;
    border-radius: 12px;
    border: none;
    background: #CBD5E1;
    position: relative;
    cursor: pointer;
    transition: background 0.2s;
    padding: 0;
  }

  .switch.checked {
    background: #6366F1;
  }

  .switch.disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .switch-thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: white;
    box-shadow: 0 1px 3px rgba(0,0,0,0.2);
    transition: transform 0.2s;
  }

  .switch.checked .switch-thumb {
    transform: translateX(20px);
  }

  .switch-text {
    font-size: 13px;
    font-weight: 600;
  }

  .switch-text.priority-on { color: #E11D48; }
  .switch-text.priority-used { color: #4338CA; }
  .switch-text.priority-off { color: #94A3B8; }

  .edit-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-bottom: 12px;
  }

  .edit-textarea {
    width: 100%;
    padding: 10px 12px;
    border-radius: 10px;
    border: 1px solid #E2E8F0;
    background: white;
    color: #1E293B;
    font-family: 'Inter', sans-serif;
    font-size: 13px;
    line-height: 1.5;
    resize: vertical;
    transition: border-color 0.2s;
  }

  .edit-textarea:focus {
    outline: none;
    border-color: #6366F1;
  }

  .edit-textarea:disabled {
    background: #F1F5F9;
    color: #94A3B8;
    cursor: not-allowed;
  }

  /* Filter Sheet */
  .filter-sheet .modal-body {
    padding-bottom: 32px;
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

  .filter-label {
    font-size: 11px;
    font-weight: 600;
    color: #94A3B8;
    text-transform: uppercase;
    letter-spacing: 0.5px;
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
    transition: background 0.2s;
    width: 100%;
  }

  .filter-input:focus {
    outline: none;
    background: #E2E8F0;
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

  .search-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 40px;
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

  /* Toast */
  .toast {
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 2000;
    padding: 10px 20px;
    border-radius: 10px;
    background: #047857;
    color: white;
    font-size: 13px;
    font-weight: 600;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    animation: fadeIn 0.2s ease;
  }

  .toast.error {
    background: #E11D48;
  }

  /* Responsive */
  @media (min-width: 640px) {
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
</style>
