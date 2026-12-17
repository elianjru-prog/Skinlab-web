// ===========================
// SKINLAB PANEL - DATOS.JS
// Todo lo que lee y escribe el panel.
// Cada guardado es UNA operación (lote): el documento + la vitrina pública +
// una línea en el historial. O se guarda todo o nada.
// Las reglas exigen >= 2 s entre escrituras de un mismo documento; como la
// vitrina se reescribe en cada guardado, todo pasa por una cola con 2.1 s.
// ===========================

import { fb } from "./fb.js";
import { esperar } from "../util.js";

export const estado = {
  correo: "",
  productos: new Map(),
  servicios: new Map(),
  ajustes: null,     // ajustes/publicos
  privados: null     // ajustes/privados (clave de imgbb)
};

const CAMPOS_PRODUCTO = ["nombre", "marca", "precio", "vinetas", "descripcion", "filtros", "variantesTitulo", "variantes", "contenido", "imagenes", "visible", "destacado", "orden", "enPapelera"];
const CAMPOS_SERVICIO = ["nombre", "categoria", "precioTexto", "precioOrden", "descripcion", "nota", "visible", "destacado", "orden", "enPapelera"];
const CAMPOS_AJUSTES = ["marca", "eslogan", "contacto", "mensajes", "pagos", "filtros", "categorias"];

export const AJUSTES_INICIALES = {
  marca: "S K I N L A B",
  eslogan: "",
  contacto: { whatsapp: "18097376762", whatsappTexto: "+1 (809) 737-6762", email: "", instagram: "" },
  mensajes: { general: "", producto: "", servicio: "", servicios: "", pagos: "" },
  pagos: { nota: "Aceptamos todo método de pago", cuentas: [] },
  filtros: [],
  categorias: []
};

const solo = (obj, campos) => Object.fromEntries(campos.filter((c) => c in obj).map((c) => [c, obj[c]]));

/* Las reglas comprueban filtros y categorías contra estas listas de ids
   (guardadas en ajustes/publicos, no salen en la vitrina). */
const idsAjustes = (aj) => ({
  filtroIds: (aj?.filtros || []).map((f) => f.id),
  categoriaIds: (aj?.categorias || []).map((c) => c.id)
});
/** Quita de un producto los filtros que ya no existen en Ajustes. */
function filtrosVigentes(p, aj = estado.ajustes) {
  if (!Array.isArray(p.filtros)) return p;
  const ids = idsAjustes(aj).filtroIds;
  return { ...p, filtros: p.filtros.filter((f) => ids.includes(f)) };
}

