// ===========================
// SKINLAB - PRODUCTO.JS
// Ficha del producto: /producto?p=<id>
// ===========================

import { $, $$, el, ico, precioTexto, idValido, copiarTexto, atraparFoco } from "./util.js";
import { iniciarUI, aplicarAjustes, foto, whatsapp, pildoraWhatsApp, plantilla, aviso, estadoError, revelar } from "./ui.js";
import { cargarVitrina } from "./vitrina.js";
import { tarjeta } from "./tarjeta.js";
import { registrarEvento } from "./analitica.js";

iniciarUI();

const id = new URLSearchParams(location.search).get("p") || "";
const det = $("#det");
cargar();

async function cargar() {
  let v;
  try {
    v = await cargarVitrina();
  } catch {
    estadoError(det, () => location.reload());
    return;
  }
  aplicarAjustes(v.ajustes);
  const p = idValido(id) ? v.productos.find((x) => x.id === id) : null;
  if (!p) return noEncontrado();

  const filtrosDe = p.filtros.map((f) => v.ajustes.filtros.find((x) => x.id === f)).filter(Boolean);
  const nombreCompleto = `${p.marca} ${p.nombre}`.trim();
  document.title = `${nombreCompleto} · Skinlab by KB`;
  $('meta[name="description"]')?.setAttribute("content", `${nombreCompleto}: ${precioTexto(p.precio)}. ${p.vinetas.join(". ")}`.slice(0, 160));
  pintarMigas(p, filtrosDe[0]);
  det.removeAttribute("aria-busy");
  det.replaceChildren(galeria(p, nombreCompleto), info(p, filtrosDe));
  relacionados(v, p);

  // WhatsApp sabe qué producto estás viendo
  const enlace = `${location.origin}/producto?p=${p.id}`;
  whatsapp(plantilla(v.ajustes.mensajes.producto || "Hola Kay 👋 Me interesa {producto} ({precio}). {enlace}",
    { producto: nombreCompleto, precio: precioTexto(p.precio), enlace }), { tipo: "producto", producto: p.id });
  try {
    if (!sessionStorage.getItem("skinlab-pildora")) {
      setTimeout(() => { pildoraWhatsApp("¿Te interesa? Escríbenos"); sessionStorage.setItem("skinlab-pildora", "1"); }, 4000);
    }
  } catch { /* modo privado */ }

  registrarEvento("ver_producto", { item_id: p.id, item_name: nombreCompleto, item_brand: p.marca, price: p.precio, currency: "DOP" });
}

function pintarMigas(p, filtro) {
  const migas = $("#migas");
  const sep = () => ico("der", "ico");
  const partes = [el("a", { href: "/productos" }, "Productos")];
  if (filtro) partes.push(sep(), el("a", { href: `/productos?filtro=${filtro.id}` }, filtro.nombre));
  partes.push(sep(), el("span", { "aria-current": "page" }, p.nombre));
  migas.replaceChildren(...partes);
}

/* ---------- Galería: deslizar, puntos, miniaturas y zoom ---------- */
function galeria(p, alt) {
  const imgs = p.imagenes.length ? p.imagenes : [null];
  const pista = el("div", { class: "galeria__pista", tabindex: "0", "aria-label": "Fotos del producto" });
  const items = imgs.map((img, i) => {
    const f = foto({ imagen: img, alt: imgs.length > 1 ? `${alt}, foto ${i + 1} de ${imgs.length}` : alt, tam: "grande", prioridad: i === 0, sizes: "(min-width: 900px) 50vw, 100vw" });
    if (i === 0) f.style.viewTransitionName = "foto-producto";
    if (img) {
      f.setAttribute("role", "button");
      f.setAttribute("tabindex", "0");
      f.setAttribute("aria-label", "Ampliar foto");
      const abrir = () => ampliar(img, alt);
      f.addEventListener("click", abrir);
      f.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(); } });
    }
    return el("div", { class: "galeria__item" }, f);
  });
  pista.append(...items);
  const caja = el("div", { class: "galeria" }, pista);
  if (imgs.length > 1) {
    const puntos = el("div", { class: "puntos", "aria-hidden": "true" }, imgs.map((_, i) => el("span", { dataset: { activo: String(i === 0) } })));
    const minis = el("div", { class: "galeria__miniaturas" }, imgs.map((img, i) => {
      const b = el("button", { type: "button", "aria-label": `Ver foto ${i + 1}`, "aria-current": String(i === 0) }, foto({ imagen: img, alt: "" }));
      b.addEventListener("click", () => pista.scrollTo({ left: i * pista.clientWidth, behavior: "smooth" }));
      return b;
    }));
    pista.addEventListener("scroll", () => {
      const idx = Math.round(pista.scrollLeft / pista.clientWidth);
      [...puntos.children].forEach((s, i) => (s.dataset.activo = String(i === idx)));
      [...minis.children].forEach((b, i) => b.setAttribute("aria-current", String(i === idx)));
    }, { passive: true });
    caja.append(puntos);
    return el("div", {}, caja, minis);
  }
  return caja;
}

