// ===========================
// SKINLAB - FIREBASE.JS (web pública)
// Inicia Firebase una sola vez. La web pública solo LEE la vitrina, así que
// usa Firestore "lite" (más liviano). El panel usa el SDK completo aparte.
// ===========================

import { FIREBASE_CONFIG, SDK, APPCHECK_CLAVE_SITIO, DEPURAR, EMULADORES } from "./config.js";

let promesaApp = null;
let emuladorConectado = false;

/** Devuelve la app de Firebase (con App Check si hay clave). */
export function obtenerApp() {
  if (!promesaApp) {
    promesaApp = (async () => {
      const { initializeApp } = await import(`${SDK}/firebase-app.js`);
      const app = initializeApp(FIREBASE_CONFIG);
      if (APPCHECK_CLAVE_SITIO && !EMULADORES) {
        // Token de depuración SOLO en localhost (nunca en producción).
        if (DEPURAR) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
        const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import(`${SDK}/firebase-app-check.js`);
        initializeAppCheck(app, {
          provider: new ReCaptchaEnterpriseProvider(APPCHECK_CLAVE_SITIO),
          isTokenAutoRefreshEnabled: true
        });
      }
      return app;
    })();
  }
  return promesaApp;
}

/** Lee un documento público. Devuelve sus datos o null si no existe. */
export async function leerDocumento(coleccion, id) {
  const app = await obtenerApp();
  // Si al activar App Check en modo "aplicar" la lectura fallara, cambiar
  // "firebase-firestore-lite.js" por "firebase-firestore.js" (misma API).
  const { getFirestore, doc, getDoc, connectFirestoreEmulator } = await import(`${SDK}/firebase-firestore-lite.js`);
  const db = getFirestore(app);
  if (EMULADORES && !emuladorConectado) { connectFirestoreEmulator(db, "127.0.0.1", 8080); emuladorConectado = true; }
  const snap = await getDoc(doc(db, coleccion, id));
  return snap.exists() ? snap.data() : null;
}
