// ===========================
// SKINLAB - VITRINA.JS
// Toda la web pública sale de UN documento: vitrina/publica (1 lectura por
// visita). Se guarda 5 minutos en el navegador para no repetir lecturas.
// Los datos se "limpian" al llegar: solo pasan los campos y tipos esperados.
// ===========================

import { leerDocumento } from "./firebase.js";
import { DEPURAR, ORIGEN_FOTOS } from "./config.js";
import { idValido } from "./util.js";

const CLAVE = "skinlab-vitrina";
const DURACION = 5 * 60 * 1000;
let enMemoria = null;

const texto = (v, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const lista = (v, max, fn) => (Array.isArray(v) ? v.slice(0, max).map(fn).filter(Boolean) : []);
const entero = (v) => (Number.isInteger(v) && v >= 0 && v <= 1000000 ? v : null);

function urlFoto(u) {
  if (typeof u !== "string") return "";
  if (u.startsWith(ORIGEN_FOTOS)) return u;
  if (DEPURAR && u.startsWith("/semilla/img/")) return u; // fotos de prueba, solo en localhost
  return "";
}

function limpiarImagen(i) {
  if (!i || typeof i !== "object") return null;
  const url = urlFoto(i.url);
  if (!url) return null;
  const color = /^#[0-9A-Fa-f]{6}$/.test(i.color) ? i.color : "#F4F1EC";
  return { url, mini: urlFoto(i.mini) || url, ancho: entero(i.ancho) || 800, alto: entero(i.alto) || 800, color };
}

function limpiarProducto(p) {
  if (!p || !idValido(p.id) || p.visible === false) return null;
  const precio = entero(p.precio);
  if (precio === null) return null;
  return {
    id: p.id,
    nombre: texto(p.nombre, 120),
    marca: texto(p.marca, 60),
    precio,
    vinetas: lista(p.vinetas, 8, (v) => texto(v, 160)),
    descripcion: texto(p.descripcion, 1500),
    filtros: lista(p.filtros, 7, (f) => (idValido(f) ? f : null)),
    variantesTitulo: texto(p.variantesTitulo, 30),
    variantes: lista(p.variantes, 12, (v) => texto(v, 40)),
    contenido: texto(p.contenido, 40),
    imagenes: lista(p.imagenes, 5, limpiarImagen),
    destacado: p.destacado === true,
    orden: entero(p.orden) ?? 9999
  };
}

function limpiarServicio(s) {
  if (!s || !idValido(s.id) || s.visible === false) return null;
  return {
    id: s.id,
    nombre: texto(s.nombre, 80),
    categoria: idValido(s.categoria) ? s.categoria : "",
    precioTexto: texto(s.precioTexto, 40),
    precioOrden: entero(s.precioOrden) ?? 0,
    descripcion: texto(s.descripcion, 600),
    nota: texto(s.nota, 120),
    destacado: s.destacado === true,
    orden: entero(s.orden) ?? 9999
  };
}

const COLORES = ["verde", "rosa", "azul", "amarillo", "melocoton", "lavanda", "blanco", "coral", "salvia"];

function limpiarAjustes(a = {}) {
  const c = a.contacto || {};
  const m = a.mensajes || {};
  const p = a.pagos || {};
  return {
    marca: texto(a.marca, 40) || "S K I N L A B",
    eslogan: texto(a.eslogan, 300),
    contacto: {
      whatsapp: /^\d{8,15}$/.test(c.whatsapp) ? c.whatsapp : "18097376762",
      whatsappTexto: texto(c.whatsappTexto, 30),
      email: /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(c.email) ? c.email : "",
      instagram: /^[A-Za-z0-9._]{1,30}$/.test(c.instagram) ? c.instagram : ""
    },
    mensajes: {
      general: texto(m.general, 300),
      producto: texto(m.producto, 300),
      servicio: texto(m.servicio, 300),
      servicios: texto(m.servicios, 300),
      pagos: texto(m.pagos, 300)
    },
    pagos: {
      nota: texto(p.nota, 120),
      cuentas: lista(p.cuentas, 8, (q) => (q && idValido(q.id) ? {
        id: q.id,
        banco: texto(q.banco, 40),
        tipo: texto(q.tipo, 40),
        numero: texto(q.numero, 30).replace(/[^\d-]/g, ""),
        titular: texto(q.titular, 80),
        cedula: texto(q.cedula, 20).replace(/[^\d-]/g, "")
      } : null))
    },
    filtros: lista(a.filtros, 12, (f) => (f && idValido(f.id) ? {
      id: f.id, nombre: texto(f.nombre, 40), color: COLORES.includes(f.color) ? f.color : "salvia"
    } : null)),
    categorias: lista(a.categorias, 12, (k) => (k && idValido(k.id) ? { id: k.id, nombre: texto(k.nombre, 40) } : null))
  };
}

function limpiar(v) {
  if (!v || typeof v !== "object") throw new Error("vitrina vacía");
  const productos = lista(v.productos, 500, limpiarProducto).sort((a, b) => a.orden - b.orden);
  const servicios = lista(v.servicios, 200, limpiarServicio).sort((a, b) => a.orden - b.orden);
  return { ajustes: limpiarAjustes(v.ajustes), productos, servicios };
}

function leerCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE));
    if (c && Date.now() - c.t < DURACION && c.v) return c.v;
  } catch { /* caché dañada: se ignora */ }
  return null;
}

function guardarCache(v) {
  try { localStorage.setItem(CLAVE, JSON.stringify({ t: Date.now(), v })); } catch { /* sin espacio: no pasa nada */ }
}

async function traer() {
  try {
    const v = await leerDocumento("vitrina", "publica");
    if (v) return v;
    throw new Error("sin vitrina");
  } catch (err) {
    // En localhost, mientras las reglas niegan todo, se usa la semilla local.
    if (DEPURAR) {
      console.info("[vitrina] Firestore no respondió; uso /semilla/vitrina.json", err?.code || err?.message);
      const r = await fetch("/semilla/vitrina.json", { cache: "no-store" });
      if (r.ok) return r.json();
    }
    throw err;
  }
}

/** Carga la vitrina (memoria → caché de 5 min → Firestore). */
export async function cargarVitrina() {
  if (enMemoria) return enMemoria;
  const cache = leerCache();
  if (cache) {
    try { enMemoria = limpiar(cache); return enMemoria; } catch { /* sigue */ }
  }
  const crudo = await traer();
  enMemoria = limpiar(crudo);
  guardarCache(crudo);
  return enMemoria;
}

/** Filtros con al menos un producto, en el orden de Kay, con su conteo. */
export function filtrosConProductos(v) {
  return v.ajustes.filtros
    .map((f) => ({ ...f, n: v.productos.filter((p) => p.filtros.includes(f.id)).length }))
    .filter((f) => f.n > 0);
}
