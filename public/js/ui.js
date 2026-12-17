// ===========================
// SKINLAB - UI.JS
// Lo común a todas las páginas públicas: encabezado, menú (hoja), avisos,
// aparición al hacer scroll, fotos con color de carga, WhatsApp contextual,
// pie de página y banner de cookies.
// ===========================

import { $, $$, el, ico, atraparFoco, reducirMovimiento } from "./util.js";
import { cargarVitrina, filtrosConProductos } from "./vitrina.js";
import { iniciarConsentimiento } from "./consentimiento.js";
import { registrarEvento } from "./analitica.js";

document.documentElement.classList.remove("sin-js");

/* ---------- Encabezado: transparente en el hero, se esconde al bajar ---------- */
function iniciarCabecera() {
  const cab = $("#cab");
  if (!cab) return;
  const conHero = cab.classList.contains("cab--hero");
  let ultimoY = scrollY;
  let pendiente = false;
  const actualizar = () => {
    pendiente = false;
    const y = scrollY;
    cab.classList.toggle("cab--scroll", y > 12);
    if (conHero) cab.classList.toggle("cab--hero", y <= 12);
    const bajando = y > ultimoY;
    const abierto = document.body.dataset.hojaAbierta === "true";
    if (!abierto) cab.classList.toggle("cab--oculta", bajando && y > 320 && y - ultimoY > 4);
    if (!bajando && ultimoY - y > 2) cab.classList.remove("cab--oculta");
    ultimoY = y;
  };
  addEventListener("scroll", () => {
    if (!pendiente) { pendiente = true; requestAnimationFrame(actualizar); }
  }, { passive: true });
  actualizar();
}

/* ---------- Hojas laterales (menú y filtros) ---------- */
const hojas = new Map();

export function abrirHoja(id) {
  const hoja = document.getElementById(id);
  if (!hoja || hoja.dataset.abierta === "true") return;
  const origen = document.activeElement;
  hoja.inert = false;
  hoja.dataset.abierta = "true";
  document.body.dataset.hojaAbierta = "true";
  document.documentElement.style.overflow = "hidden";
  $$(`[aria-controls="${id}"]`).forEach((b) => b.setAttribute("aria-expanded", "true"));
  ocultarWhatsApp(true);
  const soltar = atraparFoco(hoja);
  const alTeclado = (e) => { if (e.key === "Escape") cerrarHoja(id); };
  hoja.addEventListener("keydown", alTeclado);
  hojas.set(id, { origen, soltar, alTeclado });
  requestAnimationFrame(() => ($(".hoja__panel [autofocus]", hoja) || $(".hoja__cab .btn-ico", hoja))?.focus());
}

export function cerrarHoja(id) {
  const hoja = document.getElementById(id);
  const estado = hojas.get(id);
  if (!hoja || !estado) return;
  hoja.dataset.abierta = "false";
  document.body.dataset.hojaAbierta = "false";
  document.documentElement.style.overflow = "";
  $$(`[aria-controls="${id}"]`).forEach((b) => b.setAttribute("aria-expanded", "false"));
  estado.soltar();
  hoja.removeEventListener("keydown", estado.alTeclado);
  hojas.delete(id);
  ocultarWhatsApp(false);
  setTimeout(() => { if (hoja.dataset.abierta !== "true") hoja.inert = true; }, 260);
  estado.origen?.focus?.({ preventScroll: true });
}

function iniciarHojas() {
  document.addEventListener("click", (e) => {
    const abrir = e.target.closest("[data-abrir-hoja]");
    if (abrir) { abrirHoja(abrir.dataset.abrirHoja); return; }
    const cerrar = e.target.closest("[data-cerrar-hoja]");
    if (cerrar) cerrarHoja(cerrar.closest(".hoja").id);
  });
  // Deslizar hacia la derecha para cerrar (celular)
  $$(".hoja").forEach((hoja) => {
    const panel = $(".hoja__panel", hoja);
    let x0 = null, y0 = null;
    panel.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    panel.addEventListener("touchend", (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      const haciaAfuera = hoja.classList.contains("hoja--izq") ? dx < -70 : hoja.classList.contains("hoja--abajo") ? dy > 90 : dx > 70;
      if (haciaAfuera && (hoja.classList.contains("hoja--abajo") || Math.abs(dx) > Math.abs(dy))) cerrarHoja(hoja.id);
      x0 = y0 = null;
    }, { passive: true });
  });
}

