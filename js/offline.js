/* Offline prototype: show a pre-computed question and answer for a number from 1 to 5,000. */
(() => {
  "use strict";
  const $ = s => document.querySelector(s);
  const N = (window.QB || []).length;   // 5000
  const LEVEL = ["", "Very simple", "Simple", "Moderate", "Complex", "Very complex"];
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fmt = n => n.toLocaleString("en-GB");

  // logo: local file if present, otherwise hide (no internet needed)
  const logo = $("#logo"); logo.onerror = () => { logo.style.display = "none"; };

  function ask(again, text) {
    const box = $("#qnum"); box.value = ""; box.focus();
    $("#msg").textContent = again ? text : "";
  }

  function show(raw) {
    const s = String(raw).trim().replace(/,/g, "");
    if (!/^\d+$/.test(s) || +s < 1 || +s > N) {
      const t = String(raw).trim();
      ask(true, t ? `"${t}" is not a valid entry. Please enter a number between 1 and ${N}.` : `Please enter a number between 1 and ${N}.`);
      return;
    }
    const n = +s, r = window.QB[n - 1];
    const parts = [];
    parts.push(`<div class="qhead"><span class="qnum">Question ${fmt(n)} of ${fmt(N)}</span><span class="qsec">${esc(r.x)} · ${esc(r.t)}</span><span class="lvl l${r.d}">${LEVEL[r.d]} (${r.d}/5)</span></div>`);
    parts.push(`<h2 class="q">${esc(r.q)}</h2>`);
    parts.push(`<div class="ans"><span class="k">Answer</span><p>${esc(r.a)}</p></div>`);
    parts.push(`<div class="figs" id="figs"></div>`);
    parts.push(`<div class="meta"><p><span class="k">How it was computed</span> ${esc(r.w)}</p><p><span class="k">Basis</span> ${esc(r.b.charAt(0).toUpperCase() + r.b.slice(1))}</p><p class="src">${esc(window.QB_SRC[r.s])}</p></div>`);
    $("#main").classList.remove("home");
    $("#result").innerHTML = `<article class="card">${parts.join("")}</article>`;
    const figs = $("#figs");
    if (r.c) {
      try {
        const svg = EconCharts.render(r.c); const f = document.createElement("div"); f.className = "figure"; f.innerHTML = svg;
        const t = document.createElement("div"); t.className = "figtools"; t.innerHTML = `<a data-k="svg">Download chart (SVG)</a><a data-k="png">Download chart (PNG)</a>`;
        t.onclick = e => { const k = e.target.dataset.k; if (k === "svg") dl(`Vinmar_Q${n}.svg`, new Blob([svg], { type: "image/svg+xml" })); if (k === "png") png(svg, `Vinmar_Q${n}`); };
        f.appendChild(t); figs.appendChild(f);
      } catch (e) { /* a chart that cannot be drawn is skipped; the answer text stands on its own */ }
    }
    if (r.tb) { const d = document.createElement("div"); d.innerHTML = EconCharts.table(r.tb); figs.appendChild(d); }
    ask(false);
    $("#result").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function dl(name, blob) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
  function png(svg, name) {
    const img = new Image(); const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    img.onload = () => { const c = document.createElement("canvas"); c.width = img.width * 2; c.height = img.height * 2; const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.scale(2, 2); g.drawImage(img, 0, 0); c.toBlob(b => dl(name + ".png", b)); URL.revokeObjectURL(url); };
    img.src = url;
  }
  $("#form").onsubmit = e => { e.preventDefault(); show($("#qnum").value); };
  if (!N) $("#msg").textContent = "The question bank (js/bank.js) did not load. Keep the folder structure intact.";
  $("#qnum").focus();
})();
