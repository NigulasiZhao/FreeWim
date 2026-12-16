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

  /* Empty State */
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 60px 20px;
    color: #64748B;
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
