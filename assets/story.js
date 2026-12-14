// Gràfics de la història. Dades: window.HB (data/data.js, generat amb R).
(function () {
  const H = window.HB;
  const css = getComputedStyle(document.documentElement);
  const tok = (n) => css.getPropertyValue(n).trim();
  const C = {
    surface: tok("--surface"), ink: tok("--ink"), ink2: tok("--ink-2"),
    grid: tok("--grid"), axis: tok("--axis"),
    Lisboa: tok("--lisboa"), Algarve: tok("--algarve"),
    risc: tok("--risc"), neutre: tok("--neutre"),
  };
  const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

  // ---- Format català ----
  const pct = (v, d = 0) => (v * 100).toLocaleString("ca-ES", { minimumFractionDigits: d, maximumFractionDigits: d }) + "%";
  const nf = (v) => Math.round(v).toLocaleString("ca-ES");
  const meur = (v) => (v / 1e6).toLocaleString("ca-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " M€";
  const MESOS = ["gen", "feb", "mar", "abr", "mai", "jun", "jul", "ago", "set", "oct", "nov", "des"];

  // ---- Base comuna dels gràfics ----
  const axis = (extra = {}) => ({
    gridcolor: C.grid, linecolor: C.axis, zerolinecolor: C.axis, tickcolor: C.axis,
    tickfont: { color: C.ink2, size: 13 }, title: { font: { color: C.ink2, size: 13 } },
    fixedrange: true, ...extra,
  });
  const layout = (extra = {}) => ({
    paper_bgcolor: C.surface, plot_bgcolor: C.surface,
    font: { family: FONT, color: C.ink, size: 13 },
    margin: { t: 16, r: 24, b: 48, l: 56 },
    showlegend: false, bargap: 0.25,
    hoverlabel: { bgcolor: C.surface, bordercolor: C.axis, font: { family: FONT, color: C.ink, size: 13 } },
    ...extra,
  });
  const config = { responsive: true, displayModeBar: false };
  const draw = (id, traces, lay) => Plotly.react(id, traces, lay, config);

  // Taula de dades accessible (els tooltips mai són l'única via per llegir un valor)
  function table(id, headers, rows) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = "<summary>Veure les dades en una taula</summary><table><thead><tr>" +
      headers.map((h) => `<th>${h}</th>`).join("") + "</tr></thead><tbody>" +
      rows.map((r) => "<tr>" + r.map((v, i) => `<td class="${i ? "n" : ""}">${v}</td>`).join("") + "</tr>").join("") +
      "</tbody></table>";
  }

  function tiles(id, items) {
    document.getElementById(id).innerHTML = items.map((t) =>
      `<div class="tile"><div class="valor">${t.v}</div><div class="etiqueta">${t.c ? `<span class="marca" style="background:${t.c}"></span>` : ""}${t.l}</div></div>`
    ).join("");
  }

  // ===== Portada =====
  tiles("tiles-hero", [
    { v: nf(H.total.reserves), l: "reserves analitzades en dos hotels" },
    { v: pct(H.total.taxa, 1), l: "es van acabar cancel·lant" },
    { v: meur(H.total.ingres_cancelat), l: "d'ingrés reservat que es va cancel·lar" },
  ]);

  // ===== 1. Taxa mensual per hotel =====
  (function () {
    const hotels = ["Lisboa", "Algarve"];
    const traces = hotels.map((h) => {
      const d = H.mesos.filter((m) => m.hotel === h);
      return {
        type: "scatter", mode: "lines+markers", name: h,
        x: d.map((m) => MESOS[m.mes - 1]), y: d.map((m) => m.taxa),
        line: { color: C[h], width: 2 },
        marker: { color: C[h], size: 8, line: { color: C.surface, width: 2 } },
        customdata: d.map((m) => [nf(m.reserves), m.antelacio]),
        hovertemplate: `<b>${h} · %{x}</b><br>%{y:.1%} cancel·lades<br>%{customdata[0]} reserves · antelació mitjana %{customdata[1]} dies<extra></extra>`,
      };
    });
    // Etiquetes directes al final de cada línia
    const ann = hotels.map((h) => {
      const d = H.mesos.filter((m) => m.hotel === h);
      const last = d[d.length - 1];
      return { x: "des", y: last.taxa, text: `<b>${h}</b> ${pct(last.taxa)}`, showarrow: false,
               xanchor: "left", xshift: 10, font: { color: C.ink, size: 13 } };
    });
    draw("g-mesos", traces, layout({
      margin: { t: 16, r: 110, b: 40, l: 56 },
      hovermode: "x unified",
      xaxis: axis({ showgrid: false }),
      yaxis: axis({ tickformat: ".0%", range: [0, 0.55], dtick: 0.1 }),
      annotations: ann,
    }));
    table("t-mesos", ["Mes", "Lisboa", "Algarve"],
      MESOS.map((m, i) => [m, ...["Lisboa", "Algarve"].map((h) => pct(H.mesos.find((r) => r.hotel === h && r.mes === i + 1).taxa, 1))]));
  })();

  // ===== 2. Antelació =====
  function barresAntelacio(id, rows, opts = {}) {
    const llindar = 0.5;
    const colors = rows.map((r) => (r.taxa >= llindar ? C.risc : C.neutre));
    const traces = [{
      type: "bar", x: rows.map((r) => r.antelacio), y: rows.map((r) => r.taxa),
      marker: { color: colors, cornerradius: 4 },
      text: rows.map((r) => pct(r.taxa)), textposition: "outside", cliponaxis: false,
      textfont: { color: C.ink, size: 13 },
      customdata: rows.map((r) => nf(r.reserves)),
      hovertemplate: "<b>%{x}</b><br>%{y:.1%} cancel·lades<br>%{customdata} reserves<extra></extra>",
    }];
    if (opts.fantasma) {
      // Valors amb totes les reserves, com a referència
      traces.unshift({
        type: "bar", x: opts.fantasma.map((r) => r.antelacio), y: opts.fantasma.map((r) => r.taxa),
        marker: { color: "rgba(0,0,0,0)", line: { color: C.axis, width: 1.5 } },
        hoverinfo: "skip",
      });
    }
    draw(id, traces, layout({
      barmode: "overlay",
      xaxis: axis({ showgrid: false }),
      yaxis: axis({ tickformat: ".0%", range: [0, 0.8], dtick: 0.2 }),
      shapes: [{ type: "line", xref: "paper", x0: 0, x1: 1, y0: llindar, y1: llindar,
                 line: { color: C.ink2, width: 1 } }],
      annotations: [{ xref: "paper", x: 0, y: llindar, yanchor: "bottom", xanchor: "left",
                      text: "La meitat de les reserves", showarrow: false, font: { color: C.ink2, size: 12 } }],
    }));
  }
  barresAntelacio("g-antelacio", H.antelacio.totes);
  table("t-antelacio", ["Antelació", "Reserves", "% cancel·lades", "% de l'ingrés cancel·lat"],
    H.antelacio.totes.map((r) => [r.antelacio, nf(r.reserves), pct(r.taxa, 1), pct(r.pct_ingres, 1)]));

  // ===== 3. Canal =====
  (function () {
    const rows = [...H.segment].reverse(); // el més gran a dalt
    const top = H.segment[0].seg;
    draw("g-segment", [{
      type: "bar", orientation: "h",
      y: rows.map((r) => r.seg), x: rows.map((r) => r.pct_ingres),
      marker: { color: rows.map((r) => (r.seg === top ? C.risc : C.neutre)), cornerradius: 4 },
      text: rows.map((r) => (r.seg === top ? `<b>${pct(r.pct_ingres)}</b> de l'ingrés cancel·lat` : pct(r.pct_ingres))),
      textposition: "outside", cliponaxis: false, textfont: { color: C.ink, size: 13 },
      customdata: rows.map((r) => [meur(r.ingres_cancelat), pct(r.taxa, 1), nf(r.reserves)]),
      hovertemplate: "<b>%{y}</b><br>%{customdata[0]} cancel·lats (%{x:.1%} del total)<br>Taxa de cancel·lació: %{customdata[1]}<br>%{customdata[2]} reserves<extra></extra>",
    }], layout({
      margin: { t: 8, r: 40, b: 40, l: 150 },
      xaxis: axis({ tickformat: ".0%", range: [0, 0.85], dtick: 0.2 }),
      yaxis: axis({ showgrid: false, ticksuffix: "  " }),
    }));
    table("t-segment", ["Canal", "Reserves", "% cancel·lades", "Ingrés cancel·lat", "% del total"],
      H.segment.map((r) => [r.seg, nf(r.reserves), pct(r.taxa, 1), meur(r.ingres_cancelat), pct(r.pct_ingres, 1)]));
  })();

  // ===== 4. Senyals del client =====
  (function () {
    const rows = [...H.senyals].reverse();
    const lab = rows.map((r) => `${r.grup}`);
    // Separador visual entre senyals: etiqueta del grup a l'eix
    draw("g-senyals", [{
      type: "bar", orientation: "h", y: lab, x: rows.map((r) => r.taxa),
      marker: { color: rows.map((r) => (r.risc ? C.risc : C.neutre)), cornerradius: 4 },
      text: rows.map((r) => pct(r.taxa)), textposition: "outside", cliponaxis: false,
      textfont: { color: C.ink, size: 13 },
      customdata: rows.map((r) => [r.senyal, nf(r.reserves)]),
      hovertemplate: "<b>%{customdata[0]}: %{y}</b><br>%{x:.1%} cancel·lades<br>%{customdata[1]} reserves<extra></extra>",
    }], layout({
      margin: { t: 8, r: 48, b: 40, l: 170 },
      bargap: 0.3,
      xaxis: axis({ tickformat: ".0%", range: [0, 1.05], dtick: 0.25 }),
      yaxis: axis({ showgrid: false, ticksuffix: "  " }),
      shapes: [1.5, 3.5].map((y) => ({ type: "line", xref: "paper", x0: -0.45, x1: 1, y0: y, y1: y,
                                        line: { color: C.grid, width: 1 } })),
    }));
    table("t-senyals", ["Senyal", "Grup", "Reserves", "% cancel·lades"],
      H.senyals.map((r) => [r.senyal, r.grup, nf(r.reserves), pct(r.taxa, 1)]));
  })();

  // ===== 5. Dipòsit i reserves no reemborsables =====
  (function () {
    const rows = [...H.diposit].reverse();
    draw("g-diposit", [{
      type: "bar", orientation: "h", y: rows.map((r) => r.tipus), x: rows.map((r) => r.taxa),
      marker: { color: rows.map((r) => (r.tipus === "No reemborsable" ? C.risc : C.neutre)), cornerradius: 4 },
      text: rows.map((r) => `${pct(r.taxa)}  ·  ${nf(r.reserves)} reserves`), textposition: "outside", cliponaxis: false,
      textfont: { color: C.ink, size: 13 },
      hovertemplate: "<b>%{y}</b><br>%{x:.1%} cancel·lades<extra></extra>",
    }], layout({
      margin: { t: 8, r: 24, b: 40, l: 130 },
      xaxis: axis({ tickformat: ".0%", range: [0, 1.6], tickvals: [0, 0.25, 0.5, 0.75, 1] }),
      yaxis: axis({ showgrid: false, ticksuffix: "  " }),
    }));
    table("t-diposit", ["Tipus de dipòsit", "Reserves", "% cancel·lades"],
      H.diposit.map((r) => [r.tipus, nf(r.reserves), pct(r.taxa, 1)]));

    // Interruptor amb / sense no reemborsables
    const btns = document.querySelectorAll(".toggle button");
    function mostra(clau) {
      btns.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.nr === clau)));
      barresAntelacio("g-nr", H.antelacio[clau], clau === "sense_nr" ? { fantasma: H.antelacio.totes } : {});
    }
    btns.forEach((b) => b.addEventListener("click", () => mostra(b.dataset.nr)));
    mostra("totes");

    const P = H.perfil_nr;
    const fmt = (v, m) => (m.startsWith("%") ? Math.round(v) + "%" : m.startsWith("Antelació") ? Math.round(v) : v.toLocaleString("ca-ES", { maximumFractionDigits: 2 }));
    document.getElementById("t-perfil").innerHTML =
      "<thead><tr><th></th><th style='text-align:right'>No reemborsables</th><th style='text-align:right'>Resta</th></tr></thead><tbody>" +
      [["Reserves en blocs de 10 o més", Math.round(P.pct_blocs10 * 100) + "%", "—"],
       ...P.comparativa.map((c) => [c.mesura, fmt(c.nr, c.mesura), fmt(c.resta, c.mesura)]),
       ["% de l'ingrés cancel·lat total", pct(P.pct_ingres_cancelat), pct(1 - P.pct_ingres_cancelat)]]
        .map((r) => `<tr><td>${r[0]}</td><td class="n destaca">${r[1]}</td><td class="n">${r[2]}</td></tr>`).join("") +
      "</tbody>";
  })();

  // ===== 6. Reventa i capacitat =====
  (function () {
    const R = Object.fromEntries(H.reventa.map((r) => [r.hotel, r]));
    document.getElementById("cap-lis").textContent = R.Lisboa.capacitat;
    document.getElementById("cap-alg").textContent = R.Algarve.capacitat;
    const cancel = R.Lisboa.ingres_cancelat + R.Algarve.ingres_cancelat;
    const perdut = R.Lisboa.ingres_perdut_max + R.Algarve.ingres_perdut_max;
    const nits = R.Lisboa.nits_cancelades + R.Algarve.nits_cancelades;
    const reoc = R.Lisboa.pct_reocupades_min * R.Lisboa.nits_cancelades + R.Algarve.pct_reocupades_min * R.Algarve.nits_cancelades;
    tiles("tiles-reventa", [
      { v: pct(reoc / nits), l: "de les nits cancel·lades es van tornar a ocupar, com a mínim" },
      { v: meur(cancel), l: "d'ingrés cancel·lat (agost 2015 – juliol 2017)" },
      { v: "≤ " + meur(perdut), l: `es podria haver perdut de veritat (${pct(perdut / cancel)} del cancel·lat)` },
    ]);

    const hotels = ["Lisboa", "Algarve"];
    const traces = [];
    hotels.forEach((h, i) => {
      const d = H.nits_mes.filter((r) => r.hotel === h);
      const ax = i === 0 ? "" : "2";
      const common = { type: "bar", x: d.map((r) => MESOS[r.mes - 1]), xaxis: "x" + ax, yaxis: "y" + ax,
                       customdata: d.map((r) => [h, nf(r.reocupades), nf(r.buides_max), pct(r.ocupacio)]) };
      traces.push({ ...common, name: "Tornades a ocupar", y: d.map((r) => r.reocupades),
        marker: { color: C.neutre, cornerradius: 0, line: { color: C.surface, width: 1 } },
        hovertemplate: "<b>%{customdata[0]} · %{x}</b><br>Tornades a ocupar: %{customdata[1]} nits<br>Potencialment buides: %{customdata[2]} nits<br>Ocupació mitjana: %{customdata[3]}<extra></extra>" });
      traces.push({ ...common, name: "Potencialment buides", y: d.map((r) => r.buides_max),
        marker: { color: C.risc, cornerradius: 4, line: { color: C.surface, width: 1 } },
        hovertemplate: "<b>%{customdata[0]} · %{x}</b><br>Tornades a ocupar: %{customdata[1]} nits<br>Potencialment buides: %{customdata[2]} nits<br>Ocupació mitjana: %{customdata[3]}<extra></extra>" });
    });
    const yax = axis({ title: { text: "Nits", font: { color: C.ink2, size: 12 } }, separatethousands: true, tickformat: ",d" });
    draw("g-reventa", traces, layout({
      barmode: "stack", separators: ",.",
      grid: { rows: 2, columns: 1, pattern: "independent", roworder: "top to bottom" },
      margin: { t: 28, r: 16, b: 32, l: 64 },
      xaxis: axis({ showgrid: false }), xaxis2: axis({ showgrid: false }),
      yaxis: { ...yax, domain: [0.56, 1] }, yaxis2: { ...yax, domain: [0, 0.42] },
      annotations: [
        { text: "<b>Lisboa</b> · hotel urbà", xref: "paper", yref: "paper", x: 0, y: 1.0, yanchor: "bottom", xanchor: "left", showarrow: false, font: { size: 13, color: C.ink } },
        { text: "<b>Algarve</b> · resort", xref: "paper", yref: "paper", x: 0, y: 0.43, yanchor: "bottom", xanchor: "left", showarrow: false, font: { size: 13, color: C.ink } },
      ],
    }));
    table("t-reventa", ["Hotel", "Mes", "Tornades a ocupar (mín.)", "Potencialment buides (màx.)", "Ocupació mitjana"],
      H.nits_mes.map((r) => [r.hotel, MESOS[r.mes - 1], nf(r.reocupades), nf(r.buides_max), pct(r.ocupacio)]));
  })();

  // ===== Navegació: capítol actiu =====
  const links = [...document.querySelectorAll("nav.toc a")];
  const obs = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) links.forEach((a) => a.classList.toggle("actiu", a.getAttribute("href") === "#" + e.target.id));
    });
  }, { rootMargin: "-40% 0px -55% 0px" });
  document.querySelectorAll("header.hero, section.capitol").forEach((s) => obs.observe(s));
})();
