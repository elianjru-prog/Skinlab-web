// ===========================
// SKINLAB PANEL - SERVICIOS.JS
// Lista por categoría + formulario. El precio es texto libre
// ("RD$3,000 / RD$4,000") y aparte un número para ordenar.
// ===========================

import { el, ico, idValido } from "../util.js";
import { estado, guardarItem, guardarOrden, eliminarItem, nuevoId, AJUSTES_INICIALES } from "./datos.js";
import { aviso, confirmar, campo, entrada, area, interruptor, cabecera, mensajeError } from "./comun.js";
import { ponerGuardia } from "./app.js";

const categorias = () => (estado.ajustes || AJUSTES_INICIALES).categorias;
const ordenados = (papelera = false) => [...estado.servicios.values()]
  .filter((s) => !!s.enPapelera === papelera)
  .sort((a, b) => (a.orden ?? 9999) - (b.orden ?? 9999));

export async function mostrar(main, [vista, id]) {
  if (vista === "nuevo") return formulario(main, null);
  if (vista === "editar" && idValido(id) && estado.servicios.has(id)) return formulario(main, estado.servicios.get(id));
  return lista(main);
}

function lista(main) {
  const todos = ordenados();
  const enPapelera = ordenados(true);
  const cont = el("div");
  const pintar = () => {
    const grupos = [...categorias(), { id: "", nombre: "Sin categoría" }]
      .map((c) => ({ ...c, items: ordenados().filter((s) => (c.id ? s.categoria === c.id : !categorias().some((k) => k.id === s.categoria))) }))
      .filter((g) => g.items.length);
    const sub = main.querySelector(".p-cab__sub");
    if (sub) sub.textContent = `${ordenados().length} servicios · ${ordenados().filter((s) => s.visible).length} visibles`;
    cont.replaceChildren(...grupos.map((g) => el("section", { class: "p-grupo" },
      el("h2", { class: "p-grupo__titulo" }, g.nombre),
      el("ul", { class: "p-lista", role: "list" }, g.items.map((s, i) => fila(s, i, g.items))))));
    if (!grupos.length) cont.append(el("p", { class: "p-vacio" }, "Todavía no hay servicios."));
  };

  const fila = (s, i, grupo) => {
    const vis = interruptor("Visible", !!s.visible, (v, inp) => cambiar(s, { visible: v }, inp, v ? "Servicio visible" : "Servicio ocultado"));
    const des = interruptor("Destacado", !!s.destacado, (v, inp) => cambiar(s, { destacado: v }, inp, v ? "Servicio destacado" : "Ya no está destacado"));
    const arriba = el("button", { class: "btn-ico", type: "button", "aria-label": `Subir ${s.nombre}`, disabled: i === 0 }, ico("izq", "ico ico--s rot-90"));
    const abajo = el("button", { class: "btn-ico", type: "button", "aria-label": `Bajar ${s.nombre}`, disabled: i === grupo.length - 1 }, ico("der", "ico ico--s rot-90"));
    arriba.addEventListener("click", () => mover(s, grupo[i - 1]));
    abajo.addEventListener("click", () => mover(s, grupo[i + 1]));
    const borrar = el("button", { class: "btn-ico", type: "button", "aria-label": `Mandar ${s.nombre} a la papelera` }, ico("papelera", "ico ico--s"));
    borrar.addEventListener("click", async () => {
      try {
        await guardarItem("servicios", s.id, { ...s, enPapelera: true }, { accion: "papelera", resumen: `A la papelera: ${s.nombre}` });
        aviso("Enviado a la papelera", { icono: "papelera", accion: { texto: "Deshacer", alHacer: () => guardarItem("servicios", s.id, { ...s, enPapelera: false }, { accion: "restaurar", resumen: `Restaurado: ${s.nombre}` }).then(rehacer).catch((e) => aviso(mensajeError(e), { error: true })) } });
        rehacer();
      } catch (e) { aviso(mensajeError(e), { error: true }); }
    });
    return el("li", { class: "p-fila" + (s.visible ? "" : " p-fila--oculta") },
      el("a", { class: "p-fila__info", href: `#/servicios/editar/${s.id}` }, el("strong", {}, s.nombre), el("span", {}, s.precioTexto)),
      el("div", { class: "p-fila__interruptores" }, vis, des),
      el("div", { class: "p-fila__acciones" }, arriba, abajo,
        el("a", { class: "btn-ico", href: `#/servicios/editar/${s.id}`, "aria-label": `Editar ${s.nombre}` }, ico("editar", "ico ico--s")), borrar));
  };

  async function cambiar(s, cambio, input, texto) {
    const antes = { ...s };
    input.disabled = true;
    try {
      await guardarItem("servicios", s.id, { ...s, ...cambio }, { accion: "editar", resumen: `${texto}: ${s.nombre}` });
      aviso(texto, { accion: { texto: "Deshacer", alHacer: () => guardarItem("servicios", s.id, antes, { accion: "deshacer", resumen: `Deshecho: ${s.nombre}` }).then(pintar).catch((e) => aviso(mensajeError(e), { error: true })) } });
      pintar();
    } catch (e) {
      input.checked = !input.checked;
      aviso(mensajeError(e), { error: true });
    } finally { input.disabled = false; }
  }

  async function mover(a, b) {
    if (!b) return;
    const oa = a.orden ?? 9999, ob = b.orden ?? 9999;
    try { await guardarOrden("servicios", [[a.id, ob], [b.id, oa === ob ? ob + 1 : oa]], `Orden: ${a.nombre}`); pintar(); }
    catch (e) { aviso(mensajeError(e), { error: true }); }
  }

  const rehacer = () => { main.replaceChildren(); lista(main); };

  // Papelera (servicios): al pie, compacta
  const pap = el("details", { class: "p-tarjeta" }, el("summary", {}, `Papelera (${enPapelera.length})`),
    el("ul", { class: "p-lista", role: "list" }, enPapelera.map((s) => {
      const rest = el("button", { class: "btn btn--secundario", type: "button" }, "Restaurar");
      const elim = el("button", { class: "btn btn--peligro", type: "button" }, "Eliminar");
      rest.addEventListener("click", async () => {
        try { await guardarItem("servicios", s.id, { ...s, enPapelera: false, visible: false }, { accion: "restaurar", resumen: `Restaurado (oculto): ${s.nombre}` }); aviso("Restaurado (quedó oculto)"); rehacer(); }
        catch (e) { aviso(mensajeError(e), { error: true }); }
      });
      elim.addEventListener("click", async () => {
        if (!(await confirmar({ titulo: "Eliminar definitivamente", texto: `“${s.nombre}” se borrará para siempre.`, boton: "Eliminar", peligro: true, escribir: s.nombre }))) return;
        try { await eliminarItem("servicios", s.id, `Eliminado: ${s.nombre}`); aviso("Servicio eliminado"); rehacer(); }
        catch (e) { aviso(mensajeError(e), { error: true }); }
      });
      return el("li", { class: "p-fila" }, el("div", { class: "p-fila__info" }, el("strong", {}, s.nombre), el("span", {}, s.precioTexto)), el("div", { class: "p-fila__acciones" }, rest, elim));
    })));

  main.append(
    cabecera("Servicios", `${todos.length} servicios · ${todos.filter((s) => s.visible).length} visibles`,
      el("a", { class: "btn btn--primario", href: "#/servicios/nuevo" }, ico("mas", "ico ico--s"), "Servicio")),
    cont, ...(enPapelera.length ? [pap] : []));
  pintar();
}

