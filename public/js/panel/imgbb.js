// ===========================
// SKINLAB PANEL - IMGBB.JS
// Sube fotos a imgbb directo desde el navegador del admin.
// - Solo JPG, PNG o WebP (se revisan los primeros bytes, no el nombre).
// - Original máx. 15 MB; se achica a máx. 1200 px en WebP (< 1 MB).
// - Máx. 10 subidas cada 10 minutos (en este navegador).
// La clave viaja en el cuerpo de la petición, nunca en la URL.
// ===========================

import { ORIGEN_FOTOS } from "../config.js";

const MAX_ORIGINAL = 15 * 1024 * 1024;
const MAX_FINAL = 1024 * 1024;
const LADO = 1200;
const CLAVE_LIMITE = "kb-subidas";

async function tipoReal(archivo) {
  const b = new Uint8Array(await archivo.slice(0, 12).arrayBuffer());
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return "png";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return "webp";
  return null;
}

function revisarLimite() {
  let lista = [];
  try { lista = JSON.parse(localStorage.getItem(CLAVE_LIMITE)) || []; } catch { lista = []; }
  const ahora = Date.now();
  lista = lista.filter((t) => ahora - t < 10 * 60 * 1000);
  if (lista.length >= 10) {
    const espera = Math.ceil((lista[0] + 10 * 60 * 1000 - ahora) / 60000);
    throw new Error(`Subiste muchas fotos seguidas. Espera ${espera} min e inténtalo de nuevo.`);
  }
  return () => { lista.push(ahora); localStorage.setItem(CLAVE_LIMITE, JSON.stringify(lista)); };
}

function colorDominante(bitmap) {
  const c = document.createElement("canvas");
  c.width = c.height = 24;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(bitmap, 0, 0, 24, 24);
  const d = x.getImageData(0, 0, 24, 24).data;
  let r = 0, g = 0, bl = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128 || (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235)) continue;
    r += d[i]; g += d[i + 1]; bl += d[i + 2]; n++;
  }
  if (!n) return "#F4F1EC";
  // Se aclara hacia blanco: es solo el fondo mientras carga.
  const mezcla = (v) => Math.round(v / n * 0.35 + 255 * 0.65).toString(16).padStart(2, "0");
  return ("#" + mezcla(r) + mezcla(g) + mezcla(bl)).toUpperCase();
}

async function achicar(archivo) {
  const bitmap = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * escala), h = Math.round(bitmap.height * escala);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d");
  x.fillStyle = "#FFFFFF"; // las transparencias quedan sobre blanco
  x.fillRect(0, 0, w, h);
  x.drawImage(bitmap, 0, 0, w, h);
  let calidad = 0.86, blob;
  do {
    blob = await new Promise((r) => c.toBlob(r, "image/webp", calidad));
    calidad -= 0.1;
  } while (blob && blob.size > MAX_FINAL && calidad > 0.35);
  if (!blob || blob.size > MAX_FINAL) throw new Error("La foto sigue pesando demasiado. Prueba con otra.");
  const color = colorDominante(bitmap);
  bitmap.close?.();
  return { blob, ancho: w, alto: h, color };
}

/**
 * @returns {Promise<{url, mini, ancho, alto, color, borrar}>}
 */
export async function subirFoto(archivo, clave, alProgreso = () => {}, { importacion = false } = {}) {
  if (!clave) throw new Error("Falta la clave de imgbb para subir fotos.");
  if (archivo.size > MAX_ORIGINAL) throw new Error("La foto pesa más de 15 MB.");
  if (!(await tipoReal(archivo))) throw new Error("Solo se aceptan fotos JPG, PNG o WebP.");
  // La importación inicial (solo en localhost, una vez) sube 31 fotos de corrido;
  // va espaciada desde inicio.js en vez de usar el límite de 10 / 10 min.
  const anotar = importacion ? () => {} : revisarLimite();
  alProgreso(0.05);
  const { blob, ancho, alto, color } = await achicar(archivo);
  alProgreso(0.15);

  const form = new FormData();
  form.append("key", clave);
  form.append("image", blob, "foto.webp");
  const datos = await new Promise((resolver, rechazar) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "https://api.imgbb.com/1/upload");
    xhr.responseType = "json";
    xhr.timeout = 60000;
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) alProgreso(0.15 + 0.8 * (e.loaded / e.total)); };
    xhr.onload = () => {
      const r = xhr.response;
      if (xhr.status === 200 && r?.success) resolver(r.data);
      else if (xhr.status === 400 && /key/i.test(r?.error?.message || "")) rechazar(new Error("La clave de imgbb no es válida."));
      else rechazar(new Error("imgbb no aceptó la foto. Inténtalo de nuevo."));
    };
    xhr.onerror = () => rechazar(new Error("Sin conexión con imgbb. Revisa tu internet."));
    xhr.ontimeout = () => rechazar(new Error("imgbb tardó demasiado. Inténtalo de nuevo."));
    xhr.send(form);
  });
  anotar();
  alProgreso(1);
  const url = String(datos.url || datos.display_url || "");
  const mini = String(datos.medium?.url || url);
  if (!url.startsWith(ORIGEN_FOTOS) || !mini.startsWith(ORIGEN_FOTOS)) throw new Error("imgbb devolvió un enlace inesperado.");
  return { url, mini, ancho: Number(datos.width) || ancho, alto: Number(datos.height) || alto, color, borrar: String(datos.delete_url || "") };
}
