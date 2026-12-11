export const MENSAJE_PANTALLA_NO_DISPONIBLE =
  "Tu navegador no permite compartir pantalla. Para presentar, entra desde un computador con Chrome, Edge o Firefox.";

/** Los navegadores de celular y tableta no permiten capturar la pantalla, aunque algunos expongan la función. */
export function puedeCompartirPantalla(): boolean {
  if (typeof navigator.mediaDevices?.getDisplayMedia !== "function") return false;
  const esMovil = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  // iPadOS se presenta como Mac, pero con pantalla táctil.
  const esIPad = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
  return !esMovil && !esIPad;
}
