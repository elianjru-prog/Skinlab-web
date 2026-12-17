// ===========================
// SKINLAB - TARJETA.JS
// Tarjeta de producto (catálogo, inicio y relacionados).
// ===========================

import { el, precioTexto, resaltar } from "./util.js";
import { foto } from "./ui.js";

/**
 * @param p producto limpio de la vitrina
 * @param op.consulta texto buscado (se resalta en nombre y marca)
 * @param op.nivel etiqueta del título ("h2" en el catálogo, "h3" en secciones)
 */
export function tarjeta(p, { consulta = "", nivel = "h3", prioridad = false, sizes } = {}) {
  const nombre = el("span");
  resaltar(nombre, p.nombre, consulta);
  const enlace = el("a", { class: "tarjeta__enlace", href: `/producto?p=${p.id}` }, nombre);
  const marca = el("p", { class: "tarjeta__marca" });
  resaltar(marca, p.marca || "Skinlab", consulta);
  const caja = foto({
    imagen: p.imagenes[0],
    segunda: p.imagenes[1] || null,
    alt: `${p.marca} ${p.nombre}`.trim(),
    prioridad,
    sizes
  });
  // La foto "viaja" al detalle (View Transitions entre páginas)
  enlace.addEventListener("click", () => { caja.style.viewTransitionName = "foto-producto"; });
  addEventListener("pageshow", () => { caja.style.viewTransitionName = ""; });
  return el("article", { class: "tarjeta", dataset: { id: p.id } },
    caja,
    el("div", { class: "tarjeta__info" },
      marca,
      el(nivel, { class: "tarjeta__nombre" }, enlace),
      el("p", { class: "tarjeta__precio precio" }, precioTexto(p.precio))));
}

/** Tarjetas "fantasma" mientras carga. */
export function esqueletos(n) {
  return Array.from({ length: n }, () => el("div", { class: "tarjeta", "aria-hidden": "true" },
    el("div", { class: "esq esq--foto" }),
    el("div", { class: "esq esq--linea esq--corta" }),
    el("div", { class: "esq esq--linea esq--media" })));
}
