// ===========================
// SKINLAB PANEL - COMUN.JS
// Avisos con "Deshacer", confirmaciones, campos de formulario y errores.
// ===========================

import { $, el, ico, atraparFoco } from "../util.js";

export function aviso(texto, { icono = "check", accion = null, duracion = 3500, error = false } = {}) {
  const caja = $("#avisos");
  const nodo = el("div", { class: "aviso" + (error ? " aviso--error" : "") }, ico(error ? "alerta" : icono, "ico ico--s"), el("span", {}, texto));
  const quitar = () => { nodo.classList.add("aviso--sale"); setTimeout(() => nodo.remove(), 200); };
  if (accion) {
    const b = el("button", { type: "button" }, accion.texto);
    b.addEventListener("click", () => { quitar(); accion.alHacer(); });
    nodo.append(b);
  }
  caja.append(nodo);
  setTimeout(quitar, accion ? Math.max(duracion, 6000) : duracion);
}

/** Mensaje entendible para errores de Firebase/imgbb. */
export function mensajeError(e) {
  const c = e?.code || "";
  if (c === "permission-denied" || c === "firestore/permission-denied") return "No se pudo guardar: sin permiso o cambios muy seguidos. Espera unos segundos e inténtalo otra vez.";
  if (c === "unavailable" || c.includes("network")) return "Sin conexión. Revisa tu internet e inténtalo de nuevo.";
  if (c === "resource-exhausted") return "Se alcanzó el límite gratis de hoy. Inténtalo mañana.";
  return e?.message && !c ? e.message : "Algo salió mal. Inténtalo de nuevo.";
}

/**
 * Diálogo de confirmación. Si `escribir` tiene texto, hay que teclearlo
 * igual para habilitar el botón (para borrar definitivamente).
 */
export function confirmar({ titulo, texto, boton = "Confirmar", peligro = false, escribir = "" }) {
  return new Promise((resolver) => {
    const entrada = escribir ? el("input", { class: "entrada", type: "text", autocomplete: "off", "aria-label": `Escribe: ${escribir}` }) : null;
    const ok = el("button", { class: "btn " + (peligro ? "btn--peligro" : "btn--primario"), type: "button", disabled: !!escribir }, boton);
    const no = el("button", { class: "btn btn--secundario", type: "button" }, "Cancelar");
    const d = el("dialog", { class: "modal", "aria-labelledby": "cf-t" },
      el("div", { class: "modal__cab" }, el("h2", { class: "modal__titulo", id: "cf-t" }, titulo)),
      el("div", { class: "modal__cuerpo" },
        el("p", {}, texto),
        escribir ? el("p", { class: "campo__ayuda" }, "Para confirmar escribe: ", el("strong", {}, escribir)) : null,
        entrada),
      el("div", { class: "modal__pie" }, no, ok));
    const soltar = atraparFoco(d);
    const origen = document.activeElement;
    const fin = (v) => { soltar(); d.close(); d.remove(); origen?.focus?.(); resolver(v); };
    entrada?.addEventListener("input", () => { ok.disabled = entrada.value.trim() !== escribir; });
    ok.addEventListener("click", () => fin(true));
    no.addEventListener("click", () => fin(false));
    d.addEventListener("cancel", (e) => { e.preventDefault(); fin(false); });
    document.body.append(d);
    d.showModal();
    (entrada || no).focus();
  });
}

let idCampo = 0;
/** Campo con etiqueta, ayuda y lugar para el error. */
export function campo(etiqueta, control, { ayuda = "", contador = 0 } = {}) {
  const id = control.id || `c${++idCampo}`;
  control.id = id;
  const err = el("p", { class: "campo__error", id: `${id}-err`, role: "alert" });
  const extra = [];
  if (ayuda) extra.push(el("p", { class: "campo__ayuda", id: `${id}-ayuda` }, ayuda));
  control.setAttribute("aria-describedby", [ayuda ? `${id}-ayuda` : "", `${id}-err`].filter(Boolean).join(" "));
  let cont = null;
  if (contador) {
    cont = el("span", { class: "campo__contador", "aria-hidden": "true" });
    const act = () => { cont.textContent = `${control.value.length}/${contador}`; };
    control.addEventListener("input", act);
    act();
    control.setAttribute("maxlength", String(contador));
  }
  const nodo = el("div", { class: "campo" },
    el("div", { class: "campo__cab" }, el("label", { for: id, class: "campo__etiqueta" }, etiqueta), cont),
    control, ...extra, err);
  nodo.error = (msg) => {
    err.textContent = msg || "";
    control.toggleAttribute("aria-invalid", !!msg);
  };
  return nodo;
}

export const entrada = (attrs = {}) => el("input", { class: "entrada", type: "text", ...attrs });
export const area = (attrs = {}) => el("textarea", { class: "entrada entrada--area", rows: 4, ...attrs });

/** Interruptor accesible (checkbox con role=switch). */
export function interruptor(etiqueta, marcado, alCambiar, { ayuda = "" } = {}) {
  const input = el("input", { type: "checkbox", role: "switch", checked: marcado });
  input.addEventListener("change", () => alCambiar?.(input.checked, input));
  const nodo = el("label", { class: "interruptor-mini" },
    el("span", { class: "switch" }, input, el("span", { class: "switch__pista", "aria-hidden": "true" })),
    el("span", {}, etiqueta, ayuda ? el("small", {}, ayuda) : null));
  nodo.input = input;
  return nodo;
}

export function fecha(v) {
  const d = v?.toDate ? v.toDate() : v instanceof Date ? v : null;
  if (!d) return "—";
  return d.toLocaleString("es-DO", { dateStyle: "medium", timeStyle: "short" });
}

/** Encabezado de sección del panel. */
export function cabecera(titulo, sub, ...acciones) {
  acciones = acciones.filter(Boolean);
  return el("header", { class: "p-cab" },
    el("div", {}, el("h1", { class: titulo?.marca ? "p-cab__titulo p-cab__titulo--marca" : "p-cab__titulo" }, titulo?.marca ? titulo.contenido : titulo), sub ? el("p", { class: "p-cab__sub" }, sub) : null),
    acciones.length ? el("div", { class: "p-cab__acciones" }, ...acciones) : null);
}
