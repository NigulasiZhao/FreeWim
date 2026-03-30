<script>
  import { onMount } from 'svelte';
  import * as echarts from 'echarts';

  // ============================================================
  // Svelte 5 考勤数据总览页面
  // Design: Architectural Minimalist - Soft Indigo/Violet
  // ============================================================

  // --- State ---
  let loading = $state(true);
  let data = $state(null);
  let toastMessage = $state('');
  let toastType = $state('success');
  let toastTimer = null;

  function showToast(message, type = 'success') {
    toastMessage = message;
    toastType = type;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastMessage = ''; }, 3000);
  }

  // Chart containers
  let monthTrendContainer = $state(null);
  let sixMonthContainer = $state(null);
  let checkInOutContainer = $state(null);

  // Chart instances
  let monthTrendChart = null;
  let sixMonthChart = null;
  let checkInOutChart = null;

  // --- Init Charts when containers are ready ---
  $effect(() => {
    if (monthTrendContainer) {
      requestAnimationFrame(() => {
        monthTrendChart = echarts.init(monthTrendContainer);
        if (data?.monthTrend) updateMonthTrendChart(data);
      });
    }
  });

  $effect(() => {
    if (sixMonthContainer) {
      requestAnimationFrame(() => {
        sixMonthChart = echarts.init(sixMonthContainer);
        if (data?.monthBar) updateSixMonthChart(data);
      });
    }
  });

  $effect(() => {
    if (checkInOutContainer) {
      requestAnimationFrame(() => {
        checkInOutChart = echarts.init(checkInOutContainer);
        if (data?.checkIn && data?.checkOut) updateCheckInOutChart(data);
      });
    }
  });

  // --- API Call ---
  async function fetchData() {
    loading = true;
    try {
      const response = await fetch('/api/AttendanceRecord/GetBoardData');
      const result = await response.json();
      data = result;
      if (monthTrendChart && result.monthTrend) updateMonthTrendChart(result);
      if (sixMonthChart && result.monthBar) updateSixMonthChart(result);
      if (checkInOutChart && result.checkIn && result.checkOut) updateCheckInOutChart(result);
    } catch (err) {
      console.error('加载数据失败:', err);
    } finally {
      loading = false;
    }
  }

  // --- Chart 1: 本月与上月累计工时趋势 ---
  function updateMonthTrendChart(result) {
    if (!monthTrendChart || !result?.monthTrend) return;
    const { labels, thisMonth, lastMonth } = result.monthTrend;

    monthTrendChart.setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { data: ['本月工时', '上月工时'], top: 0, textStyle: { fontSize: 11 } },
      grid: { left: '3%', right: '4%', bottom: '15%', top: 40, containLabel: true },
      xAxis: {
        type: 'category',
        data: labels,
        axisLabel: { interval: 4, fontSize: 10 }
      },
      yAxis: {
        type: 'value',
        name: '工时',
        nameTextStyle: { fontSize: 10 },
        axisLabel: { fontSize: 10 }
      },
      series: [
        {
          name: '本月工时',
          type: 'line',
          data: thisMonth,
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2, color: '#3B82F6' },
          itemStyle: { color: '#3B82F6' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(59, 130, 246, 0.3)' },
              { offset: 1, color: 'rgba(59, 130, 246, 0)' }
            ])
          }
        },
        {
          name: '上月工时',
          type: 'line',
          data: lastMonth,
          smooth: true,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { width: 2, color: '#93C5FD' },
          itemStyle: { color: '#93C5FD' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(147, 197, 253, 0.3)' },
              { offset: 1, color: 'rgba(147, 197, 253, 0)' }
            ])
          }
        }
      ]
    });
  }

  // --- Chart 2: 近6月工时总趋势 ---
  function updateSixMonthChart(result) {
    if (!sixMonthChart || !result?.monthBar) return;
    const { months, totals, overtimes } = result.monthBar;

    sixMonthChart.setOption({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { data: ['总工时', '非工作时间工时'], top: 0, textStyle: { fontSize: 11 } },
      grid: { left: '3%', right: '4%', bottom: '3%', top: 40, containLabel: true },
      xAxis: {
        type: 'category',
        data: months,
        axisTick: { alignWithLabel: true },
        axisLabel: { fontSize: 10 }
      },
      yAxis: {
        type: 'value',
        name: '工时(h)',
        nameTextStyle: { fontSize: 10 },
        axisLabel: { fontSize: 10 }
      },
      series: [
        {
          name: '总工时',
          type: 'line',
          data: totals,
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(30, 64, 175, 0.3)' },
              { offset: 1, color: 'rgba(30, 64, 175, 0)' }
            ])
          },
          lineStyle: { color: '#1E40AF' },
          symbol: 'circle',
          symbolSize: 8
        },
        {
          name: '非工作时间工时',
          type: 'line',
          data: overtimes,
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(59, 130, 246, 0.3)' },
              { offset: 1, color: 'rgba(59, 130, 246, 0)' }
            ])
          },
          lineStyle: { color: '#3B82F6' },
          symbol: 'triangle',
          symbolSize: 8
        }
      ]
    });
  }

  // --- Chart 3: 打卡时间趋势 ---
  function updateCheckInOutChart(result) {
    if (!checkInOutChart || !result?.checkIn || !result?.checkOut) return;

    const checkIn = result.checkIn;
    const checkOut = result.checkOut;

    function timeToNumber(timeStr) {
      if (!timeStr || typeof timeStr !== 'string' || !timeStr.includes(':')) return null;
      const [h, m] = timeStr.split(':').map(Number);
      if (isNaN(h) || isNaN(m)) return null;
      return h + m / 60;
    }

    checkInOutChart.setOption({
      tooltip: {
        trigger: 'axis',
        formatter: (params) => {
          let result_text = params[0].axisValue + '<br/>';
          params.forEach(p => {
            const value = p.value[1];
            if (value == null) return;
            const hours = Math.floor(value);
            const minutes = Math.round((value - hours) * 60);
            const timeStr = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
            result_text += `${p.marker} ${p.seriesName}: ${timeStr}<br/>`;
          });
          return result_text;
        }
      },
      legend: { data: ['上班打卡', '下班打卡'], top: 0, textStyle: { fontSize: 11 } },
      grid: { left: '3%', right: '4%', bottom: '15%', top: 40, containLabel: true },
      xAxis: {
        type: 'category',
        data: checkIn.dates,
        axisLabel: {
          interval: 2,
          rotate: 30,
          formatter: (value) => {
            const parts = value.split('.');
            return parts[1] ? parts[1] + '日' : value;
          },
          fontSize: 10
        }
      },
      yAxis: {
        type: 'value',
        min: 6,
        max: 24,
        interval: 3,
        axisLabel: {
          formatter: (value) => {
            const hours = Math.floor(value);
            const minutes = Math.round((value - hours) * 60);
            return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
          },
          fontSize: 10
        },
        splitLine: { lineStyle: { type: 'dashed' } }
      },
      series: [
        {
          name: '上班打卡',
          type: 'line',
          data: checkIn.dates.map((date, i) => [date, timeToNumber(checkIn.times[i])]),
          showSymbol: true,
          symbolSize: 10,
          itemStyle: { color: '#1E40AF' },
          lineStyle: { color: '#1E40AF', width: 2 }
        },
        {
          name: '下班打卡',
          type: 'line',
          data: checkOut.dates.map((date, i) => [date, timeToNumber(checkOut.times[i])]),
          showSymbol: true,
          symbolSize: 10,
          itemStyle: { color: '#3B82F6' },
          lineStyle: { color: '#3B82F6', width: 2 }
        }
      ]
    });
  }

  // --- Toggle Overtime ---
  async function toggleOvertime(item, action) {
    const endpoint = action === 0
      ? '/api/AttendanceRecord/CancelOverTimeWork'
      : '/api/AttendanceRecord/RestoreOverTimeWork';

    const payload = {
      date: item.date,
      contractunit: item.contractunit || '',
      start: item.start || '',
      end: item.end || '',
      duration: item.duration || 0,
      status: item.status
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) throw new Error('请求失败');
      const result = await response.json();

      if (action === 0) {
        item.status = '未申请';
        item.contractunit = '';
        item.start = '';
        item.end = '';
        item.duration = 0;
        showToast('已取消申请');
      } else {
        item.status = '待申请';
        item.contractunit = '待定';
        item.start = result.overStartTime || '';
        item.end = result.overEndTime || '';
        item.duration = result.totalHours || 0;
        showToast('已恢复申请');
      }
      data = { ...data };
    } catch (err) {
      console.error('操作失败:', err);
      showToast('操作失败', 'error');
    }
  }

  // --- Formatters ---
  function formatNumber(val, decimals = 1) {
    if (val == null) return '--';
    return Number(val).toFixed(decimals);
  }

  function formatTime(timeStr) {
    if (!timeStr) return '--';
    return timeStr.substring(0, 5);
  }

  function getTrendIcon(current, previous) {
    if (current >= previous) return { icon: '↑', color: '#10B981' };
    return { icon: '↓', color: '#EF4444' };
  }

  function getStatusBadge(status) {
    const map = {
      '已申请': { text: '已申请', class: 'bg-emerald-100 text-emerald-700' },
      '待申请': { text: '待申请', class: 'bg-amber-100 text-amber-700' },
      '未申请': { text: '未申请', class: 'bg-slate-100 text-slate-600' },
    };
    return map[status] || { text: status, class: 'bg-slate-100 text-slate-600' };
  }

  // --- Init ---
  onMount(() => {
    fetchData();

    const handleResize = () => {
      monthTrendChart?.resize();
      sixMonthChart?.resize();
      checkInOutChart?.resize();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      monthTrendChart?.dispose();
      sixMonthChart?.dispose();
      checkInOutChart?.dispose();
    };
  });
