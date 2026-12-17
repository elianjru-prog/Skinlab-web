// ===========================
// SKINLAB PANEL - PRODUCTOS.JS
// Lista (visible/destacado al instante, orden ↑↓, duplicar, papelera)
// y formulario con vista previa en vivo, borrador automático y fotos.
// ===========================

import { el, ico, precioTexto, normalizar, idValido } from "../util.js";
import { estado, guardarItem, guardarOrden, eliminarItem, nuevoId, registrarFoto, buscarEnlaceBorrado, AJUSTES_INICIALES } from "./datos.js";
import { aviso, confirmar, campo, entrada, area, interruptor, cabecera, mensajeError } from "./comun.js";
import { subirFoto } from "./imgbb.js";
import { ponerGuardia } from "./app.js";

const PIEL = ["piel-grasa-mixta", "piel-seca", "piel-normal"];
const filtrosLista = () => (estado.ajustes || AJUSTES_INICIALES).filtros;
const ordenados = (soloPapelera = false) => [...estado.productos.values()]
  .filter((p) => !!p.enPapelera === soloPapelera)
  .sort((a, b) => (a.orden ?? 9999) - (b.orden ?? 9999));

export async function mostrar(main, [vista, id]) {
  if (vista === "nuevo") return formulario(main, null);
  if (vista === "editar" && idValido(id) && estado.productos.has(id)) return formulario(main, estado.productos.get(id));
  if (vista === "duplicar" && idValido(id) && estado.productos.has(id)) return formulario(main, estado.productos.get(id), true);
  if (vista === "papelera") return papelera(main);
  return lista(main);
}

