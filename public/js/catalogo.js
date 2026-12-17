// ===========================
// SKINLAB - CATALOGO.JS
// Filtros (uno a la vez), buscador sin tildes, orden y estado en la URL
// (/productos?filtro=piel-seca&q=vitamina&orden=precio-asc).
// ===========================

import { $, $$, el, ico, normalizar, idValido, reducirMovimiento } from "./util.js";
import { iniciarUI, aplicarAjustes, revelar, estadoError, cerrarHoja } from "./ui.js";
import { cargarVitrina, filtrosConProductos } from "./vitrina.js";
import { tarjeta } from "./tarjeta.js";
import { registrarEvento } from "./analitica.js";

iniciarUI();

const ORDENES = ["destacados", "precio-asc", "precio-desc", "az"];
const estado = { filtro: "", q: "", orden: "destacados" };
let vitrina = null;
let filtros = [];
let primeraVez = true;

const rejilla = $("#rejilla");
const buscar = $("#buscar");
const limpiar = $("#buscar-limpiar");
const orden = $("#orden");

leerURL();
cargar();

function leerURL() {
  const u = new URLSearchParams(location.search);
  const f = u.get("filtro") || "";
  estado.filtro = idValido(f) ? f : "";
  estado.q = (u.get("q") || "").slice(0, 60);
  estado.orden = ORDENES.includes(u.get("orden")) ? u.get("orden") : "destacados";
  buscar.value = estado.q;
  orden.value = estado.orden;
  limpiar.hidden = !estado.q;
  if (u.get("buscar") === "1") requestAnimationFrame(() => buscar.focus());
}

function escribirURL() {
  const u = new URLSearchParams();
  if (estado.filtro) u.set("filtro", estado.filtro);
  if (estado.q) u.set("q", estado.q);
  if (estado.orden !== "destacados") u.set("orden", estado.orden);
  const s = u.toString();
  history.replaceState(null, "", "/productos" + (s ? "?" + s : ""));
}

async function cargar() {
  try {
    vitrina = await cargarVitrina();
  } catch {
    estadoError(rejilla, () => location.reload());
    return;
  }
  aplicarAjustes(vitrina.ajustes);
  filtros = filtrosConProductos(vitrina);
  if (estado.filtro && !filtros.some((f) => f.id === estado.filtro)) estado.filtro = "";
  pintarFiltros();
  aplicar();
  restaurarScroll();
}

/* ---------- Lista de filtros (lateral en PC, hoja en el celular) ---------- */
function botonFiltro(id, nombre, n, color) {
  const b = el("button", { class: `filtro${color ? " c-" + color : ""}`, type: "button", "aria-pressed": String(estado.filtro === id), dataset: { filtro: id } },
    el("span", { class: "filtro__punto", "aria-hidden": "true" }),
    el("span", { class: "filtro__nombre" }, nombre),
    el("span", { class: "filtro__n" }, String(n)),
    ico("check", "filtro__check"));
  b.setAttribute("aria-label", `${nombre}, ${n} producto${n === 1 ? "" : "s"}`);
  return b;
}

function pintarFiltros() {
  ["#filtros-lateral", "#filtros-hoja"].forEach((sel) => {
    const caja = $(sel);
    caja.replaceChildren(
      botonFiltro("", "Todos", vitrina.productos.length, "salvia"),
      ...filtros.map((f) => botonFiltro(f.id, f.nombre, f.n, f.color)));
    caja.addEventListener("click", (e) => {
      const b = e.target.closest("[data-filtro]");
      if (!b) return;
      elegirFiltro(b.dataset.filtro);
      if (sel === "#filtros-hoja") cerrarHoja("hoja-filtros");
    });
    // Flechas arriba/abajo para moverse entre filtros
    caja.addEventListener("keydown", (e) => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
      const lista = $$("[data-filtro]", caja);
      const i = lista.indexOf(document.activeElement);
      if (i === -1) return;
      e.preventDefault();
      const j = e.key === "Home" ? 0 : e.key === "End" ? lista.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + lista.length) % lista.length;
      lista[j].focus();
    });
  });
}

function elegirFiltro(id) {
  estado.filtro = id;
  $$("[data-filtro]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filtro === id)));
  if (id) registrarEvento("usar_filtro", { filtro: id });
  aplicar();
  if (!primeraVez) {
    const tope = $(".cat").getBoundingClientRect().top + scrollY - 80;
    if (scrollY > tope) scrollTo({ top: tope, behavior: reducirMovimiento() ? "auto" : "smooth" });
  }
}

/* ---------- Buscador y orden ---------- */
let esperaBusqueda = 0, esperaEvento = 0;
buscar.addEventListener("input", () => {
  limpiar.hidden = !buscar.value;
  clearTimeout(esperaBusqueda);
  esperaBusqueda = setTimeout(() => {
    estado.q = buscar.value.trim().slice(0, 60);
    aplicar();
    clearTimeout(esperaEvento);
    if (estado.q.length >= 3) esperaEvento = setTimeout(() => registrarEvento("buscar", { termino: estado.q }), 1200);
  }, 120);
});
buscar.addEventListener("keydown", (e) => { if (e.key === "Escape" && buscar.value) { e.stopPropagation(); vaciarBusqueda(); } });
limpiar.addEventListener("click", () => { vaciarBusqueda(); buscar.focus(); });
function vaciarBusqueda() { buscar.value = ""; limpiar.hidden = true; estado.q = ""; aplicar(); }

orden.addEventListener("change", () => { estado.orden = orden.value; aplicar(); });

// Atajo "/" para buscar (en PC)
addEventListener("keydown", (e) => {
  if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t.closest("input, textarea, select, [contenteditable]")) return;
  e.preventDefault();
  buscar.focus();
});

