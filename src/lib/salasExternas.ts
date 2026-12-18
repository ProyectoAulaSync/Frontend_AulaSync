import {
  CLAVES_ALMACENAMIENTO,
  escribirDatoUsuario,
  leerDatoUsuario,
  obtenerUidAlmacenamientoActivo,
} from "./almacenamiento";
import type { Sala } from "../types/sala";

export type SalaExterna = Sala & {
  unirseEn: string;
};

function esRegistroSalaExterna(valor: unknown): valor is SalaExterna {
  if (!valor || typeof valor !== "object") return false;
  const sala = valor as Partial<SalaExterna>;
  return (
    typeof sala.id === "string" &&
    typeof sala.nombre === "string" &&
    typeof sala.anfitrionId === "string" &&
    typeof sala.unirseEn === "string"
  );
}

/** Obtiene las salas a las que este usuario se unió con un ID. */
export function obtenerSalasExternas(uid: string): SalaExterna[] {
  if (!uid) return [];
  try {
    const raw = leerDatoUsuario(uid, CLAVES_ALMACENAMIENTO.salasExternas);
    if (!raw) return [];
    const datos: unknown = JSON.parse(raw);
    return Array.isArray(datos) ? datos.filter(esRegistroSalaExterna) : [];
  } catch {
    return [];
  }
}

/** Guarda una sala externa para el usuario indicado si aún no existe. */
export function guardarSalaExterna(uid: string, sala: Sala): void {
  if (!uid) return;
  const existentes = obtenerSalasExternas(uid);
  if (existentes.some((existente) => existente.id === sala.id)) return;

  const nueva: SalaExterna = {
    ...sala,
    unirseEn: new Date().toISOString(),
  };
  escribirDatoUsuario(uid, CLAVES_ALMACENAMIENTO.salasExternas, JSON.stringify([...existentes, nueva]));
}

/** Elimina una sala externa del usuario indicado o del usuario autenticado actual. */
export function eliminarSalaExterna(salaId: string, uid = obtenerUidAlmacenamientoActivo()): void {
  if (!uid) return;
  const existentes = obtenerSalasExternas(uid);
  escribirDatoUsuario(
    uid,
    CLAVES_ALMACENAMIENTO.salasExternas,
    JSON.stringify(existentes.filter((sala) => sala.id !== salaId)),
  );
}

export function esSalaExterna(salaId: string, uid = obtenerUidAlmacenamientoActivo()): boolean {
  return uid ? obtenerSalasExternas(uid).some((sala) => sala.id === salaId) : false;
}
