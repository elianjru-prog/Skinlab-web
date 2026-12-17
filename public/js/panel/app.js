// ===========================
// SKINLAB PANEL - APP.JS
// Entrada con Google + lista de admins, límite de intentos, sesión con
// caducidad (30 min sin actividad) y navegación entre secciones.
// ===========================

import { $, $$, el } from "../util.js";
import { fb } from "./fb.js";
import { estado, cargarTodo, registrarAcceso } from "./datos.js";
import { aviso, fecha, mensajeError } from "./comun.js";
import { DEPURAR } from "../config.js";

/* ---------- Límite de intentos rechazados (CLAUDE.md global) ---------- */
const CLAVE_INTENTOS = "kb-acceso";
const leerIntentos = () => { try { return JSON.parse(localStorage.getItem(CLAVE_INTENTOS)) || { n: 0, hasta: 0 }; } catch { return { n: 0, hasta: 0 }; } };
function anotarFallo() {
  const i = leerIntentos();
  i.n += 1;
  if (i.n >= 5) i.hasta = Date.now() + Math.min(30000 * 2 ** (i.n - 5), 15 * 60 * 1000);
  localStorage.setItem(CLAVE_INTENTOS, JSON.stringify(i));
}
const limpiarIntentos = () => localStorage.removeItem(CLAVE_INTENTOS);

const btnEntrar = $("#entrar");
const msgLogin = $("#login-msg");
let reloj = 0;

