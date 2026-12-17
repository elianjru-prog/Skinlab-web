// ===========================
// SKINLAB - CONSENTIMIENTO.JS
// Banner de cookies: Aceptar y Rechazar con el mismo peso, más "Configurar".
// La elección se recuerda 6 meses. Rechazar = no se carga Analytics.
// ===========================

import { el, ico, atraparFoco } from "./util.js";
import { activarAnalitica, borrarCookiesAnalitica } from "./analitica.js";

const CLAVE = "skinlab-cookies";
const VIGENCIA = 182 * 24 * 60 * 60 * 1000;

function leer() {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE));
    if (c && typeof c.estadisticas === "boolean" && Date.now() - c.t < VIGENCIA) return c;
  } catch { /* nada guardado */ }
  return null;
}

function guardar(estadisticas) {
  const antes = leer();
  try { localStorage.setItem(CLAVE, JSON.stringify({ estadisticas, t: Date.now() })); } catch { /* modo privado */ }
  if (estadisticas) activarAnalitica();
  else if (antes?.estadisticas) {
    // Retiró el permiso: se borran las cookies y se recarga sin Analytics.
    borrarCookiesAnalitica();
    location.reload();
  }
}

let banner = null;

function cerrarBanner() {
  if (!banner) return;
  const b = banner;
  banner = null;
  b.classList.add("cookies--sale");
  b.addEventListener("animationend", () => b.remove(), { once: true });
  setTimeout(() => b.remove(), 400);
}

function mostrarBanner() {
  const aceptar = el("button", { class: "btn btn--primario", type: "button" }, "Aceptar");
  const rechazar = el("button", { class: "btn btn--secundario", type: "button" }, "Rechazar");
  const configurar = el("button", { class: "cookies__config", type: "button" }, "Configurar");
  banner = el("section", { class: "cookies", "aria-label": "Aviso de cookies" },
    el("p", { class: "cookies__texto" },
      "Usamos cookies para entender qué productos te gustan más y mejorar la web. ",
      el("a", { class: "enlace", href: "/privacidad" }, "Más información")),
    el("div", { class: "cookies__acciones" }, rechazar, aceptar),
    configurar);
  aceptar.addEventListener("click", () => { guardar(true); cerrarBanner(); });
  rechazar.addEventListener("click", () => { guardar(false); cerrarBanner(); });
  configurar.addEventListener("click", () => abrirConfiguracion());
  document.body.append(banner);
}

/** Modal "Configurar cookies" (también se abre desde el pie de página). */
export function abrirConfiguracion() {
  const actual = leer();
  const interruptor = (id, titulo, texto, marcado, bloqueado) => {
    const input = el("input", { type: "checkbox", id, role: "switch", checked: marcado, disabled: bloqueado });
    return {
      input,
      nodo: el("div", { class: "interruptor" },
        el("label", { class: "interruptor__texto", for: id }, el("strong", {}, titulo), el("span", {}, texto)),
        el("span", { class: "switch" }, input, el("span", { class: "switch__pista", "aria-hidden": "true" })))
    };
  };
  const nec = interruptor("ck-nec", "Necesarias", "Seguridad del sitio y recordar esta elección. Siempre activas.", true, true);
  const est = interruptor("ck-est", "Estadísticas", "Google Analytics: qué páginas y productos se ven más. Sin publicidad.", actual?.estadisticas === true, false);
  const guardarBtn = el("button", { class: "btn btn--primario", type: "button" }, "Guardar");
  const cerrarBtn = el("button", { class: "btn-ico", type: "button", "aria-label": "Cerrar" });
  cerrarBtn.append(ico("cerrar"));
  const dialogo = el("dialog", { class: "modal", "aria-labelledby": "ck-titulo" },
    el("div", { class: "modal__cab" }, el("h2", { class: "modal__titulo", id: "ck-titulo" }, "Configurar cookies"), cerrarBtn),
    el("div", { class: "modal__cuerpo" }, nec.nodo, est.nodo),
    el("div", { class: "modal__pie" }, guardarBtn));
  const soltar = atraparFoco(dialogo);
  const origen = document.activeElement;
  const cerrar = () => { soltar(); dialogo.close(); dialogo.remove(); origen?.focus?.(); };
  cerrarBtn.addEventListener("click", cerrar);
  dialogo.addEventListener("cancel", (e) => { e.preventDefault(); cerrar(); });
  dialogo.addEventListener("click", (e) => { if (e.target === dialogo) cerrar(); });
  guardarBtn.addEventListener("click", () => { guardar(est.input.checked); cerrarBanner(); cerrar(); });
  document.body.append(dialogo);
  dialogo.showModal();
  est.input.focus();
}

export function iniciarConsentimiento() {
  const c = leer();
  if (!c) mostrarBanner();
  else if (c.estadisticas) activarAnalitica();
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-config-cookies]")) abrirConfiguracion();
  });
}

