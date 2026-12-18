import {
  CLAVES_ALMACENAMIENTO,
  escribirDatoUsuario,
  leerDatoUsuario,
} from "./almacenamiento";

export const MATERIAS = [
  "Matemáticas",
  "Cálculo",
  "Álgebra Lineal",
  "Estadística",
  "Física",
  "Química",
  "Programación",
  "Algoritmos",
  "Bases de datos",
  "Redes",
  "Inglés",
  "Otra",
] as const;

// Dato local del navegador; no se sincroniza con el backend.
export function obtenerMateria(uid: string, salaId: string): string | null {
  const materia = leerDatoUsuario(uid, `${CLAVES_ALMACENAMIENTO.prefijoMateria}${salaId}`)?.trim();
  return materia || null;
}

export function guardarMateria(uid: string, salaId: string, materia: string): void {
  const valor = materia.trim();
  escribirDatoUsuario(
    uid,
    `${CLAVES_ALMACENAMIENTO.prefijoMateria}${salaId}`,
    valor || null,
  );
}
