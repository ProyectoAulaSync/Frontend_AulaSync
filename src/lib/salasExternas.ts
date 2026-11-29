import type { Sala } from "../types/sala";

const SALAS_EXTERNAS_KEY = "aulasync:salas-externas";

export type SalaExterna = Sala & {
  unirseEn: string; // ISO timestamp de cuando se unió
};

/**
 * Obtiene la lista de salas externas (a las que el usuario se unió con un ID).
 * No incluye las salas que el usuario creó (esas vienen del backend).
 */
export function obtenerSalasExternas(): SalaExterna[] {
  try {
    const raw = window.localStorage.getItem(SALAS_EXTERNAS_KEY);
    if (!raw) return [];
    const datos = JSON.parse(raw);
    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

/**
 * Guarda una sala en la lista de salas externas si aún no existe.
 */
export function guardarSalaExterna(sala: Sala): void {
  try {
    const existentes = obtenerSalasExternas();
    const yaExiste = existentes.some((s) => s.id === sala.id);
    if (yaExiste) return;

    const nueva: SalaExterna = {
      ...sala,
      unirseEn: new Date().toISOString(),
    };
    window.localStorage.setItem(SALAS_EXTERNAS_KEY, JSON.stringify([...existentes, nueva]));
  } catch {
    // Silencioso: si no se puede guardar, el usuario puede unirse de nuevo con el ID
  }
}

/**
 * Elimina una sala de la lista de salas externas.
 */
export function eliminarSalaExterna(salaId: string): void {
  try {
    const existentes = obtenerSalasExternas();
    window.localStorage.setItem(
      SALAS_EXTERNAS_KEY,
      JSON.stringify(existentes.filter((s) => s.id !== salaId))
    );
  } catch {
    // Silencioso
  }
}

/**
 * Verifica si una sala es externa (se unió con ID, no la creó el usuario).
 */
export function esSalaExterna(salaId: string): boolean {
  try {
    const existentes = obtenerSalasExternas();
    return existentes.some((s) => s.id === salaId);
  } catch {
    return false;
  }
}
