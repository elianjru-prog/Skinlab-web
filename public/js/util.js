// ===========================
// SKINLAB - UTIL.JS
// Ayudantes compartidos. Regla de oro (XSS): los datos NUNCA se pintan
// como HTML. Todo se crea con createElement + textContent.
// ===========================

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

/**
 * Crea un elemento de forma segura.
 * el("a", { class: "x", href: "/p" }, "texto", otroNodo)
 * - Los hijos de texto se agregan como nodos de texto (no se interpretan).
 * - No se aceptan atributos on* ni style (la CSP los bloquearía igual).
 */
export function el(tag, attrs = {}, ...hijos) {
  const nodo = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v === null || v === undefined) continue;
    if (/^on/i.test(k) || k === "style") throw new Error("Atributo no permitido: " + k);
    if (k === "class") nodo.className = v;
    else if (k === "dataset") Object.assign(nodo.dataset, v);
    else if (k === "text") nodo.textContent = v;
    else nodo.setAttribute(k, v === true ? "" : String(v));
  }
  for (const h of hijos.flat()) {
    if (h === null || h === undefined || h === false) continue;
    nodo.append(h instanceof Node ? h : document.createTextNode(String(h)));
  }
  return nodo;
}

const SVG = "http://www.w3.org/2000/svg";
/** Ícono del sprite: ico("whatsapp", "ico ico--s") */
export function ico(nombre, clase = "ico") {
  const s = document.createElementNS(SVG, "svg");
  s.setAttribute("class", clase);
  s.setAttribute("aria-hidden", "true");
  s.setAttribute("focusable", "false");
  const u = document.createElementNS(SVG, "use");
  u.setAttribute("href", "/img/iconos.svg#" + nombre);
  s.append(u);
  return s;
}

/** 1600 → "RD$1,600" */
export function precioTexto(n) {
  const num = Number(n);
  if (!Number.isFinite(num)) return "";
  return "RD$" + Math.round(num).toLocaleString("en-US");
}

/** Quita tildes y pasa a minúsculas: "Ácido" → "acido" */
export function normalizar(texto) {
  return String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

/** IDs de productos/servicios/filtros: letras minúsculas, números y guiones, máx. 40. */
export const ID_VALIDO = /^[a-z0-9-]{1,40}$/;
export const idValido = (s) => typeof s === "string" && ID_VALIDO.test(s);

export const reducirMovimiento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Pinta `texto` dentro de `nodo` resaltando `consulta` con <mark>,
 * ignorando tildes y mayúsculas. Seguro: solo nodos de texto y <mark>.
 */
export function resaltar(nodo, texto, consulta) {
  nodo.textContent = "";
  const q = normalizar(consulta);
  if (!q) { nodo.textContent = texto; return; }
  // Mapa de posiciones: carácter normalizado → índice en el texto original
  let plano = "";
  const mapa = [];
  [...texto].forEach((c, i) => {
    const n = c.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    for (const _ of n) { plano += _; mapa.push(i); }
  });
  const chars = [...texto];
  let desde = 0, pos = plano.indexOf(q);
  if (pos === -1) { nodo.textContent = texto; return; }
  while (pos !== -1) {
    const ini = mapa[pos], fin = mapa[pos + q.length - 1] + 1;
    if (ini > desde) nodo.append(chars.slice(desde, ini).join(""));
    nodo.append(el("mark", {}, chars.slice(ini, fin).join("")));
    desde = fin;
    pos = plano.indexOf(q, pos + q.length);
  }
  if (desde < chars.length) nodo.append(chars.slice(desde).join(""));
}

/** Copia texto al portapapeles (con plan B para navegadores viejos). */
export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const t = el("textarea", { readonly: true, "aria-hidden": "true", class: "solo-lector" });
    t.value = texto;
    document.body.append(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch { ok = false; }
    t.remove();
    return ok;
  }
}

/** Atrapa el foco dentro de `contenedor` mientras esté abierto. Devuelve la función para soltarlo. */
export function atraparFoco(contenedor) {
  const enfocables = () => $$(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    contenedor
  ).filter((n) => n.offsetParent !== null || n === document.activeElement);
  const alTab = (e) => {
    if (e.key !== "Tab") return;
    const lista = enfocables();
    if (!lista.length) return;
    const primero = lista[0], ultimo = lista[lista.length - 1];
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
  };
  contenedor.addEventListener("keydown", alTab);
  return () => contenedor.removeEventListener("keydown", alTab);
}

/** Espera `ms` milisegundos. */
export const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
