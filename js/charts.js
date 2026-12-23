/* Economist-style SVG charts and tables.
   Rules follow The Economist chart style guide (2017): main red #E3120B, accent palette, grey gridlines,
   black zero baseline only, title / subtitle with units / chart / source line at 75% black,
   direct labelling where possible, two-digit years on axes, neutral style for forecasts, no broken bar axes. */
(function (global) {
  const PAL = ["#006BA2", "#3EBCD2", "#379A8B", "#EBB434", "#B4BA39", "#9A607F", "#D1B07C", "#DB444B", "#758D99"];
  const RED = "#E3120B", BLACK = "#0C0C0C", GRID = "#B7C6CF", GREYBOX = "#E9EDF0", SRC = "#595959";
  const FONT = "'Fira Sans Condensed','Roboto Condensed','Arial Narrow',Arial,sans-serif";
  const FONT_B = "'Fira Sans','Roboto',Arial,sans-serif";
  const ctx = document.createElement("canvas").getContext("2d");
  function tw(t, size, weight) { ctx.font = `${weight || 400} ${size}px ${FONT}`; return ctx.measureText(String(t)).width; }
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function wrap(text, size, maxW, weight) {
    const words = String(text || "").split(/\s+/); const lines = []; let cur = "";
    for (const w of words) { const t = cur ? cur + " " + w : w; if (tw(t, size, weight) > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur); return lines;
  }
  function niceTicks(min, max, n) {
    if (min === max) { max = min + 1; }
    const span = max - min, step0 = span / Math.max(2, n || 5), mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const err = step0 / mag; const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step; const t = [];
    for (let v = lo; v <= hi + step * 1e-9; v += step) t.push(+v.toFixed(10));
    return t;
  }
  function fmt(v, f, step) {
    if (v == null || isNaN(v)) return "";
    const d = step != null && step < 1 ? Math.min(3, Math.ceil(-Math.log10(step) - 1e-9)) : 0;
    let s;
    if (f === "percent") s = (v * 100).toFixed(Math.max(0, d - 2));
    else s = Math.abs(v) >= 1000 && d === 0 ? v.toLocaleString("en-GB", { maximumFractionDigits: 0 }) : v.toFixed(d);
    return s.replace(/^-/, "-");
  }
  // x labels: two-digit years after the first ("2022 23 24"), months as "Jan 2024" -> Economist-like
  function xLabels(x) {
    const out = x.map(String); const yearLike = out.every(s => /^\d{4}$/.test(s));
    if (yearLike) return out.map((s, i) => (i === 0 || s.endsWith("00")) ? s : s.slice(2));
    return out;
  }
  function header(svg, spec, W, pad) {
    let y = 0; const parts = [];
    parts.push(`<rect x="0" y="0" width="${W}" height="${spec._h}" fill="#fff"/>`);
    parts.push(`<rect x="${pad}" y="0" width="38" height="7" fill="${RED}"/>`); // red tag
    y = 30;
    for (const l of wrap(spec.title || "", 19, W - 2 * pad, 700)) { parts.push(`<text x="${pad}" y="${y}" font-family="${FONT_B}" font-weight="700" font-size="19" fill="${BLACK}">${esc(l)}</text>`); y += 23; }
    for (const l of wrap(spec.subtitle || "", 15, W - 2 * pad)) { parts.push(`<text x="${pad}" y="${y}" font-family="${FONT}" font-size="15" fill="${BLACK}">${esc(l)}</text>`); y += 19; }
    return { y: y + 4, parts };
  }
  function footer(spec, W, pad, y) {
    const parts = []; y += 6;
    const src = spec.source ? (String(spec.source).match(/^sources?:/i) ? spec.source : "Source: " + spec.source) : "";
    for (const l of wrap(src, 12, W - 2 * pad, 300)) { y += 15; parts.push(`<text x="${pad}" y="${y}" font-family="${FONT}" font-weight="300" font-size="12" fill="${SRC}">${esc(l)}</text>`); }
    if (spec.note) for (const l of wrap(spec.note, 12, W - 2 * pad, 300)) { y += 15; parts.push(`<text x="${pad}" y="${y}" font-family="${FONT}" font-weight="300" font-size="12" fill="${SRC}">${esc(l)}</text>`); }
    return { y: y + 10, parts };
  }
  function legend(series, W, pad, y, colors) {
    const parts = []; let x = pad; const h = 16;
    series.forEach((s, i) => {
      const w = 12 + 6 + tw(s.name, 14, 500) + 16;
      if (x + w > W - pad) { x = pad; y += h + 4; }
      parts.push(`<rect x="${x}" y="${y + 2}" width="12" height="12" fill="${colors[i]}"/>`);
      parts.push(`<text x="${x + 18}" y="${y + 13}" font-family="${FONT}" font-weight="500" font-size="14" fill="${BLACK}">${esc(s.name)}</text>`);
      x += w;
    });
    return { y: y + h + 10, parts };
  }
  function colorsFor(series) {
    let k = 0;
    return series.map(s => s.color || (s.highlight ? "#DB444B" : (s.name && /^(other|rest|don.t know)/i.test(s.name) ? "#B7C6CF" : PAL[(k++) % PAL.length])));
  }

  function render(spec) {
    spec = JSON.parse(JSON.stringify(spec || {}));
    const type = (spec.type || "line").toLowerCase();
    const W = spec.width || 640, pad = 14;
    const series = (spec.series || []).filter(s => s && (s.values || s.points));
    const colors = colorsFor(series);
    spec._h = 9999;
    const head = header(null, spec, W, pad);
    let y = head.y; const parts = head.parts.slice(1);
    const horizontal = type === "bar" || type === "stacked_bar";
    const stacked = type.startsWith("stacked");
    const useLegend = series.length > 1 && (type !== "line" || series.length > 4 || spec.legend === true) && spec.legend !== false;
    if (useLegend) { const lg = legend(series, W, pad, y, colors); parts.push(...lg.parts); y = lg.y; }
    const plotTop = y + 8;
    const fmtY = spec.y_format || "number";
    let plot = [], bottom;
    if (type === "scatter") bottom = scatter(); else if (horizontal) bottom = bars(); else bottom = cartesian();
    parts.push(...plot);
    const foot = footer(spec, W, pad, bottom);
    parts.push(...foot.parts);
    const H = foot.y;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(spec.title)}"><rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>${parts.join("")}</svg>`;
    return svg;

    function yScaleRange(vals, includeZero) {
      let lo = Math.min(...vals), hi = Math.max(...vals);
      if (includeZero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
      if (spec.y_min != null) lo = spec.y_min; if (spec.y_max != null) hi = spec.y_max;
      const t = niceTicks(lo, hi, 5); return t;
    }
    function cartesian() {
      const x = (spec.x || []).map(String); const n = x.length;
      const H = spec.height || 300; const left = pad, right = W - pad;
      let vals = [];
      if (stacked) { for (let i = 0; i < n; i++) { let p = 0, q = 0; series.forEach(s => { const v = +s.values[i] || 0; if (v >= 0) p += v; else q += v; }); vals.push(p, q); } }
      else series.forEach(s => s.values.forEach(v => { if (v != null && !isNaN(v)) vals.push(+v); }));
      if (!vals.length) vals = [0, 1];
      const isCol = type === "column" || type === "stacked_column";
      const ticks = yScaleRange(vals, isCol || spec.include_zero || (fmtY !== "percent" && Math.min(...vals) >= 0 && Math.min(...vals) < 0.25 * Math.max(...vals)));
      const lo = ticks[0], hi = ticks[ticks.length - 1];
      const labW = Math.max(...ticks.map(t => tw(fmt(t, fmtY, ticks[1] - ticks[0]), 13))) + 6;
      const pr = right - labW; // y labels on the right
      const top = plotTop, bot = top + H;
      const Y = v => bot - (v - lo) / (hi - lo) * (bot - top);
      const band = (pr - left) / Math.max(1, n);
      const X = i => isCol ? left + band * (i + 0.5) : left + (n === 1 ? (pr - left) / 2 : i * (pr - left) / (n - 1));
      // forecast shading
      let fi = spec.forecast_from != null ? (typeof spec.forecast_from === "number" && spec.forecast_from < n && !x.includes(String(spec.forecast_from)) ? spec.forecast_from : x.indexOf(String(spec.forecast_from))) : -1;
      if (fi > 0) {
        const fx = isCol ? left + band * fi : (X(fi - 1) + X(fi)) / 2;
        plot.push(`<rect x="${fx}" y="${top}" width="${pr - fx + (isCol ? 0 : 4)}" height="${bot - top}" fill="${GREYBOX}"/>`);
        plot.push(`<text x="${fx + 5}" y="${top + 13}" font-family="${FONT}" font-size="12" fill="#3F5661" font-weight="500">${esc(spec.forecast_label || "Forecast")}</text>`);
      }
      ticks.forEach(t => {
        const yy = Y(t);
        plot.push(`<line x1="${left}" x2="${right}" y1="${yy}" y2="${yy}" stroke="${t === 0 ? BLACK : GRID}" stroke-width="${t === 0 ? 1.2 : 0.8}"/>`);
        plot.push(`<text x="${right}" y="${yy - 4}" text-anchor="end" font-family="${FONT}" font-size="13" fill="${BLACK}">${esc(fmt(t, fmtY, ticks[1] - ticks[0]))}</text>`);
      });
      // x axis ticks and labels
      const xl = xLabels(x); const maxLab = Math.max(...xl.map(s => tw(s, 13)));
      const room = isCol ? band : (pr - left) / Math.max(1, n - 1);
      let every = Math.max(1, Math.ceil((maxLab + 8) / Math.max(1, room)));
      if (spec.x_label_every) every = spec.x_label_every;
      const monthly = x.every(s => /^\d{4}-\d{2}$/.test(s));
      if (monthly) {
        const jan = []; x.forEach((s, i) => { if (+s.slice(5) === 1) jan.push(i); });
        const everyY = Math.max(1, Math.ceil((tw("2022", 13) + 10) / Math.max(1, 12 * room)));
        let firstShown = true;
        jan.forEach((i, k) => {
          if (k % everyY !== 0) return;
          const xx = X(i), yr = x[i].slice(0, 4), lab = firstShown || yr.endsWith("00") ? yr : yr.slice(2); firstShown = false;
          plot.push(`<line x1="${xx}" x2="${xx}" y1="${bot}" y2="${bot + 5}" stroke="${BLACK}" stroke-width="1"/>`);
          plot.push(`<text x="${xx + 3}" y="${bot + 19}" font-family="${FONT}" font-size="13" fill="${BLACK}">${esc(lab)}</text>`);
        });
      } else {
        for (let i = 0; i < n; i++) {
          if (i % every !== 0) continue;
          const xx = X(i);
          plot.push(`<line x1="${xx}" x2="${xx}" y1="${bot}" y2="${bot + 5}" stroke="${BLACK}" stroke-width="1"/>`);
          plot.push(`<text x="${xx}" y="${bot + 19}" text-anchor="middle" font-family="${FONT}" font-size="13" fill="${BLACK}">${esc(xl[i])}</text>`);
        }
      }
      if (isCol) {
        const k = stacked ? 1 : series.length; const gw = band * 0.72, bw = gw / k;
        for (let i = 0; i < n; i++) {
          let pos = 0, neg = 0;
          series.forEach((s, j) => {
            const v = +s.values[i]; if (v == null || isNaN(v)) return;
            let y0, y1, bx;
            if (stacked) { bx = X(i) - gw / 2; if (v >= 0) { y0 = Y(pos); pos += v; y1 = Y(pos); } else { y0 = Y(neg); neg += v; y1 = Y(neg); } }
            else { bx = X(i) - gw / 2 + j * bw; y0 = Y(Math.max(lo, 0)); y1 = Y(v); }
            const yTop = Math.min(y0, y1), h = Math.abs(y1 - y0);
            const fc = fi > 0 && i >= fi;
            plot.push(`<rect x="${bx}" y="${yTop}" width="${Math.max(1, (stacked ? gw : bw) - (stacked ? 0 : 1))}" height="${h}" fill="${colors[j]}" ${fc ? 'fill-opacity="0.55"' : ""}/>`);
          });
        }
        if (lo <= 0 && hi >= 0) plot.push(`<line x1="${left}" x2="${pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="${BLACK}" stroke-width="1.2"/>`);
      } else {
        const ends = [];
        series.forEach((s, j) => {
          let d = "", started = false;
          s.values.forEach((v, i) => { if (v == null || isNaN(v)) { started = false; return; } d += (started ? "L" : "M") + X(i).toFixed(1) + "," + Y(+v).toFixed(1); started = true; });
          if (type === "area") {
            const first = s.values.findIndex(v => v != null), last = s.values.length - 1 - [...s.values].reverse().findIndex(v => v != null);
            plot.push(`<path d="${d}L${X(last)},${Y(Math.max(lo, 0))}L${X(first)},${Y(Math.max(lo, 0))}Z" fill="${colors[j]}" fill-opacity="0.35"/>`);
          }
          plot.push(`<path d="${d}" fill="none" stroke="${colors[j]}" stroke-width="${s.highlight ? 3 : 2.4}" stroke-linejoin="round" stroke-linecap="round" ${s.dashed ? 'stroke-dasharray="5,3"' : ""}/>`);
          const li = s.values.length - 1 - [...s.values].reverse().findIndex(v => v != null && !isNaN(v));
          if (li >= 0 && li < s.values.length) ends.push({ j, y: Y(+s.values[li]), x: X(li), name: s.name });
        });
        if (!useLegend && series.length > 1) { // direct labels at the left of the plot area, near each line's start, Economist-like
          ends.sort((a, b) => a.y - b.y);
          for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 15) ends[k].y = ends[k - 1].y + 15;
          ends.forEach(e => plot.push(`<text x="${Math.min(e.x, pr) - 4}" y="${e.y - 7}" text-anchor="end" font-family="${FONT}" font-weight="500" font-size="14" fill="${colors[e.j]}">${esc(e.name)}</text>`));
        }
        if (lo < 0 && hi > 0) plot.push(`<line x1="${left}" x2="${pr}" y1="${Y(0)}" y2="${Y(0)}" stroke="${BLACK}" stroke-width="1.2"/>`);
      }
      return bot + 26;
    }
    function bars() {
      const cats = (spec.x || spec.categories || []).map(String); const n = cats.length;
      const rowH = spec.bar_height || 24, gap = 6;
      const labW = Math.min(W * 0.38, Math.max(...cats.map(c => tw(c, 14))) + 10);
      let vals = [];
      if (stacked) for (let i = 0; i < n; i++) { let p = 0, q = 0; series.forEach(s => { const v = +s.values[i] || 0; if (v >= 0) p += v; else q += v; }); vals.push(p, q); }
      else series.forEach(s => s.values.forEach(v => vals.push(+v || 0)));
      const ticks = yScaleRange(vals, true); const lo = ticks[0], hi = ticks[ticks.length - 1];
      const left = pad + labW, right = W - pad - 10;
      const Xv = v => left + (v - lo) / (hi - lo) * (right - left);
      const top = plotTop + 18; const k = stacked ? 1 : series.length;
      const bot = top + n * (rowH * (stacked ? 1 : Math.max(1, k * 0.75)) + gap);
      ticks.forEach(t => {
        const xx = Xv(t);
        plot.push(`<line x1="${xx}" x2="${xx}" y1="${top - 4}" y2="${bot}" stroke="${t === 0 ? BLACK : GRID}" stroke-width="${t === 0 ? 1.2 : 0.8}"/>`);
        plot.push(`<text x="${xx}" y="${top - 8}" text-anchor="middle" font-family="${FONT}" font-size="13" fill="${BLACK}">${esc(fmt(t, fmtY, ticks[1] - ticks[0]))}</text>`);
      });
      let yy = top;
      for (let i = 0; i < n; i++) {
        const h = rowH * (stacked ? 1 : Math.max(1, k * 0.75)); const bh = h / k;
        plot.push(`<text x="${pad}" y="${yy + h / 2 + 5}" font-family="${FONT}" font-size="14" fill="${BLACK}">${esc(cats[i])}</text>`);
        let pos = 0, neg = 0;
        series.forEach((s, j) => {
          const v = +s.values[i] || 0; let x0, x1, by;
          if (stacked) { by = yy; if (v >= 0) { x0 = Xv(pos); pos += v; x1 = Xv(pos); } else { x0 = Xv(neg); neg += v; x1 = Xv(neg); } }
          else { by = yy + j * bh; x0 = Xv(0); x1 = Xv(v); }
          plot.push(`<rect x="${Math.min(x0, x1)}" y="${by}" width="${Math.max(1, Math.abs(x1 - x0))}" height="${(stacked ? h : bh) - 2}" fill="${colors[j]}"/>`);
          if (spec.value_labels && !stacked) plot.push(`<text x="${Math.max(x0, x1) + 4}" y="${by + (bh - 2) / 2 + 5}" font-family="${FONT}" font-size="12" fill="${BLACK}">${esc(fmt(v, fmtY, (ticks[1] - ticks[0]) / 10))}</text>`);
        });
        yy += h + gap;
      }
      return bot + 8;
    }
    function scatter() {
      const H = spec.height || 320; const pts = []; series.forEach((s, j) => (s.points || []).forEach(p => pts.push({ ...p, j })));
      const xs = pts.map(p => +p.x), ys = pts.map(p => +p.y);
      const tx = niceTicks(spec.x_min != null ? spec.x_min : Math.min(...xs), spec.x_max != null ? spec.x_max : Math.max(...xs), 5);
      const ty = yScaleRange(ys, false);
      const labW = Math.max(...ty.map(t => tw(fmt(t, fmtY, ty[1] - ty[0]), 13))) + 6;
      const left = pad, right = W - pad, pr = right - labW, top = plotTop, bot = top + H;
      const X = v => left + (v - tx[0]) / (tx[tx.length - 1] - tx[0]) * (pr - left);
      const Y = v => bot - (v - ty[0]) / (ty[ty.length - 1] - ty[0]) * (bot - top);
      ty.forEach(t => { plot.push(`<line x1="${left}" x2="${right}" y1="${Y(t)}" y2="${Y(t)}" stroke="${t === 0 ? BLACK : GRID}" stroke-width="0.8"/>`); plot.push(`<text x="${right}" y="${Y(t) - 4}" text-anchor="end" font-family="${FONT}" font-size="13">${esc(fmt(t, fmtY, ty[1] - ty[0]))}</text>`); });
      tx.forEach(t => { plot.push(`<line x1="${X(t)}" x2="${X(t)}" y1="${bot}" y2="${bot + 5}" stroke="${BLACK}"/>`); plot.push(`<text x="${X(t)}" y="${bot + 19}" text-anchor="middle" font-family="${FONT}" font-size="13">${esc(fmt(t, spec.x_format || "number", tx[1] - tx[0]))}</text>`); });
      if (spec.trend) { const t = spec.trend; plot.push(`<line x1="${X(tx[0])}" x2="${X(tx[tx.length - 1])}" y1="${Y(t.a + t.b * tx[0])}" y2="${Y(t.a + t.b * tx[tx.length - 1])}" stroke="${BLACK}" stroke-width="1" stroke-dasharray="3,1"/>`); }
      pts.forEach(p => { plot.push(`<circle cx="${X(+p.x)}" cy="${Y(+p.y)}" r="4.5" fill="${colors[p.j]}" fill-opacity="${p.highlight ? 1 : 0.6}"/>`); if (p.label) plot.push(`<text x="${X(+p.x) + 6}" y="${Y(+p.y) - 5}" font-family="${FONT}" font-size="12" fill="#3F5661">${esc(p.label)}</text>`); });
      if (spec.x_title) plot.push(`<text x="${pr}" y="${bot + 36}" text-anchor="end" font-family="${FONT}" font-size="13" fill="${BLACK}">${esc(spec.x_title)}</text>`);
      return bot + (spec.x_title ? 42 : 26);
    }
  }

  function table(spec) {
    const cols = spec.columns || []; const rows = spec.rows || [];
    const hl = new Set((spec.highlight_rows || []).map(Number));
    const isNum = v => typeof v === "number";
    const f = (v, j) => {
      if (v == null) return "";
      if (!isNum(v)) return esc(v);
      const fm = (spec.formats || [])[j];
      if (fm === "percent") return (v * 100).toFixed(spec.decimals != null ? spec.decimals : 1) + "%";
      const d = fm && /^\d$/.test(String(fm)) ? +fm : (Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 10 ? 1 : 2);
      return v.toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
    };
    let h = `<div class="ec-table"><div class="ec-tag"></div>`;
    if (spec.title) h += `<div class="ec-title">${esc(spec.title)}</div>`;
    if (spec.subtitle) h += `<div class="ec-sub">${esc(spec.subtitle)}</div>`;
    h += `<div class="ec-tscroll"><table><thead><tr>${cols.map((c, j) => `<th class="${rows.some(r => isNum(r[j])) ? "num" : ""}">${esc(c)}</th>`).join("")}</tr></thead><tbody>`;
    rows.forEach((r, i) => { h += `<tr class="${hl.has(i) ? "hl" : ""}">${r.map((v, j) => `<td class="${isNum(v) ? "num" : ""}">${f(v, j)}</td>`).join("")}</tr>`; });
    h += `</tbody></table></div>`;
    if (spec.source) h += `<div class="ec-src">${esc(/^sources?:/i.test(spec.source) ? spec.source : "Source: " + spec.source)}</div>`;
    if (spec.note) h += `<div class="ec-src">${esc(spec.note)}</div>`;
    return h + `</div>`;
  }
  global.EconCharts = { render, table, PAL };
})(window);