/* =================== LISTA =================== */
function lista(main) {
  const enPapelera = ordenados(true).length;
  const resumen = () => {
    const todos = ordenados();
    const ocultos = todos.filter((p) => !p.visible).length;
    return `${todos.length} en total · ${todos.length - ocultos} visibles · ${ocultos} ocultos`;
  };
  const buscar = entrada({ type: "search", placeholder: "Buscar por nombre o marca", "aria-label": "Buscar productos" });
  const ul = el("ul", { class: "p-lista", role: "list" });

  const pintar = () => {
    const q = normalizar(buscar.value);
    const vis = ordenados().filter((p) => !q || normalizar(`${p.nombre} ${p.marca}`).includes(q));
    ul.replaceChildren(...vis.map((p, i) => fila(p, i, vis)));
    if (!vis.length) ul.append(el("li", { class: "p-vacio" }, q ? "Ningún producto coincide." : "Todavía no hay productos. Toca “+ Producto”."));
    const sub = main.querySelector(".p-cab__sub");
    if (sub) sub.textContent = resumen();
  };

  const fila = (p, i, vis) => {
    const img = p.imagenes?.[0];
    const vis1 = interruptor("Visible", !!p.visible, (v, inp) => cambiar(p, { visible: v }, inp, v ? "Producto visible" : "Producto ocultado"));
    const des = interruptor("Destacado", !!p.destacado, (v, inp) => cambiar(p, { destacado: v }, inp, v ? "Producto destacado" : "Ya no está destacado"));
    const arriba = el("button", { class: "btn-ico", type: "button", "aria-label": `Subir ${p.nombre}`, disabled: i === 0 || !!buscar.value }, ico("izq", "ico ico--s rot-90"));
    const abajo = el("button", { class: "btn-ico", type: "button", "aria-label": `Bajar ${p.nombre}`, disabled: i === vis.length - 1 || !!buscar.value }, ico("der", "ico ico--s rot-90"));
    arriba.addEventListener("click", () => mover(p, vis[i - 1]));
    abajo.addEventListener("click", () => mover(p, vis[i + 1]));
    const papeleraBtn = el("button", { class: "btn-ico", type: "button", "aria-label": `Mandar ${p.nombre} a la papelera` }, ico("papelera", "ico ico--s"));
    papeleraBtn.addEventListener("click", () => aPapelera(p));
    const miniatura = el("div", { class: "p-mini" });
    if (img) { miniatura.append(el("img", { src: img.mini || img.url, alt: "", loading: "lazy", width: 56, height: 56 })); }
    else miniatura.append(ico("alerta", "ico ico--s"));
    return el("li", { class: "p-fila" + (p.visible ? "" : " p-fila--oculta") },
      miniatura,
      el("a", { class: "p-fila__info", href: `#/productos/editar/${p.id}` },
        el("strong", {}, p.nombre),
        el("span", {}, [p.marca, precioTexto(p.precio)].filter(Boolean).join(" · ")),
        !img ? el("span", { class: "p-alerta" }, "Sin foto") : null,
        !p.filtros?.some((f) => filtrosLista().some((x) => x.id === f)) ? el("span", { class: "p-alerta" }, "Sin filtro") : null),
      el("div", { class: "p-fila__interruptores" }, vis1, des),
      el("div", { class: "p-fila__acciones" },
        arriba, abajo,
        el("a", { class: "btn-ico", href: `#/productos/duplicar/${p.id}`, "aria-label": `Duplicar ${p.nombre}`, title: "Duplicar" }, ico("copiar", "ico ico--s")),
        el("a", { class: "btn-ico", href: `#/productos/editar/${p.id}`, "aria-label": `Editar ${p.nombre}`, title: "Editar" }, ico("editar", "ico ico--s")),
        papeleraBtn));
  };

  async function cambiar(p, cambio, input, texto) {
    const antes = { ...p };
    input.disabled = true;
    try {
      await guardarItem("productos", p.id, { ...p, ...cambio }, { accion: "editar", resumen: `${texto}: ${p.nombre}` });
      aviso(texto, { accion: { texto: "Deshacer", alHacer: () => guardarItem("productos", p.id, antes, { accion: "deshacer", resumen: `Deshecho: ${p.nombre}` }).then(() => { pintar(); }).catch((e) => aviso(mensajeError(e), { error: true })) } });
      pintar();
    } catch (e) {
      input.checked = !input.checked;
      aviso(mensajeError(e), { error: true });
    } finally {
      input.disabled = false;
    }
  }

  async function mover(a, b) {
    if (!b) return;
    const oa = a.orden ?? 9999, ob = b.orden ?? 9999;
    try {
      await guardarOrden("productos", [[a.id, ob], [b.id, oa === ob ? ob + 1 : oa]], `Orden: ${a.nombre}`);
      pintar();
    } catch (e) { aviso(mensajeError(e), { error: true }); }
  }

  async function aPapelera(p) {
    try {
      await guardarItem("productos", p.id, { ...p, enPapelera: true }, { accion: "papelera", resumen: `A la papelera: ${p.nombre}` });
      aviso("Enviado a la papelera", { icono: "papelera", accion: { texto: "Deshacer", alHacer: () => guardarItem("productos", p.id, { ...p, enPapelera: false }, { accion: "restaurar", resumen: `Restaurado: ${p.nombre}` }).then(() => lista(main.replaceChildren() || main)).catch((e) => aviso(mensajeError(e), { error: true })) } });
      main.replaceChildren();
      lista(main);
    } catch (e) { aviso(mensajeError(e), { error: true }); }
  }

  buscar.addEventListener("input", pintar);
  main.append(
    cabecera("Productos", resumen(),
      el("a", { class: "btn btn--secundario", href: "#/productos/papelera" }, ico("papelera", "ico ico--s"), `Papelera (${enPapelera})`),
      el("a", { class: "btn btn--primario", href: "#/productos/nuevo" }, ico("mas", "ico ico--s"), "Producto")),
    el("div", { class: "p-barra" }, buscar),
    ul);
  pintar();
}