function ampliar(img, alt) {
  const dialogo = $("#zoom");
  const imagen = $("#zoom-img");
  imagen.src = img.url;
  imagen.alt = alt;
  const origen = document.activeElement;
  const soltar = atraparFoco(dialogo);
  const cerrar = () => { soltar(); dialogo.close(); origen?.focus?.(); };
  $("[data-cerrar-zoom]", dialogo).onclick = cerrar;
  dialogo.onclick = (e) => { if (e.target === dialogo || e.target.classList.contains("zoom")) cerrar(); };
  dialogo.oncancel = (e) => { e.preventDefault(); cerrar(); };
  dialogo.showModal();
}

/* ---------- Información ---------- */
function info(p, filtrosDe) {
  const caja = el("div", { class: "det__info" },
    el("p", { class: "det__marca" }, p.marca || "Skinlab"),
    el("h1", { class: "det__nombre" }, p.nombre),
    el("p", { class: "det__precio precio" }, precioTexto(p.precio)));

  if (p.vinetas.length) {
    caja.append(el("div", { class: "det__bloque" },
      el("h2", { class: "det__etiqueta" }, "Beneficios"),
      el("ul", { class: "vinetas" }, p.vinetas.map((t) => el("li", {}, t)))));
  }
  if (p.descripcion) {
    caja.append(el("div", { class: "det__bloque" },
      el("h2", { class: "det__etiqueta" }, "Descripción"),
      el("p", { class: "det__descripcion" }, p.descripcion)));
  }
  if (p.variantes.length) {
    caja.append(el("div", { class: "det__bloque" },
      el("h2", { class: "det__etiqueta" }, p.variantesTitulo || "Variantes"),
      el("div", { class: "chips" }, p.variantes.map((t) => el("span", { class: "chip chip--borde" }, t)))));
  }
  if (p.contenido) {
    caja.append(el("div", { class: "det__bloque" },
      el("h2", { class: "det__etiqueta" }, "Contenido"),
      el("p", {}, p.contenido)));
  }
  if (filtrosDe.length) {
    caja.append(el("div", { class: "det__bloque" },
      el("h2", { class: "det__etiqueta" }, "Ideal para"),
      el("div", { class: "chips" }, filtrosDe.map((f) => el("a", { class: `chip c-${f.color}`, href: `/productos?filtro=${f.id}` }, f.nombre)))));
  }

  const compartir = el("button", { class: "btn btn--secundario", type: "button" }, ico("compartir", "ico ico--s"), "Compartir");
  compartir.addEventListener("click", async () => {
    const datos = { title: `${p.marca} ${p.nombre}`.trim(), text: `${p.nombre} en Skinlab`, url: location.href };
    if (navigator.share) {
      try { await navigator.share(datos); return; } catch (e) { if (e?.name === "AbortError") return; }
    }
    if (await copiarTexto(location.href)) aviso("Enlace copiado");
  });
  caja.append(
    el("div", { class: "det__bloque" },
      el("div", { class: "det__acciones" }, compartir),
      el("p", { class: "det__nota" }, ico("whatsapp", "ico"), "¿Te interesa? Toca el botón verde de WhatsApp: el mensaje ya lleva este producto.")));
  return caja;
}

/* ---------- Relacionados: los que comparten más filtros ---------- */
function relacionados(v, p) {
  const puntaje = (x) => x.filtros.filter((f) => p.filtros.includes(f)).length + (x.marca && x.marca === p.marca ? 0.5 : 0);
  const lista = v.productos
    .filter((x) => x.id !== p.id)
    .map((x) => ({ x, s: puntaje(x) }))
    .filter((o) => o.s > 0)
    .sort((a, b) => b.s - a.s || a.x.orden - b.x.orden)
    .slice(0, 4)
    .map((o) => o.x);
  if (!lista.length) return;
  const rejilla = $("#relacionados");
  rejilla.replaceChildren(...lista.map((x) => tarjeta(x)));
  $("#relacionados-caja").hidden = false;
  revelar(rejilla.children);
}

function noEncontrado() {
  det.removeAttribute("aria-busy");
  document.title = "Producto no disponible · Skinlab by KB";
  $("#migas").replaceChildren(el("a", { href: "/productos" }, "Productos"));
  det.replaceChildren(el("div", { class: "vacio" },
    ico("lazo", "vacio__dibujo"),
    el("h1", { class: "vacio__titulo" }, "Este producto ya no está en el catálogo"),
    el("p", { class: "vacio__texto" }, "Puede que Kay lo haya retirado. Mira lo que tenemos ahora."),
    el("a", { class: "btn btn--primario", href: "/productos" }, "Ver productos")));
  $$(".det").forEach((n) => n.classList.remove("det"));
}