/* ---------- Lectura ---------- */
export async function cargarTodo() {
  const { fs, db } = await fb();
  const [ps, ss, aj, pr] = await Promise.all([
    fs.getDocs(fs.collection(db, "productos")),
    fs.getDocs(fs.collection(db, "servicios")),
    fs.getDoc(fs.doc(db, "ajustes", "publicos")),
    fs.getDoc(fs.doc(db, "ajustes", "privados"))
  ]);
  estado.productos = new Map(ps.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
  estado.servicios = new Map(ss.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
  estado.ajustes = aj.exists() ? aj.data() : null;
  estado.privados = pr.exists() ? pr.data() : null;
}

export async function leerHistorial(n = 200) {
  const { fs, db } = await fb();
  const q = fs.query(fs.collection(db, "auditoria"), fs.orderBy("en", "desc"), fs.limit(n));
  return (await fs.getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));
}

/* ---------- Vitrina pública ---------- */
const ordenar = (a, b) => (a.orden ?? 9999) - (b.orden ?? 9999);

export function armarVitrina() {
  const aj = estado.ajustes || AJUSTES_INICIALES;
  return {
    version: 1,
    ajustes: solo(aj, CAMPOS_AJUSTES),
    productos: [...estado.productos.values()]
      .filter((p) => p.visible && !p.enPapelera)
      .sort(ordenar)
      .map((p) => ({ id: p.id, ...solo(p, CAMPOS_PRODUCTO.filter((c) => !["visible", "enPapelera"].includes(c))) })),
    servicios: [...estado.servicios.values()]
      .filter((s) => s.visible && !s.enPapelera)
      .sort(ordenar)
      .map((s) => ({ id: s.id, ...solo(s, CAMPOS_SERVICIO.filter((c) => !["visible", "enPapelera"].includes(c))) }))
  };
}

/* ---------- Cola de escrituras ---------- */
let cola = Promise.resolve();
let ultima = 0;
function enCola(tarea) {
  const siguiente = cola.then(async () => {
    const falta = ultima + 2100 - Date.now();
    if (falta > 0) await esperar(falta);
    try { return await tarea(); } finally { ultima = Date.now(); }
  });
  cola = siguiente.catch(() => {});
  return siguiente;
}

/** Lista de cambios campo a campo para el historial (valor anterior → nuevo). */
export function diferencias(antes = {}, despues = {}, campos) {
  const corto = (v) => {
    if (v === undefined || v === null) return "";
    if (Array.isArray(v)) return v.map((x) => (typeof x === "object" ? (x.url ? "foto" : JSON.stringify(x)) : x)).join(", ");
    if (typeof v === "object") return JSON.stringify(v);
    return String(v);
  };
  return campos
    .filter((c) => JSON.stringify(antes[c] ?? null) !== JSON.stringify(despues[c] ?? null))
    .slice(0, 12)
    .map((c) => ({ campo: c, antes: corto(antes[c]).slice(0, 80), despues: corto(despues[c]).slice(0, 80) }));
}

function lineaHistorial(fs, accion, coleccion, docId, resumen, cambios = []) {
  return {
    accion, coleccion, docId,
    resumen: String(resumen).slice(0, 120),
    cambios,
    por: estado.correo,
    en: fs.serverTimestamp()
  };
}

/**
 * Guarda un producto o servicio completo (crear o editar).
 * `datos` trae solo los campos editables; aquí se agregan las marcas de tiempo.
 */
export function guardarItem(coleccion, id, datos, { accion, resumen }) {
  return enCola(async () => {
    const { fs, db } = await fb();
    const mapa = coleccion === "productos" ? estado.productos : estado.servicios;
    const campos = coleccion === "productos" ? CAMPOS_PRODUCTO : CAMPOS_SERVICIO;
    const antes = mapa.get(id);
    const limpio = coleccion === "productos" ? filtrosVigentes(datos) : datos;
    // Al editar se usa update y NO se reenvía creadoEn (las reglas exigen que no cambie).
    const nuevo = { ...solo(limpio, campos), actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo };
    if (!antes) nuevo.creadoEn = fs.serverTimestamp();
    // Actualiza la copia local para armar la vitrina; si falla, se revierte.
    mapa.set(id, { ...(antes || {}), id, ...nuevo, creadoEn: antes?.creadoEn ?? new Date(), actualizadoEn: new Date() });
    try {
      const lote = fs.writeBatch(db);
      if (antes) lote.update(fs.doc(db, coleccion, id), nuevo);
      else lote.set(fs.doc(db, coleccion, id), nuevo);
      lote.set(fs.doc(db, "vitrina", "publica"), { ...armarVitrina(), actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo });
      lote.set(fs.doc(fs.collection(db, "auditoria")), lineaHistorial(fs, accion, coleccion, id, resumen, diferencias(antes, datos, campos)));
      await lote.commit();
    } catch (e) {
      if (antes) mapa.set(id, antes); else mapa.delete(id);
      throw e;
    }
  });
}

/** Cambia solo el campo `orden` de varios items en un mismo lote (flechas ↑↓). */
export function guardarOrden(coleccion, pares, resumen) {
  return enCola(async () => {
    const { fs, db } = await fb();
    const mapa = coleccion === "productos" ? estado.productos : estado.servicios;
    const antes = pares.map(([id]) => [id, mapa.get(id)]);
    const lote = fs.writeBatch(db);
    pares.forEach(([id, orden]) => {
      const actual = mapa.get(id);
      const extra = coleccion === "productos" ? { filtros: filtrosVigentes(actual).filtros } : {};
      mapa.set(id, { ...actual, ...extra, orden });
      lote.update(fs.doc(db, coleccion, id), { ...extra, orden, actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo });
    });
    try {
      lote.set(fs.doc(db, "vitrina", "publica"), { ...armarVitrina(), actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo });
      lote.set(fs.doc(fs.collection(db, "auditoria")), lineaHistorial(fs, "ordenar", coleccion, pares.map((p) => p[0]).join(",").slice(0, 80), resumen));
      await lote.commit();
    } catch (e) {
      antes.forEach(([id, v]) => mapa.set(id, v));
      throw e;
    }
  });
}

/** Elimina definitivamente (solo desde la papelera). */
export function eliminarItem(coleccion, id, resumen) {
  return enCola(async () => {
    const { fs, db } = await fb();
    const mapa = coleccion === "productos" ? estado.productos : estado.servicios;
    const antes = mapa.get(id);
    mapa.delete(id);
    try {
      const lote = fs.writeBatch(db);
      lote.delete(fs.doc(db, coleccion, id));
      lote.set(fs.doc(db, "vitrina", "publica"), { ...armarVitrina(), actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo });
      lote.set(fs.doc(fs.collection(db, "auditoria")), lineaHistorial(fs, "eliminar", coleccion, id, resumen));
      await lote.commit();
    } catch (e) {
      if (antes) mapa.set(id, antes);
      throw e;
    }
  });
}

export function guardarAjustes(datos, resumen = "Ajustes actualizados") {
  return enCola(async () => {
    const { fs, db } = await fb();
    const antes = estado.ajustes;
    const nuevo = { ...solo(datos, CAMPOS_AJUSTES), ...idsAjustes(datos), actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo };
    estado.ajustes = { ...nuevo, actualizadoEn: new Date() };
    try {
      const lote = fs.writeBatch(db);
      lote.set(fs.doc(db, "ajustes", "publicos"), nuevo);
      lote.set(fs.doc(db, "vitrina", "publica"), { ...armarVitrina(), actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo });
      lote.set(fs.doc(fs.collection(db, "auditoria")), lineaHistorial(fs, "editar", "ajustes", "publicos", resumen, diferencias(antes || {}, datos, CAMPOS_AJUSTES)));
      await lote.commit();
    } catch (e) {
      estado.ajustes = antes;
      throw e;
    }
  });
}

export function guardarClaveImgbb(clave) {
  return enCola(async () => {
    const { fs, db } = await fb();
    const lote = fs.writeBatch(db);
    lote.set(fs.doc(db, "ajustes", "privados"), { imgbbClave: clave, actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo });
    lote.set(fs.doc(fs.collection(db, "auditoria")), lineaHistorial(fs, "editar", "ajustes", "privados", "Clave de imgbb actualizada"));
    await lote.commit();
    estado.privados = { imgbbClave: clave };
  });
}

/** Vuelve a armar vitrina/publica con lo que hay en la base de datos. */
export function reconstruirVitrina() {
  return enCola(async () => {
    await cargarTodo();
    const { fs, db } = await fb();
    const lote = fs.writeBatch(db);
    lote.set(fs.doc(db, "vitrina", "publica"), { ...armarVitrina(), actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo });
    lote.set(fs.doc(fs.collection(db, "auditoria")), lineaHistorial(fs, "reconstruir", "vitrina", "publica", "Vitrina reconstruida"));
    await lote.commit();
  });
}

/** Guarda el enlace de borrado de imgbb (privado, solo admins). */
export async function registrarFoto(url, borrar, productoId) {
  const { fs, db } = await fb();
  await fs.addDoc(fs.collection(db, "fotos"), {
    url, borrar, producto: productoId || "", creadoPor: estado.correo, creadoEn: fs.serverTimestamp()
  });
}

export async function buscarEnlaceBorrado(url) {
  const { fs, db } = await fb();
  const q = fs.query(fs.collection(db, "fotos"), fs.where("url", "==", url), fs.limit(1));
  const r = await fs.getDocs(q);
  return r.empty ? "" : r.docs[0].data().borrar;
}

/**
 * Escritura masiva (importar semilla o restaurar respaldo).
 * Lotes de 100 operaciones; la vitrina se arma al final.
 */
export function escribirMasivo({ productos = [], servicios = [], ajustes = null }, resumen) {
  return enCola(async () => {
    const { fs, db } = await fb();
    const ops = [];
    const sello = () => ({ creadoEn: fs.serverTimestamp(), actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo });
    const aj = ajustes || estado.ajustes;
    // Los ajustes van primero: las reglas revisan los filtros contra ellos.
    if (ajustes) ops.push([fs.doc(db, "ajustes", "publicos"), { ...solo(ajustes, CAMPOS_AJUSTES), ...idsAjustes(ajustes), actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo }]);
    productos.forEach((p) => ops.push([fs.doc(db, "productos", p.id), { ...solo(filtrosVigentes(p, aj), CAMPOS_PRODUCTO), ...sello() }]));
    servicios.forEach((s) => ops.push([fs.doc(db, "servicios", s.id), { ...solo(s, CAMPOS_SERVICIO), ...sello() }]));
    // Lotes chicos: cada escritura consulta admins/ y ajustes/ en las reglas.
    for (let i = 0; i < ops.length; i += 100) {
      const lote = fs.writeBatch(db);
      ops.slice(i, i + 100).forEach(([ref, d]) => lote.set(ref, d));
      await lote.commit();
    }
    await cargarTodo();
    await esperar(2100);
    const lote = fs.writeBatch(db);
    lote.set(fs.doc(db, "vitrina", "publica"), { ...armarVitrina(), actualizadoEn: fs.serverTimestamp(), actualizadoPor: estado.correo });
    lote.set(fs.doc(fs.collection(db, "auditoria")), lineaHistorial(fs, "importar", "varios", "-", resumen));
    await lote.commit();
  });
}

/** Respaldo descargable (sin la clave de imgbb). */
export function armarRespaldo() {
  const limpio = (o) => {
    const { creadoEn, actualizadoEn, actualizadoPor, ...resto } = o;
    return resto;
  };
  return {
    tipo: "skinlab-respaldo",
    version: 1,
    fecha: new Date().toISOString(),
    productos: [...estado.productos.values()].map(limpio),
    servicios: [...estado.servicios.values()].map(limpio),
    ajustes: estado.ajustes ? limpio(estado.ajustes) : null
  };
}

/** Registra el acceso al panel y devuelve el último acceso anterior. */
export async function registrarAcceso() {
  const { fs, db } = await fb();
  const ref = fs.doc(db, "admins", estado.correo);
  const snap = await fs.getDoc(ref);
  if (!snap.exists()) return { autorizado: false };
  const anterior = snap.data().ultimoAcceso?.toDate?.() || null;
  const lote = fs.writeBatch(db);
  lote.update(ref, { ultimoAcceso: fs.serverTimestamp() });
  lote.set(fs.doc(fs.collection(db, "auditoria")), lineaHistorial(fs, "acceso", "admins", estado.correo, "Inicio de sesión en el panel"));
  await lote.commit().catch(() => {}); // si falla (p. ej. 2 s), no bloquea la entrada
  return { autorizado: true, anterior };
}

/** Crea un id legible y único: "sol-de-janeiro-rio-deo" */
export function nuevoId(texto, mapa) {
  const base = String(texto).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 34) || "item";
  let id = base, n = 2;
  while (mapa.has(id)) id = `${base}-${n++}`;
  return id;
}