/* =================== PAPELERA =================== */
function papelera(main) {
  const items = ordenados(true);
  const ul = el("ul", { class: "p-lista", role: "list" });
  items.forEach((p) => {
    const restaurar = el("button", { class: "btn btn--secundario", type: "button" }, "Restaurar");
    const borrar = el("button", { class: "btn btn--peligro", type: "button" }, "Eliminar");
    restaurar.addEventListener("click", async () => {
      try {
        await guardarItem("productos", p.id, { ...p, enPapelera: false, visible: false }, { accion: "restaurar", resumen: `Restaurado (oculto): ${p.nombre}` });
        aviso("Restaurado. Quedó oculto: actívalo cuando quieras.");
        main.replaceChildren(); papelera(main);
      } catch (e) { aviso(mensajeError(e), { error: true }); }
    });
    borrar.addEventListener("click", async () => {
      const ok = await confirmar({ titulo: "Eliminar definitivamente", texto: `“${p.nombre}” se borrará para siempre. Esto no se puede deshacer.`, boton: "Eliminar", peligro: true, escribir: p.nombre });
      if (!ok) return;
      try {
        await eliminarItem("productos", p.id, `Eliminado: ${p.nombre}`);
        aviso("Producto eliminado");
        await ofrecerBorrarFotos(p.imagenes || []);
        main.replaceChildren(); papelera(main);
      } catch (e) { aviso(mensajeError(e), { error: true }); }
    });
    ul.append(el("li", { class: "p-fila" },
      el("div", { class: "p-mini" }, p.imagenes?.[0] ? el("img", { src: p.imagenes[0].mini || p.imagenes[0].url, alt: "", width: 56, height: 56 }) : null),
      el("div", { class: "p-fila__info" }, el("strong", {}, p.nombre), el("span", {}, [p.marca, precioTexto(p.precio)].filter(Boolean).join(" · "))),
      el("div", { class: "p-fila__acciones" }, restaurar, borrar)));
  });
  if (!items.length) ul.append(el("li", { class: "p-vacio" }, "La papelera está vacía."));
  main.append(cabecera("Papelera", "Los productos aquí no se ven en la web.", el("a", { class: "btn btn--secundario", href: "#/productos" }, ico("izq", "ico ico--s"), "Volver")), ul);
}

async function ofrecerBorrarFotos(imagenes) {
  for (const img of imagenes) {
    const enlace = await buscarEnlaceBorrado(img.url).catch(() => "");
    if (enlace && /^https:\/\/ibb\.co\//.test(enlace)) {
      aviso("¿Borrar también la foto de imgbb?", { icono: "papelera", accion: { texto: "Abrir", alHacer: () => window.open(enlace, "_blank", "noopener") }, duracion: 9000 });
    }
  }
}