/* ---------- Aplicar filtro + búsqueda + orden ---------- */
function coincide(p, q) {
  if (!q) return true;
  const texto = normalizar([p.nombre, p.marca, ...p.vinetas, ...p.variantes].join(" "));
  return normalizar(q).split(/\s+/).every((palabra) => texto.includes(palabra));
}

function ordenar(lista) {
  const l = [...lista];
  if (estado.orden === "precio-asc") l.sort((a, b) => a.precio - b.precio || a.orden - b.orden);
  else if (estado.orden === "precio-desc") l.sort((a, b) => b.precio - a.precio || a.orden - b.orden);
  else if (estado.orden === "az") l.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  else l.sort((a, b) => (b.destacado - a.destacado) || a.orden - b.orden);
  return l;
}

function aplicar() {
  const lista = ordenar(vitrina.productos.filter((p) => (!estado.filtro || p.filtros.includes(estado.filtro)) && coincide(p, estado.q)));
  const f = filtros.find((x) => x.id === estado.filtro);
  $("#cat-titulo").textContent = f ? f.nombre : "Productos";
  document.title = `${f ? f.nombre : "Productos"} · Skinlab by KB`;
  const activo = $("#filtro-activo");
  activo.hidden = !f;
  if (f) {
    activo.className = `pastilla pastilla--activa c-${f.color}`;
    activo.replaceChildren(document.createTextNode(f.nombre), ico("cerrar", "ico"));
    activo.setAttribute("aria-label", `Quitar filtro ${f.nombre}`);
    activo.onclick = () => elegirFiltro("");
  }
  const texto = `${lista.length} producto${lista.length === 1 ? "" : "s"}`;
  ["#contador", "#contador-movil"].forEach((s) => {
    const n = $(s);
    n.textContent = texto;
    if (!primeraVez && !reducirMovimiento()) { n.classList.remove("contador-tic"); void n.offsetWidth; n.classList.add("contador-tic"); }
  });
  $("#cat-anuncio").textContent = primeraVez ? "" : texto;
  pintar(lista);
  escribirURL();
  primeraVez = false;
}

/* ---------- Cuadrícula con animación FLIP ---------- */
function pintar(lista) {
  const antes = new Map();
  const animar = !primeraVez && !reducirMovimiento();
  if (animar) $$(".tarjeta[data-id]", rejilla).forEach((n) => antes.set(n.dataset.id, n.getBoundingClientRect()));

  if (!lista.length) {
    rejilla.replaceChildren(vacio());
    return;
  }
  const nodos = lista.map((p, i) => tarjeta(p, { consulta: estado.q, nivel: "h2", prioridad: primeraVez && i < 4 }));
  rejilla.replaceChildren(...nodos);

  if (primeraVez) { revelar(nodos); return; }
  if (!animar) return;
  nodos.forEach((n, i) => {
    const r0 = antes.get(n.dataset.id);
    if (r0) {
      const r1 = n.getBoundingClientRect();
      const dx = r0.left - r1.left, dy = r0.top - r1.top;
      if (dx || dy) n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.22,1,.36,1)" });
    } else {
      n.animate([{ opacity: 0, transform: "scale(.96)" }, { opacity: 1, transform: "none" }], { duration: 300, delay: Math.min(i, 8) * 25, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" });
    }
  });
}

function vacio() {
  const todos = el("button", { class: "enlace", type: "button" }, "todos los productos");
  todos.addEventListener("click", () => { vaciarBusqueda(); elegirFiltro(""); });
  const texto = estado.q
    ? el("p", { class: "vacio__texto" }, "No encontramos “", el("em", {}, estado.q), "”. Prueba con otra palabra o mira ", todos, ".")
    : el("p", { class: "vacio__texto" }, "Todavía no hay productos aquí. Mira ", todos, ".");
  return el("div", { class: "vacio" }, ico("lazo", "vacio__dibujo"), el("p", { class: "vacio__titulo" }, "Sin resultados"), texto);
}

/* ---------- Recordar la posición al volver del detalle ---------- */
const CLAVE_SCROLL = "skinlab-cat-scroll";
addEventListener("pagehide", () => {
  try { sessionStorage.setItem(CLAVE_SCROLL, JSON.stringify({ url: location.search, y: scrollY })); } catch { /* nada */ }
});
function restaurarScroll() {
  try {
    const s = JSON.parse(sessionStorage.getItem(CLAVE_SCROLL));
    if (s && s.url === location.search && s.y > 0 && performance.getEntriesByType("navigation")[0]?.type === "back_forward") {
      requestAnimationFrame(() => scrollTo(0, s.y));
    }
  } catch { /* nada */ }
}