/* Menú: "PRODUCTOS ›" abre la lista de filtros (estilo "‹ SKINCARE") */
function iniciarMenu() {
  const vistas = $("#menu .menu-vistas");
  if (!vistas) return;
  const sub = $('[data-vista="sub"]', vistas), raiz = $('[data-vista="raiz"]', vistas);
  sub.inert = true;
  let poblado = false;
  $("[data-menu-sub]", vistas)?.addEventListener("click", async () => {
    vistas.dataset.en = "sub";
    sub.inert = false; raiz.inert = true;
    $("[data-menu-volver]", sub)?.focus();
    if (poblado) return;
    poblado = true;
    try {
      const v = await cargarVitrina();
      const ul = $("#menu-filtros");
      const total = el("span", { class: "filtro__n" }, String(v.productos.length));
      ul.replaceChildren(el("li", {}, el("a", { class: "menu-item", href: "/productos" }, el("span", {}, "Todos"), total)));
      filtrosConProductos(v).forEach((f) => ul.append(el("li", {},
        el("a", { class: "menu-item", href: `/productos?filtro=${f.id}` },
          el("span", {}, f.nombre), el("span", { class: "filtro__n" }, String(f.n))))));
    } catch { poblado = false; }
  });
  $("[data-menu-volver]", vistas)?.addEventListener("click", () => {
    vistas.dataset.en = "raiz";
    sub.inert = true; raiz.inert = false;
    $("[data-menu-sub]", vistas)?.focus();
  });
}

/* ---------- Avisos (toasts) ---------- */
export function aviso(texto, { icono = "check", accion = null, duracion = 3000 } = {}) {
  let caja = $("#avisos");
  if (!caja) { caja = el("div", { class: "avisos", id: "avisos", role: "status", "aria-live": "polite" }); document.body.append(caja); }
  const nodo = el("div", { class: "aviso" }, ico(icono, "ico ico--s"), el("span", {}, texto));
  if (accion) {
    const b = el("button", { type: "button" }, accion.texto);
    b.addEventListener("click", () => { accion.alHacer(); quitar(); });
    nodo.append(b);
  }
  caja.append(nodo);
  const quitar = () => {
    nodo.classList.add("aviso--sale");
    setTimeout(() => nodo.remove(), 200);
  };
  setTimeout(quitar, duracion);
}

/* ---------- Aparecer al hacer scroll ---------- */
let observador = null;
export function revelar(nodos) {
  const lista = nodos instanceof Element ? [nodos] : [...nodos];
  if (reducirMovimiento() || !("IntersectionObserver" in window)) {
    lista.forEach((n) => (n.dataset.visible = "true"));
    return;
  }
  if (!observador) {
    observador = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => {
        if (e.isIntersecting) { e.target.dataset.visible = "true"; observador.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0.08 });
  }
  lista.forEach((n, i) => {
    n.classList.add("revelar");
    if (!n.style.getPropertyValue("--i")) n.style.setProperty("--i", String(i % 8));
    observador.observe(n);
  });
}

/* ---------- Fotos: color dominante de fondo y fundido al cargar ---------- */
export function foto({ imagen, alt = "", tam = "mini", clase = "foto", prioridad = false, segunda = null, sizes = "(min-width: 1024px) 25vw, 50vw" }) {
  const caja = el("div", { class: clase + (segunda ? " foto--doble" : "") });
  if (!imagen) {
    caja.append(el("div", { class: "vacio" }, ico("lazo", "vacio__dibujo")));
    return caja;
  }
  caja.style.backgroundColor = imagen.color;
  const crear = (img, esAlt) => {
    const src = tam === "mini" ? img.mini : img.url;
    const nodo = el("img", {
      src, alt: esAlt ? "" : alt, width: img.ancho, height: img.alto, decoding: "async",
      loading: prioridad && !esAlt ? "eager" : "lazy",
      class: esAlt ? "foto__alt" : null,
      srcset: img.mini !== img.url ? `${img.mini} 400w, ${img.url} 800w` : null,
      sizes: img.mini !== img.url ? sizes : null
    });
    if (prioridad && !esAlt) nodo.setAttribute("fetchpriority", "high");
    const listo = () => { nodo.dataset.cargada = "true"; caja.style.backgroundColor = ""; };
    if (nodo.complete && nodo.naturalWidth) listo();
    else nodo.addEventListener("load", listo, { once: true });
    nodo.addEventListener("error", () => { nodo.remove(); }, { once: true });
    return nodo;
  };
  caja.append(crear(imagen, false));
  if (segunda) caja.append(crear(segunda, true));
  return caja;
}

