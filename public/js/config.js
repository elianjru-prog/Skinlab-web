// ===========================
// SKINLAB - CONFIG.JS
// Configuración web de Firebase. Estos valores NO son secretos: los ve
// cualquier visitante. La protección real está en las reglas de Firestore,
// App Check y la restricción de la clave por dominio (Google Cloud).
// ===========================

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCNBr-_3wfm5fyZMGIexvZ024hG3lcxTYM",
  // Fase 4: pasar a "skinlab-bykb.web.app" (y luego al dominio propio) para
  // que el login con Google funcione en Safari/iPhone.
  authDomain: "skinlab-e2a08.firebaseapp.com",
  projectId: "skinlab-e2a08",
  storageBucket: "skinlab-e2a08.firebasestorage.app",
  messagingSenderId: "1087187209467",
  appId: "1:1087187209467:web:f90184cdf22da0aa0f345e",
  measurementId: "G-BVJEKR0K9M"
};

// Versión fijada del SDK de Firebase (revisar cada 3 meses, ver MANTENIMIENTO.md).
export const SDK = "https://www.gstatic.com/firebasejs/13.4.0";

// App Check (reCAPTCHA Enterprise). Clave PÚBLICA del sitio: se pega aquí cuando se
// registre en la consola. Vacía = App Check apagado (solo durante la construcción).
export const APPCHECK_CLAVE_SITIO = "";

// Dominio permitido para las fotos (imgbb). Cualquier otra URL se ignora.
export const ORIGEN_FOTOS = "https://i.ibb.co/";

// Nunca true en producción: activa mensajes en consola solo en localhost.
export const DEPURAR = ["localhost", "127.0.0.1"].includes(location.hostname);

// Pruebas locales con los emuladores de Firebase (Auth 9099, Firestore 8080).
// Se activan abriendo cualquier página con ?emuladores=1 y se apagan con
// ?emuladores=0. Solo funciona en localhost: en producción siempre es false.
export const EMULADORES = (() => {
  if (!DEPURAR) return false;
  const q = new URLSearchParams(location.search).get("emuladores");
  if (q === "1") sessionStorage.setItem("kb-emuladores", "1");
  if (q === "0") sessionStorage.removeItem("kb-emuladores");
  return sessionStorage.getItem("kb-emuladores") === "1";
})();