/* =================== FORMULARIO =================== */
function formulario(main, original, duplicar = false) {
  const esNuevo = !original || duplicar;
  const claveBorrador = `kb-borrador-producto-${esNuevo ? "nuevo" : original.id}`;
  const base = original ? structuredClone({ ...original, creadoEn: null, actualizadoEn: null }) : {};
  const datos = {
    nombre: (base.nombre || "") + (duplicar ? " (copia)" : ""),
    marca: base.marca || "",
    precio: base.precio ?? "",
    vinetas: base.vinetas || [],
    descripcion: base.descripcion || "",
    filtros: (base.filtros || []).filter((f) => filtrosLista().some((x) => x.id === f)),
    variantesTitulo: base.variantesTitulo || "",
    variantes: base.variantes || [],
    contenido: base.contenido || "",
    imagenes: base.imagenes || [],
    visible: duplicar ? false : base.visible ?? true,
    destacado: duplicar ? false : !!base.destacado
  };
  const inicial = JSON.stringify(datos);
  let sucio = false;
  ponerGuardia(() => sucio);

  /* --- Controles --- */
  const cNombre = entrada({ value: datos.nombre, required: true, autocomplete: "off" });
  const cMarca = entrada({ value: datos.marca, autocomplete: "off" });
  const cPrecio = entrada({ value: String(datos.precio), inputmode: "numeric", pattern: "[0-9]*", placeholder: "1600" });
  const cVinetas = area({ rows: 4, placeholder: "Una por línea, por ejemplo:\nToque seco\nNo pegajoso" });
  cVinetas.value = datos.vinetas.join("\n");
  const cDesc = area({ rows: 4 });
  cDesc.value = datos.descripcion;
  const cVarT = entrada({ value: datos.variantesTitulo, placeholder: "Aromas", autocomplete: "off" });
  const cVar = entrada({ value: datos.variantes.join(", "), placeholder: "Vainilla, Caramelo, Pistacho", autocomplete: "off" });
  const cCont = entrada({ value: datos.contenido, placeholder: "30 ml", autocomplete: "off" });

  const caja = {
    nombre: campo("Nombre *", cNombre, { contador: 80 }),
    marca: campo("Marca", cMarca, { contador: 40 }),
    precio: campo("Precio (RD$) *", cPrecio, { ayuda: "Solo números, sin comas ni puntos." }),
    vinetas: campo("Viñetas", cVinetas, { ayuda: "Hasta 6, una por línea (máx. 120 letras cada una)." }),
    descripcion: campo("Descripción larga (opcional)", cDesc, { contador: 600 }),
    variantesTitulo: campo("Título de variantes", cVarT, { contador: 20, ayuda: "Por ejemplo “Aromas” o “Tonos”." }),
    variantes: campo("Variantes", cVar, { ayuda: "Separadas por coma. Máx. 8." }),
    contenido: campo("Contenido", cCont, { contador: 30 })
  };

  // Filtros (chips) + atajo "Todo tipo de piel"
  const chips = el("div", { class: "p-chips", role: "group", "aria-label": "Filtros" });
  const pintarChips = () => chips.replaceChildren(...filtrosLista().map((f) => {
    const input = el("input", { type: "checkbox", value: f.id, checked: datos.filtros.includes(f.id) });
    input.addEventListener("change", () => {
      datos.filtros = input.checked ? [...new Set([...datos.filtros, f.id])] : datos.filtros.filter((x) => x !== f.id);
      cambio();
    });
    return el("label", { class: `p-chip c-${f.color}` }, input, el("span", {}, f.nombre));
  }));
  const atajo = el("button", { class: "btn btn--fantasma", type: "button" }, "Todo tipo de piel");
  atajo.addEventListener("click", () => { datos.filtros = [...new Set([...datos.filtros, ...PIEL])]; pintarChips(); cambio(); });
  const errFiltros = el("p", { class: "campo__error", role: "alert" });
  pintarChips();

  // Fotos
  const fotos = el("div", { class: "p-fotos" });
  const errFotos = el("p", { class: "campo__error", role: "alert" });
  const archivo = el("input", { type: "file", accept: "image/jpeg,image/png,image/webp", multiple: true, class: "solo-lector", id: "subir-fotos" });
  const subirBtn = el("label", { class: "btn btn--secundario", for: "subir-fotos" }, ico("subir", "ico ico--s"), "Agregar fotos");
  const progreso = el("div", { class: "p-progreso", hidden: true }, el("div", { class: "p-progreso__barra" }));
  archivo.addEventListener("change", () => subir([...archivo.files]));

  const pintarFotos = () => {
    fotos.replaceChildren(...datos.imagenes.map((img, i) => {
      const izq = el("button", { class: "btn-ico", type: "button", "aria-label": "Mover a la izquierda", disabled: i === 0 }, ico("izq", "ico ico--s"));
      const der = el("button", { class: "btn-ico", type: "button", "aria-label": "Mover a la derecha", disabled: i === datos.imagenes.length - 1 }, ico("der", "ico ico--s"));
      const quitar = el("button", { class: "btn-ico", type: "button", "aria-label": "Quitar foto" }, ico("cerrar", "ico ico--s"));
      const mover = (d) => { const l = datos.imagenes; [l[i], l[i + d]] = [l[i + d], l[i]]; pintarFotos(); cambio(); };
      izq.addEventListener("click", () => mover(-1));
      der.addEventListener("click", () => mover(1));
      quitar.addEventListener("click", async () => {
        const [fuera] = datos.imagenes.splice(i, 1);
        pintarFotos(); cambio();
        const enlace = await buscarEnlaceBorrado(fuera.url).catch(() => "");
        aviso("Foto quitada del producto", enlace && /^https:\/\/ibb\.co\//.test(enlace) ? { accion: { texto: "Borrar de imgbb", alHacer: () => window.open(enlace, "_blank", "noopener") }, duracion: 8000 } : {});
      });
      return el("figure", { class: "p-foto" },
        el("img", { src: img.mini || img.url, alt: "", width: 120, height: 120 }),
        i === 0 ? el("figcaption", {}, "Portada") : null,
        el("div", { class: "p-foto__acciones" }, izq, der, quitar));
    }));
    subirBtn.hidden = datos.imagenes.length >= 5;
  };

  async function subir(lista) {
    errFotos.textContent = "";
    const clave = estado.privados?.imgbbClave;
    for (const f of lista.slice(0, 5 - datos.imagenes.length)) {
      progreso.hidden = false;
      const barra = progreso.firstChild;
      try {
        const r = await subirFoto(f, clave, (p) => barra.style.width = `${Math.round(p * 100)}%`);
        datos.imagenes.push({ url: r.url, mini: r.mini, ancho: r.ancho, alto: r.alto, color: r.color });
        registrarFoto(r.url, r.borrar, original?.id || "").catch(() => {});
        pintarFotos(); cambio();
      } catch (e) {
        errFotos.textContent = mensajeError(e);
        break;
      }
    }
    progreso.hidden = true;
    archivo.value = "";
  }

  const sVisible = interruptor("Visible en la web", datos.visible, (v) => { datos.visible = v; cambio(); });
  const sDestacado = interruptor("Destacado en el inicio", datos.destacado, (v) => { datos.destacado = v; cambio(); });

  /* --- Vista previa en vivo --- */
  const previa = el("div", { class: "p-previa" });
  const pintarPrevia = () => {
    const img = datos.imagenes[0];
    const foto = el("div", { class: "foto" });
    if (img) foto.append(el("img", { src: img.mini || img.url, alt: "", "data-cargada": "true" }));
    previa.replaceChildren(
      el("p", { class: "sobretitulo" }, "Vista previa"),
      el("article", { class: "tarjeta" }, foto,
        el("div", { class: "tarjeta__info" },
          el("p", { class: "tarjeta__marca" }, datos.marca || "Marca"),
          el("h3", { class: "tarjeta__nombre" }, el("span", {}, datos.nombre || "Nombre del producto")),
          el("p", { class: "tarjeta__precio precio" }, precioTexto(Number(datos.precio) || 0)))));
  };

  /* --- Borrador automático --- */
  let tGuardar = 0;
  function leerControles() {
    datos.nombre = cNombre.value.trim();
    datos.marca = cMarca.value.trim();
    datos.precio = cPrecio.value.replace(/[^\d]/g, "");
    datos.vinetas = cVinetas.value.split("\n").map((s) => s.trim()).filter(Boolean);
    datos.descripcion = cDesc.value.trim();
    datos.variantesTitulo = cVarT.value.trim();
    datos.variantes = cVar.value.split(",").map((s) => s.trim()).filter(Boolean);
    datos.contenido = cCont.value.trim();
  }
  function cambio() {
    leerControles();
    sucio = JSON.stringify(datos) !== inicial;
    pintarPrevia();
    clearTimeout(tGuardar);
    tGuardar = setTimeout(() => {
      try { if (sucio) localStorage.setItem(claveBorrador, JSON.stringify({ t: Date.now(), datos })); } catch { /* lleno */ }
    }, 600);
  }
  [cNombre, cMarca, cPrecio, cVinetas, cDesc, cVarT, cVar, cCont].forEach((c) => c.addEventListener("input", cambio));

  const avisoBorrador = el("div", { class: "p-borrador", hidden: true });
  try {
    const b = JSON.parse(localStorage.getItem(claveBorrador));
    if (b && JSON.stringify(b.datos) !== inicial && Date.now() - b.t < 7 * 864e5) {
      const rec = el("button", { class: "btn btn--primario", type: "button" }, "Recuperar");
      const desc = el("button", { class: "btn btn--secundario", type: "button" }, "Descartar");
      rec.addEventListener("click", () => {
        Object.assign(datos, b.datos);
        cNombre.value = datos.nombre; cMarca.value = datos.marca; cPrecio.value = String(datos.precio);
        cVinetas.value = datos.vinetas.join("\n"); cDesc.value = datos.descripcion; cVarT.value = datos.variantesTitulo;
        cVar.value = datos.variantes.join(", "); cCont.value = datos.contenido;
        sVisible.input.checked = datos.visible; sDestacado.input.checked = datos.destacado;
        pintarChips(); pintarFotos(); cambio();
        [cNombre, cMarca, cDesc, cVarT, cCont].forEach((c) => c.dispatchEvent(new Event("input")));
        avisoBorrador.hidden = true;
      });
      desc.addEventListener("click", () => { localStorage.removeItem(claveBorrador); avisoBorrador.hidden = true; });
      avisoBorrador.append(el("p", {}, "Tienes un borrador sin guardar. ¿Recuperar lo que estabas escribiendo?"), el("div", {}, desc, rec));
      avisoBorrador.hidden = false;
    }
  } catch { /* sin borrador */ }

  /* --- Validación (las reglas de Firestore lo vuelven a revisar) --- */
  function validar() {
    leerControles();
    Object.values(caja).forEach((c) => c.error(""));
    errFiltros.textContent = ""; errFotos.textContent = "";
    let ok = true;
    const mal = (k, m) => { caja[k].error(m); ok = false; };
    if (datos.nombre.length < 2 || datos.nombre.length > 80) mal("nombre", "Escribe un nombre de 2 a 80 letras.");
    if (datos.marca.length > 40) mal("marca", "Máximo 40 letras.");
    const precio = Number(datos.precio);
    if (!Number.isInteger(precio) || precio < 1 || precio > 200000) mal("precio", "Escribe un precio entre 1 y 200,000.");
    if (datos.vinetas.length > 6) mal("vinetas", "Máximo 6 viñetas.");
    if (datos.vinetas.some((v) => v.length > 120)) mal("vinetas", "Cada viñeta puede tener hasta 120 letras.");
    if (datos.descripcion.length > 600) mal("descripcion", "Máximo 600 letras.");
    if (datos.variantes.length > 8 || datos.variantes.some((v) => v.length > 30)) mal("variantes", "Máximo 8 variantes de 30 letras.");
    if (datos.contenido.length > 30) mal("contenido", "Máximo 30 letras.");
    if (!datos.filtros.length) { errFiltros.textContent = "Elige al menos un filtro."; ok = false; }
    if (!datos.imagenes.length) { errFotos.textContent = "Agrega al menos una foto."; ok = false; }
    return ok;
  }

  const guardarBtn = el("button", { class: "btn btn--primario", type: "submit" }, "Guardar");
  const form = el("form", { class: "p-form", novalidate: true });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!validar()) {
      form.querySelector("[aria-invalid], .campo__error:not(:empty)")?.scrollIntoView({ block: "center", behavior: "smooth" });
      aviso("Revisa los campos marcados.", { error: true });
      return;
    }
    guardarBtn.setAttribute("aria-busy", "true");
    guardarBtn.textContent = "Guardando…";
    const id = esNuevo ? nuevoId(`${datos.marca} ${datos.nombre}`, estado.productos) : original.id;
    const orden = esNuevo ? Math.max(0, ...[...estado.productos.values()].map((p) => p.orden || 0)) + 10 : original.orden;
    const final = {
      ...datos,
      precio: Number(datos.precio),
      filtros: datos.filtros.filter((f) => filtrosLista().some((x) => x.id === f)),
      orden,
      enPapelera: false
    };
    try {
      await guardarItem("productos", id, final, { accion: esNuevo ? "crear" : "editar", resumen: `${esNuevo ? "Nuevo" : "Editado"}: ${final.nombre}` });
      localStorage.removeItem(claveBorrador);
      sucio = false;
      aviso(esNuevo ? "Producto creado" : "Cambios guardados");
      location.hash = "#/productos";
    } catch (err) {
      aviso(mensajeError(err), { error: true, duracion: 6000 });
      guardarBtn.removeAttribute("aria-busy");
      guardarBtn.textContent = "Guardar";
    }
  });

  form.append(
    avisoBorrador,
    el("section", { class: "p-tarjeta" }, el("h2", { class: "p-tarjeta__titulo" }, "Información"),
      caja.nombre, el("div", { class: "p-dos" }, caja.marca, caja.precio), caja.vinetas, caja.descripcion),
    el("section", { class: "p-tarjeta" }, el("h2", { class: "p-tarjeta__titulo" }, "Fotos"),
      el("p", { class: "campo__ayuda" }, "De 1 a 5 fotos. La primera es la portada. JPG, PNG o WebP."),
      fotos, progreso, el("div", {}, archivo, subirBtn), errFotos),
    el("section", { class: "p-tarjeta" }, el("h2", { class: "p-tarjeta__titulo" }, "Filtros *"),
      chips, atajo, errFiltros),
    el("section", { class: "p-tarjeta" }, el("h2", { class: "p-tarjeta__titulo" }, "Detalles"),
      el("div", { class: "p-dos" }, caja.variantesTitulo, caja.contenido), caja.variantes),
    el("section", { class: "p-tarjeta" }, el("h2", { class: "p-tarjeta__titulo" }, "Publicación"), sVisible, sDestacado),
    el("div", { class: "p-form__pie" }, el("a", { class: "btn btn--secundario", href: "#/productos" }, "Cancelar"), guardarBtn));

  main.append(
    cabecera(esNuevo ? (duplicar ? "Duplicar producto" : "Nuevo producto") : "Editar producto", esNuevo ? "" : original.nombre,
      !esNuevo && original.visible ? el("a", { class: "btn btn--fantasma", href: `/producto?p=${original.id}`, target: "_blank", rel: "noopener" }, ico("ojo", "ico ico--s"), "Ver en la web") : null),
    el("div", { class: "p-editor" }, form, previa));
  pintarFotos();
  pintarPrevia();
  if (!estado.privados?.imgbbClave) errFotos.textContent = "Falta la clave de imgbb: sin ella no se pueden subir fotos.";
}