</script>

<!-- ============================================================
  Main Layout
============================================================ -->
<div class="app-shell">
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
      <h1 class="header-title">考勤总览</h1>
      <button class="refresh-btn" onclick={fetchData} disabled={loading}>
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class:spinning={loading} aria-label="刷新">
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
          <path d="M21 3v5h-5"/>
        </svg>
      </button>
    </div>
  </header>

  <!-- Content -->
  <main class="content-area">
    {#if loading}
      <div class="loading-state">
        <div class="spinner"></div>
        <span>加载中...</span>
      </div>
    {:else if data}
      <!-- Stat Cards -->
      <div class="stat-grid">
        <!-- 本月累计工时 -->
        <div class="stat-card">
          <div class="stat-header">
            <div class="stat-info">
              <span class="stat-label">本月累计工时</span>
              <span class="stat-value primary">{formatNumber(data.header?.thismonth, 1)}</span>
            </div>
            <div class="stat-icon primary">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"/>
                <polyline points="12 6 12 12 16 14"/>
              </svg>
            </div>
          </div>
          <div class="stat-trend">
            {#if data.header}
              {@const trend = getTrendIcon(data.header.thisvslastpercent || 0, 0)}
              <span style="color: {trend.color}">{trend.icon} {formatNumber(Math.abs(data.header.thisvslastpercent || 0), 1)}%</span>
            {/if}
            <span class="trend-label">较上月</span>
          </div>
        </div>

        <!-- 上月累计工时 -->
        <div class="stat-card">
          <div class="stat-header">
            <div class="stat-info">
              <span class="stat-label">上月累计工时</span>
              <span class="stat-value">{formatNumber(data.header?.lastmonth, 1)}</span>
            </div>
            <div class="stat-icon blue">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                <path d="M3 3v5h5"/>
              </svg>
            </div>
          </div>
          <div class="stat-trend">
            {#if data.header}
              {@const trend = getTrendIcon(data.header.lastvsbeforelastpercent || 0, 0)}
              <span style="color: {trend.color}">{trend.icon} {formatNumber(Math.abs(data.header.lastvsbeforelastpercent || 0), 1)}%</span>
            {/if}
            <span class="trend-label">较上上月</span>
          </div>
        </div>

        <!-- 日均工时 -->
        <div class="stat-card">
          <div class="stat-header">
            <div class="stat-info">
              <span class="stat-label">日均工时</span>
              <span class="stat-value">{formatNumber(data.avgWorkHours?.thismonth, 2)}h</span>
            </div>
            <div class="stat-icon green">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>
                <line x1="16" y1="2" x2="16" y2="6"/>
                <line x1="8" y1="2" x2="8" y2="6"/>
                <line x1="3" y1="10" x2="21" y2="10"/>
              </svg>
            </div>
          </div>
          <div class="stat-trend">
            {#if data.avgWorkHours}
              {@const diff = (data.avgWorkHours.thismonth || 0) - (data.avgWorkHours.lastmonth || 0)}
              {@const trend = getTrendIcon(diff, 0)}
              <span style="color: {trend.color}">{trend.icon} {formatNumber(Math.abs(diff), 2)}h</span>
            {/if}
            <span class="trend-label">较上月</span>
          </div>
        </div>

        <!-- 本月加班率 -->
        <div class="stat-card">
          <div class="stat-header">
            <div class="stat-info">
              <span class="stat-label">本月加班率</span>
              <span class="stat-value violet">{formatNumber(data.avgOverTime?.thismonth, 1)}%</span>
            </div>
            <div class="stat-icon violet">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="9 11 12 14 22 4"/>
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
              </svg>
            </div>
          </div>
          <div class="stat-trend">
            {#if data.avgOverTime}
              {@const diff = (data.avgOverTime.thismonth || 0) - (data.avgOverTime.lastmonth || 0)}
              {@const trend = getTrendIcon(diff, 0)}
              <span style="color: {trend.color}">{trend.icon} {formatNumber(Math.abs(diff), 1)}%</span>
            {/if}
            <span class="trend-label">较上月</span>
          </div>
        </div>
      </div>

      <!-- Chart 1: 本月与上月累计工时 -->
      <div class="card">
        <h3 class="card-title">本月与上月累计工时</h3>
        <div class="echarts-container" bind:this={monthTrendContainer}></div>
      </div>

      <!-- Chart 2: 近6月工时总趋势 -->
      <div class="card">
        <h3 class="card-title">近6月工时总趋势</h3>
        <div class="echarts-container" bind:this={sixMonthContainer}></div>
      </div>

      <!-- Chart 3: 打卡时间趋势 -->
      <div class="card">
        <h3 class="card-title">打卡时间趋势</h3>
        <div class="echarts-container" bind:this={checkInOutContainer}></div>
      </div>

      <!-- Overtime Records -->
      <div class="card">
        <h3 class="card-title">加班申请记录</h3>
        {#if data.overTimeRecord?.length > 0}
          <div class="record-list">
            {#each data.overTimeRecord as item}
              {@const badge = getStatusBadge(item.status)}
              <div class="record-item">
                <div class="record-header">
                  <span class="date-text">{item.date}</span>
                  <span class="status-badge {badge.class}">{badge.text}</span>
                </div>
                <div class="record-info">
                  <div class="record-row">
                    <span class="record-label">时长</span>
                    <span class="record-value highlight">{item.duration || 0}h</span>
                  </div>
                  <div class="record-row">
                    <span class="record-label">时间</span>
                    <span class="record-value font-mono">{item.start || '--'} - {item.end || '--'}</span>
                  </div>
                  {#if item.contractunit}
                    <div class="record-row">
                      <span class="record-label">项目</span>
                      <span class="record-value">{item.contractunit}</span>
                    </div>
                  {/if}
                </div>
                <div class="record-actions">
                  {#if item.status === '待申请'}
                    <button class="action-btn danger" onclick={() => toggleOvertime(item, 0)}>取消申请</button>
                  {:else if item.status === '未申请' && item.date === new Date().toISOString().slice(0, 10)}
                    <button class="action-btn primary" onclick={() => toggleOvertime(item, 1)}>恢复申请</button>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {:else}
          <div class="empty-state-small">
            <p>暂无加班申请记录</p>
          </div>
        {/if}
      </div>
    {:else}
      <div class="empty-state">
        <p>数据加载失败</p>
      </div>
    {/if}
  </main>
</div>

<style>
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

  /* Content Area */
  .content-area {
    flex: 1;
    overflow-y: auto;
    padding: 16px 20px;
    padding-bottom: 32px;
  }

  /* Loading */
  .loading-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 12px;
    padding: 60px 20px;
    color: #64748B;
  }

  .spinner {
    width: 36px;
    height: 36px;
    border: 3px solid #E2E8F0;
    border-top-color: #6366F1;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  /* Stat Grid */
  .stat-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
    margin-bottom: 16px;
  }

  .stat-card {
    background: white;
    border-radius: 14px;
    padding: 14px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  }

  .stat-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 10px;
  }

  .stat-info {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .stat-label {
    font-size: 11px;
    color: #94A3B8;
    font-weight: 500;
  }

  .stat-value {
    font-family: 'Manrope', sans-serif;
    font-size: 22px;
    font-weight: 700;
    color: #1E293B;
  }

  .stat-value.primary { color: #3B82F6; }
  .stat-value.violet { color: #7C3AED; }

  .stat-icon {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .stat-icon.primary { background: #DBEAFE; color: #3B82F6; }
  .stat-icon.blue { background: #DBEAFE; color: #1E40AF; }
  .stat-icon.green { background: #D1FAE5; color: #065F46; }
  .stat-icon.violet { background: #F3E8FF; color: #7C3AED; }

  .stat-trend {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
  }

  .trend-label {
    color: #94A3B8;
    font-weight: 400;
  }

  /* Card */
  .card {
    background: white;
    border-radius: 14px;
    padding: 16px;
    margin-bottom: 16px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  }

  .card-title {
    font-family: 'Manrope', sans-serif;
    font-size: 15px;
    font-weight: 700;
    color: #1E293B;
    margin-bottom: 16px;
  }

  /* ECharts Container */
  .echarts-container {
    width: 100%;
    height: 200px;
    display: block;
  }

  /* Time Stats */
  .time-stats {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 24px;
    padding: 8px 0;
  }

  .time-stat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .time-label {
    font-size: 12px;
    color: #94A3B8;
  }

  .time-value {
    font-family: 'Manrope', monospace;
    font-size: 28px;
    font-weight: 700;
    color: #1E293B;
  }

  .time-divider {
    width: 1px;
    height: 40px;
    background: #E2E8F0;
  }

  /* Record List */
  .record-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .record-item {
    padding: 12px;
    background: #F8FAFC;
    border-radius: 10px;
  }

  .record-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
  }

  .date-text {
    font-family: 'Manrope', monospace;
    font-size: 13px;
    font-weight: 600;
    color: #1E293B;
  }

  .status-badge {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 10px;
    font-size: 11px;
    font-weight: 600;
  }

  .bg-emerald-100 { background: #D1FAE5; }
  .text-emerald-700 { color: #047857; }
  .bg-amber-100 { background: #FEF3C7; }
  .text-amber-700 { color: #B45309; }
  .bg-slate-100 { background: #F1F5F9; }
  .text-slate-600 { color: #475569; }

  .record-info {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .record-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .record-label {
    font-size: 12px;
    color: #94A3B8;
  }

  .record-value {
    font-size: 13px;
    color: #475569;
    font-weight: 500;
  }

  .record-value.highlight {
    font-family: 'Manrope', sans-serif;
    font-weight: 700;
    color: #6366F1;
  }

  .record-value.font-mono {
    font-family: 'Manrope', monospace;
    font-size: 12px;
  }

  /* Empty State */
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 60px 20px;
    color: #64748B;
  }

  .empty-state-small {
    text-align: center;
    padding: 24px;
    color: #94A3B8;
    font-size: 14px;
  }

  /* Action Buttons */
  .record-actions {
    margin-top: 12px;
    padding-top: 12px;
    border-top: 1px solid #E2E8F0;
    display: flex;
    justify-content: flex-end;
  }

  .action-btn {
    padding: 6px 14px;
    border-radius: 6px;
    border: none;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
  }

  .action-btn.primary {
    background: #6366F1;
    color: white;
  }

  .action-btn.primary:hover {
    background: #5558E3;
  }

  .action-btn.danger {
    background: #FEE2E2;
    color: #DC2626;
  }

  .action-btn.danger:hover {
    background: #FECACA;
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

  /* Responsive */
  @media (max-width: 360px) {
    .stat-grid {
      gap: 8px;
    }

    .stat-card {
      padding: 12px;
    }

    .stat-value {
      font-size: 18px;
    }
  }
</style>
