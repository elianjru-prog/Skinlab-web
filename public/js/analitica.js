// ===========================
// SKINLAB - ANALITICA.JS
// Google Analytics (vía Firebase) SOLO si la persona aceptó "Estadísticas".
// Antes de aceptar no se descarga nada de Google Analytics.
// Eventos: ver_producto, usar_filtro, buscar, contacto_whatsapp,
//          ver_formas_de_pago, copiar_cuenta.
// ===========================

import { obtenerApp } from "./firebase.js";
import { SDK, DEPURAR } from "./config.js";

let promesa = null;
const pendientes = [];

export function activarAnalitica() {
  if (promesa) return promesa;
  promesa = (async () => {
    const app = await obtenerApp();
    const { initializeAnalytics, setConsent, logEvent, isSupported } = await import(`${SDK}/firebase-analytics.js`);
    if (!(await isSupported())) return null;
    setConsent({
      analytics_storage: "granted",
      ad_storage: "denied",
      ad_user_data: "denied",
      ad_personalization: "denied",
      functionality_storage: "denied",
      personalization_storage: "denied",
      security_storage: "granted"
    });
    const analytics = initializeAnalytics(app, {
      config: {
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        cookie_flags: "SameSite=Lax;Secure",
        cookie_expires: 60 * 60 * 24 * 60 // 2 meses, igual que la retención
      }
    });
    const enviar = (n, p) => logEvent(analytics, n, p);
    pendientes.splice(0).forEach(([n, p]) => enviar(n, p));
    return enviar;
  })().catch((e) => {
    if (DEPURAR) console.info("[analitica] no disponible", e?.message);
    return null;
  });
  return promesa;
}

/** Registra un evento. Si Analytics no está activo, no hace nada. */
export function registrarEvento(nombre, parametros = {}) {
  if (!promesa) return;
  promesa.then((enviar) => {
    if (enviar) enviar(nombre, parametros);
  });
}

/** Al retirar el consentimiento: borra las cookies _ga del sitio. */
export function borrarCookiesAnalitica() {
  const dominios = [location.hostname, "." + location.hostname.split(".").slice(-2).join(".")];
  document.cookie.split(";").map((c) => c.split("=")[0].trim()).filter((n) => n.startsWith("_ga")).forEach((n) => {
    dominios.forEach((d) => { document.cookie = `${n}=; Max-Age=0; path=/; domain=${d}`; });
    document.cookie = `${n}=; Max-Age=0; path=/`;
  });
}
