/* PROYECTO VANGUARD · Costos estimados de interferencias
   Módulo independiente: lee COSTO_EST de las capas INTERF de ArcGIS Online con la sesión ya
   iniciada del dashboard y lo muestra (1) en el panel Interferencias, (2) en la pestaña "Costos".
   Regla anti-duplicado: solo se suman los registros con CONTAR = "SI". */
(function () {
  "use strict";
  var ITEMS = {
    fisica: "9230215ea8f24784a7b51412b3a52dc6",   // INTERF - Área afectada física
    inscrita: "fd9a564159e84faebe9f8476bd2025c4"  // INTERF - Área afectada inscrita
  };
  var PORTAL = "https://www.arcgis.com/sharing/rest/content/items/";
  var S = { rows: [], total: 0, area: 0, ok: false, err: "", loading: false };
  var fmt = function (n, d) { return Number(n || 0).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }); };
  var money = function (n) { return "S/ " + fmt(n, 2); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* ---------- estilos ---------- */
  var st = document.createElement("style");
  st.textContent =
    ".cst{padding:10px 12px;display:flex;flex-direction:column;gap:8px;min-height:0}" +
    ".cst-k{display:flex;gap:8px;flex-wrap:wrap}" +
    ".cst-k .ik{flex:1 1 130px}" +
    ".cst-t{width:100%;border-collapse:collapse;font-size:12px;font-variant-numeric:tabular-nums}" +
    ".cst-t th{position:sticky;top:0;background:var(--panel-2);text-align:right;color:var(--muted);font-weight:600;padding:5px 8px;border-bottom:1px solid var(--line);cursor:pointer;white-space:nowrap}" +
    ".cst-t th:first-child,.cst-t th:nth-child(2),.cst-t td:first-child,.cst-t td:nth-child(2){text-align:left}" +
    ".cst-t td{padding:4px 8px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}" +
    ".cst-t td:nth-child(2){max-width:240px;overflow:hidden;text-overflow:ellipsis}" +
    ".cst-t tbody tr{cursor:pointer}.cst-t tbody tr:hover{background:var(--accent-soft)}" +
    ".cst-t tfoot td{font-weight:700;border-top:2px solid var(--line-2);position:sticky;bottom:0;background:var(--panel)}" +
    ".cst-b{display:inline-block;height:6px;border-radius:3px;background:#2cb5e8;vertical-align:middle;margin-left:6px}" +
    ".cst-n{color:var(--muted);font-size:11px;line-height:1.4}" +
    ".cst-w{overflow:auto;flex:1;min-height:0}" +
    ".afe .cst-l{color:var(--accent);font-weight:600;margin-top:2px}";
  document.head.appendChild(st);

  /* ---------- carga de datos ---------- */
  function req(url, q) {
    return new Promise(function (res, rej) {
      require(["esri/request"], function (esriRequest) {
        esriRequest(url, { query: q, responseType: "json" }).then(function (r) { res(r.data); }, rej);
      });
    });
  }
  function layerRows(id) {
    return req(PORTAL + id, { f: "json" }).then(function (it) {
      if (!it.url) throw new Error("Capa sin URL (" + id + ")");
      return req(it.url + "/0/query", { f: "json", where: "1=1", outFields: "*", returnGeometry: false });
    }).then(function (q) {
      if (q.error) throw new Error(q.error.message || "Error de consulta");
      return q.features.map(function (f) { return f.attributes; });
    });
  }
  function load() {
    if (S.loading) return;
    S.loading = true;
    Promise.all([layerRows(ITEMS.fisica), layerRows(ITEMS.inscrita)]).then(function (r) {
      var by = {};
      r[0].concat(r[1]).forEach(function (a) {
        if (String(a.CONTAR || "").toUpperCase() !== "SI" || !a.COD_AFECT) return;
        var k = a.COD_AFECT, o = by[k] || (by[k] = { cod: k, titular: "", area: 0, costo: 0 });
        o.area += Number(a.A_EST_M2) || 0;
        o.costo += Number(a.COSTO_EST) || 0;
        o.titular = o.titular || a.PROPIETAR || a.PROPIETARIO || "";
      });
      S.rows = Object.keys(by).sort().map(function (k) { return by[k]; });
      S.total = S.rows.reduce(function (s, o) { return s + o.costo; }, 0);
      S.area = S.rows.reduce(function (s, o) { return s + o.area; }, 0);
      S.ok = S.rows.length > 0;
      S.err = S.ok ? "" : "Las capas no tienen costos cargados (campo COSTO_EST).";
    }).catch(function (e) {
      S.ok = false; S.err = "No se pudieron leer los costos: " + (e && e.message ? e.message : e);
    }).then(function () { S.loading = false; render(); });
  }

  /* ---------- panel Interferencias (izquierda) ---------- */
  function decoratePanel() {
    var body = $("#intBody");
    if (!body || !S.ok) return;
    var map = {}; S.rows.forEach(function (o) { map[o.cod] = o; });
    var k = $(".ikpis", body);
    if (k && !$(".ik.cst-ik", k)) {
      var d = document.createElement("div");
      d.className = "ik cst-ik";
      d.innerHTML = '<div class="l">Costo estimado</div><div class="v">' + fmt(S.total, 2) + "<small> S/</small></div>";
      d.style.cursor = "pointer"; d.title = "Ver detalle en la pestaña Costos";
      d.onclick = function () { openTab(); };
      k.appendChild(d);
    }
    body.querySelectorAll(".afe[data-afe]").forEach(function (c) {
      if ($(".cst-l", c)) return;
      var o = map[c.getAttribute("data-afe")];
      var l = document.createElement("div");
      l.className = "a3 cst-l";
      l.textContent = o ? "Costo est. " + money(o.costo) : "Costo est.: sin polígono en el informe";
      if (!o) { l.style.color = "var(--muted)"; l.style.fontWeight = "400"; }
      c.appendChild(l);
    });
  }

  /* ---------- pestaña Costos (panel inferior) ---------- */
  var sortK = "costo", sortD = -1;
  function addTab() {
    var tabs = $("#dtabs"), dock = $("#dock");
    if (!tabs || !dock || $('[data-t="cos"]', tabs)) return;
    var b = document.createElement("button");
    b.setAttribute("data-t", "cos"); b.textContent = "Costos";
    tabs.insertBefore(b, $('[data-t="tbl"]', tabs));
    var p = document.createElement("div");
    p.className = "pane"; p.setAttribute("data-p", "cos");
    p.innerHTML = '<div class="card-b" id="cstBody"><div class="empty">Cargando costos…</div></div>';
    dock.appendChild(p);
  }
  function openTab() {
    var b = $('#dtabs [data-t="cos"]');
    if (b) b.click();
    var dock = $("#dock");
    if (dock && $("#dockMin") && dock.classList.contains("min")) $("#dockMin").click();
  }
  function renderTab() {
    var el = $("#cstBody");
    if (!el) return;
    if (S.loading && !S.rows.length) { el.innerHTML = '<div class="empty">Cargando costos…</div>'; return; }
    if (!S.ok) { el.innerHTML = '<div class="empty"><b>Costos no disponibles</b>' + esc(S.err || "Inicia sesión para ver los costos.") + "</div>"; return; }
    var rows = S.rows.slice().sort(function (a, b) {
      var x = a[sortK], y = b[sortK];
      return (typeof x === "string" ? x.localeCompare(y) : x - y) * sortD;
    });
    var max = Math.max.apply(null, S.rows.map(function (o) { return o.costo; })) || 1;
    var h = '<div class="cst"><div class="cst-k">' +
      '<div class="ik"><div class="l">Costo estimado total</div><div class="v">' + fmt(S.total, 2) + "<small> S/</small></div></div>" +
      '<div class="ik"><div class="l">Área valorizada</div><div class="v">' + fmt(S.area, 2) + "<small> m²</small></div></div>" +
      '<div class="ik"><div class="l">Afectados con costo</div><div class="v">' + S.rows.length + "</div></div>" +
      '<div class="ik"><div class="l">Valor unitario</div><div class="v">20.00<small> S/ m²</small></div></div>' +
      '</div><div class="cst-w"><table class="cst-t"><thead><tr>' +
      [["cod", "Código"], ["titular", "Titular"], ["area", "Área m²"], ["costo", "Costo S/"], ["pct", "% total"]].map(function (c) {
        var ar = c[0] === sortK ? (sortD < 0 ? " ▾" : " ▴") : "";
        return '<th data-s="' + c[0] + '">' + c[1] + ar + "</th>";
      }).join("") + "</tr></thead><tbody>" +
      rows.map(function (o) {
        var pc = S.total ? o.costo / S.total * 100 : 0;
        return '<tr data-c="' + esc(o.cod) + '"><td><b>' + esc(o.cod) + "</b></td><td title=\"" + esc(o.titular) + '">' + esc(o.titular) + "</td><td>" + fmt(o.area, 2) +
          "</td><td>" + fmt(o.costo, 2) + '<span class="cst-b" style="width:' + Math.max(2, Math.round(o.costo / max * 60)) + 'px"></span></td><td>' + fmt(pc, 1) + "</td></tr>";
      }).join("") +
      '</tbody><tfoot><tr><td colspan="2">Total</td><td>' + fmt(S.area, 2) + "</td><td>" + fmt(S.total, 2) + "</td><td>100.0</td></tr></tfoot></table></div>" +
      '<div class="cst-n">Fuente: Informe Técnico de Interferencias R00 (05/10/2026), cap. VI. Valor del terreno a S/ 20.00 por m² sobre la mayor área (física o inscrita). ' +
      "No incluye cultivos, edificaciones, cercos, infraestructura, indemnizaciones ni saneamiento legal. " +
      '<button class="tb" id="cstCsv">CSV</button></div></div>';
    el.innerHTML = h;
    el.querySelectorAll("th[data-s]").forEach(function (t) {
      t.onclick = function () {
        var k = t.getAttribute("data-s"); if (k === "pct") k = "costo";
        if (sortK === k) sortD = -sortD; else { sortK = k; sortD = k === "cod" || k === "titular" ? 1 : -1; }
        renderTab();
      };
    });
    el.querySelectorAll("tbody tr").forEach(function (tr) {
      tr.onclick = function () {
        var card = $('#intBody .afe[data-afe="' + tr.getAttribute("data-c") + '"]');
        if (card) card.click();
      };
    });
    var csv = $("#cstCsv");
    if (csv) csv.onclick = function () {
      var t = "Codigo;Titular;Area_m2;Costo_S\n" + S.rows.map(function (o) {
        return [o.cod, '"' + o.titular.replace(/"/g, "''") + '"', o.area.toFixed(2), o.costo.toFixed(2)].join(";");
      }).join("\n") + "\nTOTAL;;" + S.area.toFixed(2) + ";" + S.total.toFixed(2);
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob(["﻿" + t], { type: "text/csv" }));
      a.download = "costos_estimados_interferencias.csv"; a.click();
    };
  }
  function render() { addTab(); renderTab(); decoratePanel(); }

  /* ---------- arranque ---------- */
  var busy = false;
  function watch() {
    var body = $("#intPanel");
    if (!body) return setTimeout(watch, 800);
    new MutationObserver(function () {
      if (busy) return; busy = true;
      setTimeout(function () { busy = false; decoratePanel(); }, 60);
    }).observe(body, { childList: true, subtree: true });
  }
  function hasSession() {
    return new Promise(function (res) {
      try { require(["esri/kernel"], function (k) { res(k.id && k.id.credentials && k.id.credentials.length > 0); }); } catch (e) { res(false); }
    });
  }
  function boot(n) {
    addTab(); watch();
    hasSession().then(function (ok) {
      if (ok) load();
      else if (n < 90) setTimeout(function () { boot(n + 1); }, 2000);
      else { S.err = "Inicia sesión para ver los costos."; render(); }
    });
  }
  window.addEventListener("load", function () { setTimeout(function () { boot(0); }, 500); });
})();
