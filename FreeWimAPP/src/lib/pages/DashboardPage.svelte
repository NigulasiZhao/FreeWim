<script>
  import { pullToRefresh } from '../motion/pullToRefresh.js';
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

    monthTrendChart.setOption(withAppleTheme({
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
    }));
  }

  // --- Chart 2: 近6月工时总趋势 ---
  function updateSixMonthChart(result) {
    if (!sixMonthChart || !result?.monthBar) return;
    const { months, totals, overtimes } = result.monthBar;

    sixMonthChart.setOption(withAppleTheme({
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
    }));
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

    checkInOutChart.setOption(withAppleTheme({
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
    }));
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
    if (current >= previous) return { icon: '↑', color: '#34C759' };
    return { icon: '↓', color: '#FF3B30' };
  }


  function withAppleTheme(opt) {
    const isDark = document.documentElement.dataset.theme === 'dark';
    const text = isDark ? '#98989F' : '#6C6C70';
    const line = isDark ? 'rgba(84, 84, 88, 0.36)' : 'rgba(60, 60, 67, 0.10)';
    const tint = isDark ? '#0A84FF' : '#007AFF';
    const colorMap = {
      '#3B82F6': tint, '#1E40AF': isDark ? '#409CFF' : '#0A62D0', '#93C5FD': '#64D2FF',
      'rgba(59, 130, 246, 0.3)': isDark ? 'rgba(10, 132, 255, 0.28)' : 'rgba(0, 122, 255, 0.22)',
      'rgba(59, 130, 246, 0)': 'rgba(0, 122, 255, 0)',
      'rgba(147, 197, 253, 0.3)': 'rgba(100, 210, 255, 0.18)',
      'rgba(147, 197, 253, 0)': 'rgba(100, 210, 255, 0)',
      'rgba(30, 64, 175, 0.3)': isDark ? 'rgba(64, 156, 255, 0.26)' : 'rgba(10, 98, 208, 0.20)',
      'rgba(30, 64, 175, 0)': 'rgba(10, 98, 208, 0)'
    };
    const walk = (node) => {
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (node && typeof node === 'object') {
        for (const k of Object.keys(node)) {
          if (k === 'color' && typeof node[k] === 'string' && colorMap[node[k]]) node[k] = colorMap[node[k]];
          else walk(node[k]);
        }
      }
    };
    walk(opt);
    opt.textStyle = { fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif' };
    if (opt.legend) opt.legend.textStyle = Object.assign({}, opt.legend.textStyle, { color: text });
    if (opt.tooltip) opt.tooltip = Object.assign({ backgroundColor: isDark ? 'rgba(44,44,46,0.96)' : 'rgba(255,255,255,0.96)', borderColor: 'rgba(120,120,128,0.2)', textStyle: { color: isDark ? '#F2F2F7' : '#1C1C1E', fontSize: 12 }, extraCssText: 'backdrop-filter: blur(12px); border-radius: 10px; box-shadow: 0 6px 20px rgba(0,0,0,0.12);' }, opt.tooltip);
    for (const ax of [opt.xAxis, opt.yAxis]) {
      if (!ax) continue;
      ax.axisLabel = Object.assign({}, ax.axisLabel, { color: text });
      ax.axisLine = Object.assign({ lineStyle: {} }, ax.axisLine, { lineStyle: Object.assign({ color: line }, ax.axisLine && ax.axisLine.lineStyle) });
      ax.splitLine = Object.assign({}, ax.splitLine || {}, { lineStyle: Object.assign({}, (ax.splitLine && ax.splitLine.lineStyle) || {}, { color: line }) });
      ax.axisTick = Object.assign({}, ax.axisTick || {}, { lineStyle: Object.assign({}, (ax.axisTick && ax.axisTick.lineStyle) || {}, { color: line }) });
      if (ax.nameTextStyle) ax.nameTextStyle = Object.assign({}, ax.nameTextStyle, { color: text });
    }
    return opt;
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
    const handleTheme = () => { if (data) { updateMonthTrendChart(data); updateSixMonthChart(data); updateCheckInOutChart(data); } };
    window.addEventListener('freewim-theme-changed', handleTheme);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('freewim-theme-changed', handleTheme);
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
      <button class="refresh-btn lg-glass" onclick={fetchData} disabled={loading}>
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class:spinning={loading} aria-label="刷新">
          <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/>
          <path d="M21 3v5h-5"/>
        </svg>
      </button>
    </div>
  </header>

  <!-- Content -->
  <main class="content-area" use:pullToRefresh={{ onRefresh: fetchData }}>
    {#if loading}
      <div class="loading-state">
        <div class="spinner"></div>
        <span>加载中...</span>
      </div>
    {:else if data}
      <!-- Stat Cards -->
      <div class="stat-grid">
        <!-- 本月累计工时 -->
        <div class="stat-card lg-glass">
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
        <div class="stat-card lg-glass">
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
        <div class="stat-card lg-glass">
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
        <div class="stat-card lg-glass">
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
      <div class="card lg-glass">
        <h3 class="card-title">本月与上月累计工时</h3>
        <div class="echarts-container" bind:this={monthTrendContainer}></div>
      </div>

      <!-- Chart 2: 近6月工时总趋势 -->
      <div class="card lg-glass">
        <h3 class="card-title">近6月工时总趋势</h3>
        <div class="echarts-container" bind:this={sixMonthContainer}></div>
      </div>

      <!-- Chart 3: 打卡时间趋势 -->
      <div class="card lg-glass">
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
    color: var(--a-secondary);
  }

  .spinner {
    width: 36px;
    height: 36px;
    border: 3px solid var(--a-sep);
    border-top-color: var(--a-tint);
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
    background: var(--lg-card-bg);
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
    color: var(--a-tertiary);
    font-weight: 500;
  }

  .stat-value {
    font-family: var(--a-font);
    font-size: 22px;
    font-weight: 700;
    color: var(--a-label);
  }

  .stat-value.primary { color: var(--a-tint); }
  .stat-value.violet { color: var(--a-purple); }

  .stat-icon {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .stat-icon.primary { background: var(--a-tint-bg); color: var(--a-tint); }
  .stat-icon.blue { background: var(--a-tint-bg); color: var(--a-tint); }
  .stat-icon.green { background: var(--a-green-bg); color: var(--a-green-text); }
  .stat-icon.violet { background: var(--a-purple-bg); color: var(--a-purple); }

  .stat-trend {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
    font-weight: 600;
  }

  .trend-label {
    color: var(--a-tertiary);
    font-weight: 400;
  }

  /* Card */
  .card {
    background: var(--lg-card-bg);
    border-radius: 14px;
    padding: 16px;
    margin-bottom: 16px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  }

  .card-title {
    font-family: var(--a-font);
    font-size: 15px;
    font-weight: 700;
    color: var(--a-label);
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
    color: var(--a-tertiary);
  }

  .time-value {
    font-family: 'Manrope', monospace;
    font-size: 28px;
    font-weight: 700;
    color: var(--a-label);
  }

  .time-divider {
    width: 1px;
    height: 40px;
    background: var(--a-sep);
  }

  /* Empty State */
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 60px 20px;
    color: var(--a-secondary);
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

</style>
