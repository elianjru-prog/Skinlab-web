// ===========================
// SKINLAB - INICIO.JS
// Hero, destacados (carrusel) y servicios destacados.
// ===========================

import { $, $$, el, ico, reducirMovimiento } from "./util.js";
import { iniciarUI, aplicarAjustes, revelar, estadoError } from "./ui.js";
import { cargarVitrina } from "./vitrina.js";
import { tarjeta } from "./tarjeta.js";

iniciarUI();
animarEslogan();
cargar();

/* El eslogan entra palabra por palabra (una sola vez) */
function animarEslogan(texto) {
  const p = $("#hero-eslogan");
  if (!p || reducirMovimiento()) { if (p && texto) p.textContent = texto; return; }
  const palabras = (texto || p.textContent).trim().split(/\s+/);
  p.replaceChildren(...palabras.flatMap((w, i) => {
    const s = el("span", { class: "palabra" }, w);
    s.style.setProperty("--i", String(i));
    return [s, " "];
  }));
}

async function cargar() {
  let v;
  try {
    v = await cargarVitrina();
  } catch {
    estadoError($("#destacados"), () => location.reload());
    $("#svc-destacados").replaceChildren();
    return;
  }
  aplicarAjustes(v.ajustes);
  pintarDestacados(v);
  pintarServicios(v);
}

function pintarDestacados(v) {
  const pista = $("#destacados");
  let lista = v.productos.filter((p) => p.destacado);
  if (lista.length < 4) lista = [...lista, ...v.productos.filter((p) => !p.destacado)].slice(0, 8);
  pista.replaceChildren(...lista.map((p, i) => tarjeta(p, { prioridad: i < 2, sizes: "(min-width: 768px) 25vw, 68vw" })));
  revelar(pista.children);
  iniciarCarrusel(pista, $("#destacados-puntos"));
}

function iniciarCarrusel(pista, puntos) {
  const items = [...pista.children];
  puntos.replaceChildren(...items.map(() => el("span")));
  const marcar = () => {
    const ancho = items[0]?.getBoundingClientRect().width || 1;
    const idx = Math.round(pista.scrollLeft / (ancho + 16));
    [...puntos.children].forEach((s, i) => (s.dataset.activo = String(i === idx)));
    const fin = pista.scrollLeft + pista.clientWidth >= pista.scrollWidth - 4;
    const [atras, adelante] = $$("[data-carrusel]");
    if (atras) atras.disabled = pista.scrollLeft <= 4;
    if (adelante) adelante.disabled = fin;
  };
  let raf = 0;
  pista.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(marcar); }, { passive: true });
  $$("[data-carrusel]").forEach((b) => b.addEventListener("click", () => {
    pista.scrollBy({ left: Number(b.dataset.carrusel) * pista.clientWidth * 0.9, behavior: reducirMovimiento() ? "auto" : "smooth" });
  }));
  marcar();
}

function pintarServicios(v) {
  const ul = $("#svc-destacados");
  let lista = v.servicios.filter((s) => s.destacado);
  if (!lista.length) lista = v.servicios.slice(0, 4);
  ul.replaceChildren(...lista.slice(0, 5).map((s) => el("li", {},
    el("a", { class: "precio-fila", href: `/servicios#svc-${s.id}` },
      el("span", { class: "precio-fila__nombre" }, s.nombre),
      el("span", { class: "precio-fila__puntos", "aria-hidden": "true" }),
      el("span", { class: "precio-fila__precio precio" }, s.precioTexto)))));
  revelar(ul.children);
}