function pintarBloqueo() {
  clearInterval(reloj);
  const tick = () => {
    const falta = leerIntentos().hasta - Date.now();
    if (falta <= 0) {
      clearInterval(reloj);
      btnEntrar.disabled = false;
      $(".btn-google__texto", btnEntrar).textContent = "Continuar con Google";
      return;
    }
    btnEntrar.disabled = true;
    const s = Math.ceil(falta / 1000);
    $(".btn-google__texto", btnEntrar).textContent = `Espera ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  tick();
  reloj = setInterval(tick, 1000);
}

function mostrarLogin(mensaje = "") {
  $("#vista-app").hidden = true;
  $("#vista-login").hidden = false;
  msgLogin.textContent = mensaje;
  pintarBloqueo();
}

/* ---------- Entrar / salir ---------- */
async function entrar() {
  if (leerIntentos().hasta > Date.now()) return pintarBloqueo();
  msgLogin.textContent = "";
  btnEntrar.setAttribute("aria-busy", "true");
  try {
    const { auth, a } = await fb();
    const proveedor = new auth.GoogleAuthProvider();
    proveedor.setCustomParameters({ prompt: "select_account" });
    try {
      await auth.signInWithPopup(a, proveedor);
    } catch (e) {
      if (e?.code === "auth/popup-blocked") return auth.signInWithRedirect(a, proveedor);
      throw e;
    }
  } catch (e) {
    const c = e?.code || "";
    // Solo cuentan como intento fallido los rechazos reales (cuenta sin acceso, en verificar()).
    // Cerrar la ventana o un error de configuración no bloquean a nadie.
    if (c === "auth/too-many-requests") msgLogin.textContent = "Demasiados intentos. Espera unos minutos.";
    else if (c === "auth/network-request-failed") msgLogin.textContent = "Sin conexión. Revisa tu internet.";
    else if (c === "auth/popup-closed-by-user" || c === "auth/cancelled-popup-request" || c === "auth/user-cancelled") msgLogin.textContent = "";
    else if (c === "auth/unauthorized-domain") msgLogin.textContent = "Este dominio no está autorizado para iniciar sesión (Firebase → Authentication → Dominios autorizados).";
    else if (c === "auth/operation-not-allowed") msgLogin.textContent = "El inicio con Google no está activado en Firebase.";
    else { anotarFallo(); msgLogin.textContent = "No se pudo iniciar sesión."; }
    if (DEPURAR) console.info("[login]", c, e?.message);
    pintarBloqueo();
  } finally {
    btnEntrar.removeAttribute("aria-busy");
  }
}

async function salir(mensaje = "") {
  const { auth, a } = await fb();
  detenerInactividad();
  await auth.signOut(a);
  estado.correo = "";
  estado.productos.clear();
  estado.servicios.clear();
  history.replaceState(null, "", "/gestion-kb");
  mostrarLogin(mensaje);
}

async function verificar(user) {
  const google = user.providerData.some((p) => p.providerId === "google.com");
  if (!google || !user.emailVerified || !user.email) {
    anotarFallo();
    return salir("Esta cuenta no tiene acceso.");
  }
  estado.correo = user.email.toLowerCase();
  let acceso;
  try {
    acceso = await registrarAcceso();
  } catch {
    acceso = { autorizado: false };
  }
  if (!acceso.autorizado) {
    anotarFallo();
    return salir(`La cuenta ${estado.correo} no tiene acceso. Si es la tuya, su correo debe estar en la lista de admins.`);
  }
  limpiarIntentos();
  $("#vista-login").hidden = true;
  $("#vista-app").hidden = false;
  $("#usuario").textContent = estado.correo;
  $("#contenido").replaceChildren(el("div", { class: "p-cargando" }, el("div", { class: "esq esq--linea esq--media" }), el("div", { class: "esq esq--linea" }), el("div", { class: "esq esq--linea esq--corta" })));
  try {
    await cargarTodo();
  } catch (e) {
    aviso(mensajeError(e), { error: true, duracion: 6000 });
  }
  iniciarInactividad();
  if (acceso.anterior) aviso(`Tu último acceso fue el ${fecha(acceso.anterior)}`, { icono: "historial", duracion: 5000 });
  navegar();
}

/* ---------- Sesión: se cierra tras 30 min sin actividad ---------- */
const LIMITE = 30 * 60 * 1000;
let ultimaActividad = Date.now();
let vigilante = 0;
let avisado = false;
const marcarActividad = () => { ultimaActividad = Date.now(); avisado = false; };
function iniciarInactividad() {
  marcarActividad();
  ["pointerdown", "keydown", "scroll", "touchstart"].forEach((t) => addEventListener(t, marcarActividad, { passive: true }));
  clearInterval(vigilante);
  vigilante = setInterval(() => {
    const quieto = Date.now() - ultimaActividad;
    if (quieto >= LIMITE) salir("Se cerró la sesión por inactividad.");
    else if (quieto >= LIMITE - 60000 && !avisado) {
      avisado = true;
      aviso("Tu sesión se cerrará en 1 minuto por inactividad.", { icono: "alerta", accion: { texto: "Seguir", alHacer: marcarActividad }, duracion: 55000 });
    }
  }, 10000);
}
function detenerInactividad() {
  clearInterval(vigilante);
  ["pointerdown", "keydown", "scroll", "touchstart"].forEach((t) => removeEventListener(t, marcarActividad));
}

/* ---------- Navegación (#/seccion/...) ---------- */
const SECCIONES = {
  inicio: () => import("./inicio.js"),
  productos: () => import("./productos.js"),
  servicios: () => import("./servicios.js")
};
let guardia = null; // función que devuelve true si hay cambios sin guardar
let rutaActual = "";

export function ponerGuardia(fn) { guardia = fn; }

async function navegar() {
  if (!estado.correo) return;
  const partes = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const seccion = SECCIONES[partes[0]] ? partes[0] : "inicio";
  const ruta = location.hash;
  if (guardia && rutaActual && ruta !== rutaActual && guardia()) {
    if (!confirm("Tienes cambios sin guardar. ¿Salir de todas formas?")) {
      history.replaceState(null, "", rutaActual);
      return;
    }
  }
  guardia = null;
  rutaActual = ruta || "#/inicio";
  $$(".p-nav__enlace").forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("href") === `#/${seccion}`)));
  const main = $("#contenido");
  try {
    const m = await SECCIONES[seccion]();
    main.replaceChildren();
    await m.mostrar(main, partes.slice(1));
  } catch (e) {
    main.replaceChildren(el("p", { class: "campo__error" }, mensajeError(e)));
  }
  main.focus({ preventScroll: true });
  scrollTo(0, 0);
}

addEventListener("hashchange", navegar);
addEventListener("beforeunload", (e) => { if (guardia?.()) { e.preventDefault(); e.returnValue = ""; } });

/* ---------- Arranque ---------- */
btnEntrar.addEventListener("click", entrar);
$("#salir").addEventListener("click", () => salir("Sesión cerrada."));
pintarBloqueo();

(async () => {
  try {
    const { auth, a } = await fb();
    await auth.getRedirectResult(a).catch((e) => {
      if (e?.code === "auth/unauthorized-domain") msgLogin.textContent = "Este dominio no está autorizado para iniciar sesión (Firebase → Authentication → Dominios autorizados).";
    });
    auth.onAuthStateChanged(a, (user) => {
      if (user) verificar(user);
      else if (!$("#vista-app").hidden || $("#vista-login").hidden) mostrarLogin();
    });
  } catch {
    mostrarLogin("No se pudo conectar. Revisa tu internet y recarga la página.");
  }
})();
