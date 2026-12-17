// ===========================
// SKINLAB - PAGOS.JS
// Formas de pago: cuentas desde la vitrina (no escritas en el HTML),
// con botón Copiar en el número y en la cédula.
// ===========================

import { $, el, ico, copiarTexto } from "./util.js";
import { iniciarUI, aplicarAjustes, whatsapp, aviso, estadoError, revelar } from "./ui.js";
import { cargarVitrina } from "./vitrina.js";
import { registrarEvento } from "./analitica.js";

iniciarUI();
cargar();

async function cargar() {
  const caja = $("#cuentas");
  let v;
  try {
    v = await cargarVitrina();
  } catch {
    estadoError(caja, () => location.reload());
    return;
  }
  aplicarAjustes(v.ajustes);
  whatsapp(v.ajustes.mensajes.pagos, { tipo: "pagos" });

  caja.removeAttribute("aria-busy");
  caja.replaceChildren(...v.ajustes.pagos.cuentas.map(cuenta));
  revelar(caja.children);
  registrarEvento("ver_formas_de_pago");
}

function botonCopiar(valor, etiqueta, banco, dato) {
  const b = el("button", { class: "copiar", type: "button", "aria-label": `Copiar ${etiqueta}` },
    ico("copiar", "ico ico-copiar"), ico("check", "ico ico-check"));
  let t = 0;
  b.addEventListener("click", async () => {
    const ok = await copiarTexto(valor);
    if (!ok) { aviso("No se pudo copiar. Mantén presionado el número para copiarlo.", { icono: "alerta", duracion: 4000 }); return; }
    b.dataset.copiado = "true";
    clearTimeout(t);
    t = setTimeout(() => (b.dataset.copiado = "false"), 1800);
    aviso(dato === "numero" ? `Número de ${banco} copiado` : "Cédula copiada");
    registrarEvento("copiar_cuenta", { banco, dato });
  });
  return b;
}

function cuenta(c) {
  return el("article", { class: "cuenta", "aria-label": `Cuenta ${c.banco}` },
    el("p", { class: "cuenta__banco" }, c.banco),
    el("div", { class: "dato" },
      el("div", {}, el("span", { class: "dato__etiqueta" }, "No. de cuenta"), el("span", { class: "dato__valor" }, c.numero)),
      botonCopiar(c.numero, `número de cuenta ${c.banco}`, c.banco, "numero")),
    el("p", { class: "texto-sec" }, c.tipo),
    el("div", { class: "dato cuenta__extra" },
      el("div", {},
        el("span", { class: "dato__etiqueta" }, "Titular"),
        el("span", { class: "dato__valor dato__valor--s" }, c.titular),
        c.cedula ? el("span", { class: "dato__valor dato__valor--s" }, `Cédula ${c.cedula}`) : null),
      c.cedula ? botonCopiar(c.cedula, `cédula de ${c.titular}`, c.banco, "cedula") : null));
}
