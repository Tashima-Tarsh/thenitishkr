import * as echarts from 'echarts';

export function renderAnalyticsChart(containerEl, { title, labels = [], series = [] }) {
  if (!containerEl) return null;
  const existing = echarts.getInstanceByDom(containerEl);
  const chart = existing || echarts.init(containerEl);
  chart.setOption({
    title: { text: title, textStyle: { fontSize: 13, fontWeight: 600 } },
    tooltip: { trigger: 'axis' },
    grid: { left: 42, right: 16, top: 40, bottom: 28 },
    xAxis: { type: 'category', data: labels },
    yAxis: { type: 'value' },
    series: series.map(s => ({
      name: s.name,
      type: s.type || 'line',
      smooth: true,
      data: s.data,
    })),
  });
  return chart;
}