function formulario(main, original) {
  const esNuevo = !original;
  const d = {
    nombre: original?.nombre || "",
    categoria: original?.categoria || categorias()[0]?.id || "",
    precioTexto: original?.precioTexto || "",
    precioOrden: original?.precioOrden ?? "",
    descripcion: original?.descripcion || "",
    nota: original?.nota || "",
    visible: original?.visible ?? true,
    destacado: !!original?.destacado
  };
  const inicial = JSON.stringify(d);
  ponerGuardia(() => { leer(); return JSON.stringify(d) !== inicial; });

  const cNombre = entrada({ value: d.nombre, autocomplete: "off" });
  const cCat = el("select", { class: "entrada" }, categorias().map((c) => el("option", { value: c.id, selected: c.id === d.categoria }, c.nombre)));
  const cPrecio = entrada({ value: d.precioTexto, placeholder: "RD$2,000", autocomplete: "off" });
  const cOrden = entrada({ value: String(d.precioOrden), inputmode: "numeric", placeholder: "2000" });
  const cDesc = area({ rows: 3 }); cDesc.value = d.descripcion;
  const cNota = entrada({ value: d.nota, placeholder: "Cera o pinza.", autocomplete: "off" });
  // El número para ordenar se sugiere solo a partir del precio escrito
  cPrecio.addEventListener("input", () => {
    const n = cPrecio.value.replace(/,/g, "").match(/\d+/);
    if (n && (!cOrden.value || cOrden.dataset.auto === "1")) { cOrden.value = n[0]; cOrden.dataset.auto = "1"; }
  });
  cOrden.addEventListener("input", () => { cOrden.dataset.auto = "0"; });

  const c = {
    nombre: campo("Nombre *", cNombre, { contador: 60 }),
    categoria: campo("Categoría *", cCat),
    precioTexto: campo("Precio (como se muestra) *", cPrecio, { contador: 40, ayuda: "Tal cual: “RD$3,000 / RD$4,000”." }),
    precioOrden: campo("Precio para ordenar", cOrden, { ayuda: "Solo el número. Se llena solo." }),
    descripcion: campo("Descripción", cDesc, { contador: 200 }),
    nota: campo("Nota (en cursiva)", cNota, { contador: 120 })
  };
  const sVis = interruptor("Visible en la web", d.visible, (v) => (d.visible = v));
  const sDes = interruptor("Destacado en el inicio", d.destacado, (v) => (d.destacado = v));

  function leer() {
    d.nombre = cNombre.value.trim(); d.categoria = cCat.value; d.precioTexto = cPrecio.value.trim();
    d.precioOrden = cOrden.value.replace(/[^\d]/g, ""); d.descripcion = cDesc.value.trim(); d.nota = cNota.value.trim();
  }

  const guardar = el("button", { class: "btn btn--primario", type: "submit" }, "Guardar");
  const form = el("form", { class: "p-form", novalidate: true },
    el("section", { class: "p-tarjeta" }, c.nombre, c.categoria, el("div", { class: "p-dos" }, c.precioTexto, c.precioOrden), c.descripcion, c.nota),
    el("section", { class: "p-tarjeta" }, el("h2", { class: "p-tarjeta__titulo" }, "Publicación"), sVis, sDes),
    el("div", { class: "p-form__pie" }, el("a", { class: "btn btn--secundario", href: "#/servicios" }, "Cancelar"), guardar));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    leer();
    Object.values(c).forEach((x) => x.error(""));
    let ok = true;
    const mal = (k, m) => { c[k].error(m); ok = false; };
    if (d.nombre.length < 2 || d.nombre.length > 60) mal("nombre", "Escribe un nombre de 2 a 60 letras.");
    if (!categorias().some((k) => k.id === d.categoria)) mal("categoria", "Elige una categoría.");
    if (!d.precioTexto || d.precioTexto.length > 40) mal("precioTexto", "Escribe el precio (máx. 40 letras).");
    const po = Number(d.precioOrden || 0);
    if (!Number.isInteger(po) || po < 0 || po > 200000) mal("precioOrden", "Número entre 0 y 200,000.");
    if (d.descripcion.length > 200) mal("descripcion", "Máximo 200 letras.");
    if (d.nota.length > 120) mal("nota", "Máximo 120 letras.");
    if (!ok) { aviso("Revisa los campos marcados.", { error: true }); return; }
    guardar.setAttribute("aria-busy", "true");
    const id = esNuevo ? nuevoId(d.nombre, estado.servicios) : original.id;
    const orden = esNuevo ? Math.max(0, ...[...estado.servicios.values()].map((s) => s.orden || 0)) + 10 : original.orden;
    try {
      await guardarItem("servicios", id, { ...d, precioOrden: po, orden, enPapelera: false }, { accion: esNuevo ? "crear" : "editar", resumen: `${esNuevo ? "Nuevo" : "Editado"}: ${d.nombre}` });
      ponerGuardia(null);
      aviso(esNuevo ? "Servicio creado" : "Cambios guardados");
      location.hash = "#/servicios";
    } catch (err) {
      aviso(mensajeError(err), { error: true });
      guardar.removeAttribute("aria-busy");
    }
  });

  main.append(cabecera(esNuevo ? "Nuevo servicio" : "Editar servicio", original?.nombre || ""), form);
}
