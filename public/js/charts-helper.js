/**
 * Shared chart renderer helper for F18 (Analytics) and F19 (Source ROI).
 * Uses Chart.js when loaded from CDN and falls back to clean native HTML5 Canvas rendering if offline.
 */
const HireIQCharts = {
  instances: {},

  renderBarChart(canvasId, { labels, datasets, horizontal = false, yUnit = '' }) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;

    if (window.Chart) {
      if (this.instances[canvasId]) {
        this.instances[canvasId].destroy();
      }
      this.instances[canvasId] = new window.Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels,
          datasets: datasets.map(ds => ({
            label: ds.label,
            data: ds.data,
            backgroundColor: ds.color || '#2563eb',
            borderRadius: 6,
            maxBarThickness: 42
          }))
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          indexAxis: horizontal ? 'y' : 'x',
          plugins: {
            legend: { display: datasets.length > 1, position: 'top' }
          },
          scales: {
            x: { beginAtZero: true, grid: { color: '#f1f5f9' } },
            y: { beginAtZero: true, grid: { color: '#f1f5f9' } }
          }
        }
      });
      return;
    }

    // Native Canvas fallback if Chart.js CDN is unreachable
    const ctx = canvas.getContext('2d');
    const width = (canvas.width = canvas.parentElement ? canvas.parentElement.clientWidth || 500 : 500);
    const height = (canvas.height = 260);
    ctx.clearRect(0, 0, width, height);

    if (!labels || labels.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '13px sans-serif';
      ctx.fillText('No chart data available for selected filters.', 20, 120);
      return;
    }

    const allVals = datasets.flatMap(d => d.data.map(v => Number(v) || 0));
    const maxVal = Math.max(1, ...allVals);
    const padLeft = 44;
    const padBottom = 42;
    const padTop = 28;
    const padRight = 16;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    // Axes
    ctx.strokeStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(padLeft, padTop);
    ctx.lineTo(padLeft, padTop + plotH);
    ctx.lineTo(padLeft + plotW, padTop + plotH);
    ctx.stroke();

    const groupW = plotW / labels.length;
    const barW = Math.min(28, (groupW * 0.72) / datasets.length);

    labels.forEach((lbl, i) => {
      const gx = padLeft + i * groupW + groupW * 0.14;
      datasets.forEach((ds, j) => {
        const val = Number(ds.data[i]) || 0;
        const barH = (val / maxVal) * (plotH - 12);
        const bx = gx + j * (barW + 3);
        const by = padTop + plotH - barH;
        ctx.fillStyle = Array.isArray(ds.color) ? (ds.color[i] || '#2563eb') : (ds.color || '#2563eb');
        ctx.fillRect(bx, by, barW, barH);

        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`${val}${yUnit}`, bx, by - 4);
      });

      ctx.fillStyle = '#475569';
      ctx.font = '11px sans-serif';
      const shortLbl = String(lbl).length > 14 ? String(lbl).slice(0, 12) + '..' : String(lbl);
      ctx.fillText(shortLbl, gx, padTop + plotH + 16);
    });
  }
};