/* ---------- WhatsApp flotante contextual ---------- */
let numeroWa = "18097376762";
let mensajeWa = "Hola Kay 👋 Vi tu catálogo en la web y tengo una pregunta.";
let contextoWa = { tipo: "general" };

function enlaceWa() {
  return `https://wa.me/${numeroWa}?text=${encodeURIComponent(mensajeWa)}`;
}

/** Cambia el mensaje del botón (y opcionalmente muestra la píldora). */
export function whatsapp(mensaje, contexto = { tipo: "general" }) {
  if (mensaje) mensajeWa = mensaje;
  contextoWa = contexto;
  const wa = $("#wa");
  if (wa) wa.href = enlaceWa();
}

let temporizadorPildora = null;
export function pildoraWhatsApp(texto, ms = 4500) {
  const wa = $("#wa");
  if (!wa || reducirMovimiento()) return;
  $(".wa__texto", wa).textContent = texto;
  wa.dataset.pildora = "true";
  clearTimeout(temporizadorPildora);
  temporizadorPildora = setTimeout(() => (wa.dataset.pildora = "false"), ms);
}

export function ocultarWhatsApp(ocultar) {
  $("#wa")?.classList.toggle("wa--oculto", ocultar);
}

/** Rellena una plantilla de mensaje: "Me interesa {producto}" */
export function plantilla(texto, datos) {
  return String(texto || "").replace(/\{(\w+)\}/g, (_, k) => (k in datos ? datos[k] : ""));
}

function iniciarWhatsApp() {
  const wa = $("#wa");
  if (!wa) return;
  wa.href = enlaceWa();
  wa.addEventListener("click", () => {
    registrarEvento("contacto_whatsapp", { pagina: location.pathname, ...contextoWa });
  });
}

/* ---------- Datos de contacto en el pie (vienen de la vitrina) ---------- */
export function aplicarAjustes(aj) {
  numeroWa = aj.contacto.whatsapp;
  if (aj.mensajes.general && contextoWa.tipo === "general") mensajeWa = aj.mensajes.general;
  const wa = $("#wa");
  if (wa) wa.href = enlaceWa();
  $$('[data-contacto="whatsapp"]').forEach((a) => (a.href = `https://wa.me/${aj.contacto.whatsapp}`));
  if (aj.contacto.instagram) $$('[data-contacto="instagram"]').forEach((a) => (a.href = `https://instagram.com/${aj.contacto.instagram}`));
  if (aj.contacto.email) $$('[data-contacto="email"]').forEach((a) => (a.href = `mailto:${aj.contacto.email}`));
  if (aj.eslogan) $$("[data-eslogan]").forEach((n) => (n.textContent = aj.eslogan));
}

/* ---------- Arranque común ---------- */
export function iniciarUI() {
  iniciarCabecera();
  iniciarHojas();
  iniciarMenu();
  iniciarWhatsApp();
  iniciarConsentimiento();
  $$("[data-anio]").forEach((n) => (n.textContent = String(new Date().getFullYear())));
  // Marca el enlace de la página actual
  const ruta = location.pathname.replace(/\.html$/, "").replace(/\/$/, "") || "/";
  $$(".cab__enlace, .menu-item").forEach((a) => {
    const href = a.getAttribute("href");
    if (href && (href === ruta || (href !== "/" && ruta.startsWith(href) && href !== "/productos")) || (href === "/productos" && (ruta === "/productos" || ruta === "/producto"))) {
      a.setAttribute("aria-current", "page");
    }
  });
}

/** Mensaje de error amable con botón para reintentar. */
export function estadoError(contenedor, alReintentar) {
  const b = el("button", { class: "btn btn--secundario", type: "button" }, "Reintentar");
  b.addEventListener("click", alReintentar);
  contenedor.replaceChildren(el("div", { class: "vacio" },
    ico("lazo", "vacio__dibujo"),
    el("p", { class: "vacio__titulo" }, "No pudimos cargar el catálogo"),
    el("p", { class: "vacio__texto" }, "Revisa tu conexión a internet e inténtalo de nuevo."),
    b));
}
