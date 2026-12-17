// ===========================
// SKINLAB PANEL - FB.JS
// Firebase completo para el panel: App (+ App Check), Auth y Firestore.
// Auth SOLO se carga aquí; las páginas públicas no lo descargan.
// ===========================

import { obtenerApp } from "../firebase.js";
import { SDK, EMULADORES } from "../config.js";

let promesa = null;

export function fb() {
  if (!promesa) {
    promesa = (async () => {
      const app = await obtenerApp();
      const [auth, fs] = await Promise.all([
        import(`${SDK}/firebase-auth.js`),
        import(`${SDK}/firebase-firestore.js`)
      ]);
      const a = auth.getAuth(app);
      a.languageCode = "es";
      const db = fs.getFirestore(app);
      // Solo en localhost con ?emuladores=1 (ver config.js). Va antes de usar Auth.
      if (EMULADORES) {
        auth.connectAuthEmulator(a, "http://127.0.0.1:9099", { disableWarnings: true });
        fs.connectFirestoreEmulator(db, "127.0.0.1", 8080);
      }
      // La sesión muere al cerrar la pestaña/app (además del límite de 30 min).
      await auth.setPersistence(a, auth.browserSessionPersistence);
      return { app, auth, fs, a, db };
    })();
  }
  return promesa;
}
