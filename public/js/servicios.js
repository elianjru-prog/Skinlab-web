// ===========================
// SKINLAB - SERVICIOS.JS
// Pestañas fijas por categoría + acordeón (uno abierto a la vez).
// El WhatsApp pregunta por el servicio abierto.
// ===========================

import { $, $$, el, ico, reducirMovimiento } from "./util.js";
import { iniciarUI, aplicarAjustes, whatsapp, pildoraWhatsApp, plantilla, estadoError, revelar } from "./ui.js";
import { cargarVitrina } from "./vitrina.js";

iniciarUI();

const COLORES = ["rosa", "verde", "lavanda", "azul", "amarillo", "melocoton"];
const caja = $("#servicios");
let mensajes = {};
cargar();

async function cargar() {
  let v;
  try {
    v = await cargarVitrina();
  } catch {
    estadoError(caja, () => location.reload());
    return;
  }
  aplicarAjustes(v.ajustes);
  mensajes = v.ajustes.mensajes;
  whatsapp(mensajes.servicios, { tipo: "servicios" });

  const grupos = v.ajustes.categorias
    .map((c, i) => ({ ...c, color: COLORES[i % COLORES.length], lista: v.servicios.filter((s) => s.categoria === c.id) }))
    .filter((g) => g.lista.length);
  const sinCategoria = v.servicios.filter((s) => !v.ajustes.categorias.some((c) => c.id === s.categoria));
  if (sinCategoria.length) grupos.push({ id: "otros", nombre: "Otros", color: "salvia", lista: sinCategoria });

  caja.removeAttribute("aria-busy");
  caja.replaceChildren(...grupos.map(grupo));
  pintarPestanas(grupos);
  revelar($$(".acordeon > li", caja));

  // /servicios#svc-dermapen abre ese servicio
  const objetivo = location.hash.match(/^#svc-([a-z0-9-]{1,40})$/);
  if (objetivo) {
    const b = $(`#svc-${objetivo[1]} .svc__boton`);
    if (b) { alternar(b, true); requestAnimationFrame(() => $(`#svc-${objetivo[1]}`).scrollIntoView({ block: "center" })); }
  }
}

function grupo(g) {
  return el("section", { class: `svc-grupo c-${g.color}`, id: `cat-${g.id}`, "aria-labelledby": `t-${g.id}` },
    el("h2", { class: "svc-grupo__titulo", id: `t-${g.id}` }, g.nombre),
    el("ul", { class: "acordeon", role: "list" }, g.lista.map(fila)));
}

function fila(s) {
  const panelId = `p-${s.id}`;
  const boton = el("button", { class: "svc__boton", type: "button", "aria-expanded": "false", "aria-controls": panelId, dataset: { id: s.id, nombre: s.nombre } },
    el("span", { class: "precio-fila__nombre" }, s.nombre),
    el("span", { class: "precio-fila__puntos", "aria-hidden": "true" }),
    el("span", { class: "precio-fila__precio precio" }, s.precioTexto),
    ico("abajo", "svc__flecha"));
  const texto = el("p", { class: "svc__texto" }, s.descripcion || "Escríbenos por WhatsApp y te contamos todos los detalles.");
  if (s.nota) texto.append(el("span", { class: "svc__nota" }, s.nota));
  const panel = el("div", { class: "svc__panel", id: panelId, role: "region", "aria-labelledby": `b-${s.id}`, dataset: { abierto: "false" } }, el("div", {}, texto));
  boton.id = `b-${s.id}`;
  boton.addEventListener("click", () => alternar(boton));
  return el("li", { id: `svc-${s.id}` }, boton, panel);
}

function alternar(boton, forzarAbrir = false) {
  const abrir = forzarAbrir || boton.getAttribute("aria-expanded") !== "true";
  // Uno abierto a la vez: así el WhatsApp sabe de qué servicio preguntar
  $$(".svc__boton[aria-expanded='true']", caja).forEach((b) => {
    if (b !== boton) { b.setAttribute("aria-expanded", "false"); $("#" + b.getAttribute("aria-controls")).dataset.abierto = "false"; }
  });
  boton.setAttribute("aria-expanded", String(abrir));
  $("#" + boton.getAttribute("aria-controls")).dataset.abierto = String(abrir);
  if (abrir) {
    const nombre = boton.dataset.nombre;
    whatsapp(plantilla(mensajes.servicio || "Hola Kay 👋 Quisiera información sobre {servicio}.", { servicio: nombre }), { tipo: "servicio", servicio: boton.dataset.id });
    pildoraWhatsApp(`Preguntar por ${nombre}`, 3500);
  } else {
    whatsapp(mensajes.servicios, { tipo: "servicios" });
  }
}

/* ---------- Pestañas: llevan a cada categoría y marcan la visible ---------- */
function pintarPestanas(grupos) {
  const nav = $("#pestanas");
  nav.replaceChildren(...grupos.map((g) => {
    const a = el("a", { class: `pestana c-${g.color}`, href: `#cat-${g.id}` }, g.nombre);
    a.addEventListener("click", (e) => {
      e.preventDefault();
      $(`#cat-${g.id}`).scrollIntoView({ behavior: reducirMovimiento() ? "auto" : "smooth", block: "start" });
      history.replaceState(null, "", `#cat-${g.id}`);
    });
    return a;
  }));
  const marcar = (id) => {
    $$(".pestana", nav).forEach((a) => {
      const activa = a.getAttribute("href") === `#${id}`;
      a.setAttribute("aria-current", String(activa));
      if (activa) nav.scrollTo({ left: a.offsetLeft - 20, behavior: reducirMovimiento() ? "auto" : "smooth" });
    });
  };
  marcar(`cat-${grupos[0]?.id}`);
  const io = new IntersectionObserver((entradas) => {
    const visibles = entradas.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
    if (visibles[0]) marcar(visibles[0].target.id);
  }, { rootMargin: "-140px 0px -55% 0px" });
  $$(".svc-grupo", caja).forEach((s) => io.observe(s));
}
