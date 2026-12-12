/* PROYECTO VANGUARD · conecta la pantalla de ingreso (#pi) con el dashboard.
   - Mientras el dashboard carga muestra el panel del proyecto con un indicador de carga.
   - Cuando ArcGIS pide credenciales, muestra el formulario propio en lugar del diálogo gris nativo.
   - No modifica el código del dashboard: solo envuelve IdentityManager.getCredential.
   Debe cargarse en <head>, justo después del script de ArcGIS (js.arcgis.com). */
(function () {
  "use strict";
  var PORTAL = "https://www.arcgis.com", PREFIJO = "vanguard_";
  var $ = function (s) { return document.querySelector(s); };
  var domListo = new Promise(function (res) {
    if (document.readyState !== "loading") res(); else document.addEventListener("DOMContentLoaded", res);
  });

  function modoCarga() {
    var pi = $("#pi"), g = $("#gate");
    if (!pi) return;
    var cargando = !!g && !g.hidden && getComputedStyle(g).display !== "none";
    pi.classList.toggle("pi-load", true);
    pi.classList.toggle("on", cargando);
    var t = g && g.querySelector("h2"), p = g && g.querySelector("p");
    if ($("#piLoadT")) $("#piLoadT").textContent = (t && t.textContent) || "Cargando…";
    if ($("#piLoadP")) $("#piLoadP").textContent = (p && p.textContent) || "";
  }

  domListo.then(function () {
    var g = $("#gate");
    if (g) new MutationObserver(function () {
      var pi = $("#pi");
      if (pi && pi.classList.contains("on") && !pi.classList.contains("pi-load")) return; // formulario abierto
      modoCarga();
    }).observe(g, { attributes: true, childList: true, subtree: true, characterData: true });
    modoCarga();
    // "Salir": además de cerrar la sesión, borra el token guardado para que no reingrese solo
    var out = $("#btnOut");
    if (out) out.addEventListener("click", function (ev) {
      if (window.PantallaIngreso) { ev.stopImmediatePropagation(); ev.preventDefault(); window.PantallaIngreso.cerrarSesion(); }
    }, true);
  });

  var pendiente = null;
  function asegurar(IM) {
    if (IM.credentials && IM.credentials.length) return Promise.resolve();   // ya hay sesión en esta página
    return domListo.then(function () {
      var pi = $("#pi");
      if (!window.PantallaIngreso || !pi) return;                             // sin pantalla: deja el diálogo nativo
      pi.classList.remove("pi-load"); pi.classList.add("on");
      return window.PantallaIngreso.asegurarSesion({ IdentityManager: IM, portal: PORTAL, prefijo: PREFIJO })
        .then(function () { modoCarga(); }, function () { modoCarga(); });
    });
  }

  require(["esri/identity/IdentityManager"], function (IM) {
    var orig = IM.getCredential;
    if (typeof orig !== "function") return;
    IM.getCredential = function () {
      var self = this, args = arguments;
      if (!pendiente) pendiente = asegurar(IM);
      return pendiente.then(function () { return orig.apply(self, args); });
    };
  });
})();
