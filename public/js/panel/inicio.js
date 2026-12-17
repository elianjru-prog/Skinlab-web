// ===========================
// SKINLAB PANEL - INICIO.JS
// Resumen: accesos rápidos, avisos de cosas por arreglar,
// respaldo (descargar / restaurar) y la importación inicial del catálogo.
// ===========================

import { el, ico, idValido, esperar } from "../util.js";
import { DEPURAR, ORIGEN_FOTOS } from "../config.js";
import { estado, armarVitrina, armarRespaldo, reconstruirVitrina, escribirMasivo, registrarFoto } from "./datos.js";
import { aviso, confirmar, cabecera, mensajeError } from "./comun.js";
import { subirFoto } from "./imgbb.js";

const LIMITE_VITRINA = 1024 * 1024; // un documento de Firestore admite 1 MiB

export async function mostrar(main) {
  const productos = [...estado.productos.values()];
  const servicios = [...estado.servicios.values()];
  const activos = productos.filter((p) => !p.enPapelera);
  const svcActivos = servicios.filter((s) => !s.enPapelera);
  const peso = new Blob([JSON.stringify(armarVitrina())]).size;


  /* ---- Cosas por arreglar ---- */
  const alertas = [];
  const sinFoto = activos.filter((p) => !p.imagenes?.length);
  const idsFiltros = (estado.ajustes?.filtros || []).map((f) => f.id);
  const sinFiltro = activos.filter((p) => !p.filtros?.some((f) => idsFiltros.includes(f)));
  const sinCat = svcActivos.filter((s) => !(estado.ajustes?.categorias || []).some((c) => c.id === s.categoria));
  if (!estado.ajustes) alertas.push(["Faltan los ajustes de la web (contacto, filtros, cuentas). Restaura un respaldo para recuperarlos."]);
  if (!estado.privados?.imgbbClave) alertas.push(["Falta la clave de imgbb: sin ella no se pueden subir fotos."]);
  sinFoto.slice(0, 5).forEach((p) => alertas.push([`“${p.nombre}” no tiene foto.`, `#/productos/editar/${p.id}`, "Arreglar"]));
  sinFiltro.slice(0, 5).forEach((p) => alertas.push([`“${p.nombre}” no tiene tipo de piel.`, `#/productos/editar/${p.id}`, "Arreglar"]));
  sinCat.slice(0, 5).forEach((s) => alertas.push([`“${s.nombre}” no tiene categoría válida.`, `#/servicios/editar/${s.id}`, "Arreglar"]));
  if (peso > LIMITE_VITRINA * 0.8) alertas.push([`La web usa el ${Math.round(peso / LIMITE_VITRINA * 100)} % del espacio disponible. Acorta descripciones o quita productos viejos.`, "#/productos", "Ver productos"]);

  const listaAlertas = alertas.length
    ? el("ul", { class: "p-lista", role: "list" }, alertas.map(([t, href, b]) => el("li", { class: "p-pendiente" },
      ico("alerta", "ico ico--s"), el("span", {}, t), href ? el("a", { class: "btn btn--secundario btn--chico", href }, b) : null)))
    : el("p", { class: "p-ok" }, ico("check", "ico ico--s"), "Todo en orden. No hay nada pendiente.");

  /* ---- Herramientas ---- */
  const bReconstruir = el("button", { class: "btn btn--secundario", type: "button" }, ico("historial", "ico ico--s"), "Actualizar la web");
  bReconstruir.addEventListener("click", async () => {
    bReconstruir.setAttribute("aria-busy", "true");
    try { await reconstruirVitrina(); aviso("Listo. La web ya muestra lo último."); }
    catch (e) { aviso(mensajeError(e), { error: true }); }
    finally { bReconstruir.removeAttribute("aria-busy"); }
  });

  const bRespaldo = el("button", { class: "btn btn--secundario", type: "button" }, ico("descargar", "ico ico--s"), "Descargar respaldo");
  bRespaldo.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(armarRespaldo(), null, 2)], { type: "application/json" });
    const a = el("a", { href: URL.createObjectURL(blob), download: `skinlab-respaldo-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    aviso("Respaldo descargado. Guárdalo en un lugar seguro.");
  });

  const archivo = el("input", { type: "file", accept: "application/json,.json", hidden: true });
  const bRestaurar = el("button", { class: "btn btn--fantasma", type: "button" }, ico("subir", "ico ico--s"), "Restaurar respaldo");
  bRestaurar.addEventListener("click", () => archivo.click());
  archivo.addEventListener("change", async () => {
    const f = archivo.files[0];
    archivo.value = "";
    if (!f) return;
    try {
      const datos = await leerRespaldo(f);
      const ok = await confirmar({
        titulo: "Restaurar respaldo",
        texto: `Se escribirán ${datos.productos.length} productos y ${datos.servicios.length} servicios del ${new Date(datos.fecha).toLocaleDateString("es-DO")}. Los que tengan el mismo id se reemplazan; los demás se quedan como están.`,
        boton: "Restaurar", peligro: true, escribir: "RESTAURAR"
      });
      if (!ok) return;
      bRestaurar.setAttribute("aria-busy", "true");
      await escribirMasivo(datos, `Respaldo restaurado (${datos.productos.length} productos, ${datos.servicios.length} servicios)`);
      aviso("Respaldo restaurado");
      main.replaceChildren(); mostrar(main);
    } catch (e) {
      aviso(mensajeError(e), { error: true, duracion: 6000 });
    } finally { bRestaurar.removeAttribute("aria-busy"); }
  });

  const herramientas = el("section", { class: "p-tarjeta" },
    el("h2", { class: "p-tarjeta__titulo" }, "Herramientas"),
    el("p", { class: "campo__ayuda" }, "Si cambiaste algo y no aparece en la web, toca «Actualizar la web». Descarga un respaldo cada vez que hagas muchos cambios."),
    el("div", { class: "p-barra" }, bReconstruir, bRespaldo, bRestaurar, archivo));

  /* ---- Importación inicial (solo en localhost y con la base vacía) ---- */
  let importar = null;
  if (DEPURAR && !productos.length) {
    const progreso = el("div", { class: "p-progreso", hidden: true }, el("div", { class: "p-progreso__barra" }));
    const estadoTxt = el("p", { class: "campo__ayuda", "aria-live": "polite" });
    const bImportar = el("button", { class: "btn btn--primario", type: "button" }, ico("subir", "ico ico--s"), "Importar catálogo inicial");
    bImportar.addEventListener("click", () => importarSemilla(bImportar, progreso, estadoTxt, main));
    importar = el("section", { class: "p-tarjeta p-tarjeta--destacada" },
      el("h2", { class: "p-tarjeta__titulo" }, "Catálogo inicial"),
      el("p", {}, "La base de datos está vacía. Esto sube las 31 fotos a imgbb y crea los productos, servicios, cuentas y filtros que ya están preparados. Tarda unos minutos; no cierres la página."),
      bImportar, progreso, estadoTxt);
  }

  main.append(
    cabecera({ marca: true, contenido: ["SKINLAB", el("span", { class: "acento" }, "by KB")] }, "Panel de administración",
      el("a", { class: "btn btn--secundario", href: "/", target: "_blank", rel: "noopener" }, ico("ojo", "ico ico--s"), "Ver la web")),
    ...(importar ? [importar] : []),
    el("div", { class: "p-barra" },
      el("a", { class: "btn btn--primario", href: "#/productos/nuevo" }, ico("mas", "ico ico--s"), "Nuevo producto"),
      el("a", { class: "btn btn--secundario", href: "#/servicios/nuevo" }, ico("mas", "ico ico--s"), "Nuevo servicio")),
    el("section", { class: "p-tarjeta" }, el("h2", { class: "p-tarjeta__titulo" }, "Pendientes"), listaAlertas),
    herramientas);
}

/* ---------- Respaldo: leer y limpiar el archivo ---------- */
async function leerRespaldo(f) {
  if (f.size > 5 * 1024 * 1024) throw new Error("El archivo es demasiado grande para ser un respaldo.");
  let d;
  try { d = JSON.parse(await f.text()); } catch { throw new Error("El archivo no es un respaldo válido."); }
  if (d?.tipo !== "skinlab-respaldo" || !Array.isArray(d.productos) || !Array.isArray(d.servicios)) throw new Error("El archivo no es un respaldo de Skinlab.");
  const fotoOk = (i) => i && typeof i.url === "string" && i.url.startsWith(ORIGEN_FOTOS) && (!i.mini || String(i.mini).startsWith(ORIGEN_FOTOS));
  const productos = d.productos.filter((p) => idValido(p?.id) && typeof p.nombre === "string")
    .map((p) => ({ ...p, imagenes: (p.imagenes || []).filter(fotoOk).slice(0, 5) }));
  const servicios = d.servicios.filter((s) => idValido(s?.id) && typeof s.nombre === "string");
  if (!productos.length && !servicios.length) throw new Error("El respaldo no trae productos ni servicios.");
  return { productos, servicios, ajustes: d.ajustes && typeof d.ajustes === "object" ? d.ajustes : null, fecha: d.fecha || Date.now() };
}

/* ---------- Importación de la semilla ---------- */
async function importarSemilla(boton, progreso, txt, main) {
  const clave = estado.privados?.imgbbClave;
  if (!clave) { aviso("Falta la clave de imgbb para subir las fotos.", { error: true }); return; }
  const ok = await confirmar({ titulo: "Importar catálogo inicial", texto: "Se subirán las fotos a imgbb y se crearán todos los productos y servicios. ¿Seguir?", boton: "Importar" });
  if (!ok) return;
  boton.disabled = true;
  progreso.hidden = false;
  const barra = progreso.firstChild;
  try {
    const r = await fetch("/semilla/vitrina.json", { cache: "no-store" });
    if (!r.ok) throw new Error("No se encontró el catálogo inicial (semilla).");
    const semilla = await r.json();
    const total = semilla.productos.length;
    const productos = [];
    for (const [i, p] of semilla.productos.entries()) {
      txt.textContent = `Subiendo foto ${i + 1} de ${total}: ${p.nombre}`;
      const imagenes = [];
      for (const img of p.imagenes || []) {
        const resp = await fetch(img.url);
        const blob = await resp.blob();
        const subida = await subirFoto(new File([blob], `${p.id}.webp`, { type: blob.type }), clave, () => {}, { importacion: true });
        await registrarFoto(subida.url, subida.borrar, p.id).catch(() => {});
        imagenes.push({ url: subida.url, mini: subida.mini, ancho: subida.ancho, alto: subida.alto, color: img.color || subida.color });
        await esperar(1200); // con calma, para no saturar imgbb
      }
      productos.push({ ...p, imagenes, visible: true, enPapelera: false });
      barra.style.width = `${Math.round((i + 1) / total * 90)}%`;
    }
    txt.textContent = "Guardando productos, servicios y ajustes…";
    const servicios = semilla.servicios.map((s) => ({ ...s, visible: true, enPapelera: false }));
    await escribirMasivo({ productos, servicios, ajustes: semilla.ajustes }, "Catálogo inicial importado");
    barra.style.width = "100%";
    aviso(`Listo: ${productos.length} productos y ${servicios.length} servicios importados.`, { duracion: 6000 });
    main.replaceChildren(); mostrar(main);
  } catch (e) {
    txt.textContent = "";
    aviso(`${mensajeError(e)} No se guardó nada; puedes volver a intentarlo.`, { error: true, duracion: 8000 });
    boton.disabled = false;
  }
}
