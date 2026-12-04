import { ApiError } from "../services/api";

export type TipoErrorSala = "red" | "permisos" | "no-encontrada" | "tiempo" | "otro";

function codigoDeError(error: unknown): string {
  if (typeof error !== "object" || error === null || !("code" in error)) return "";
  return String(error.code).toUpperCase();
}

export function tipoErrorSala(error: unknown): TipoErrorSala {
  const codigo = codigoDeError(error);
  const status = error instanceof ApiError ? error.status : null;

  if (status === 404 || ["NOT_FOUND", "ROOM_NOT_FOUND"].includes(codigo)) return "no-encontrada";
  if (status === 401 || status === 403 || ["FORBIDDEN", "UNAUTHORIZED"].includes(codigo)) return "permisos";
  if (status === 0 || codigo === "TIMEOUT") return "tiempo";
  if (["NETWORK_ERROR", "ECONNRESET", "ECONNREFUSED", "ENOTFOUND"].includes(codigo)) return "red";
  if (error instanceof TypeError) return "red";

  const mensajeInterno = error instanceof Error ? error.message.toLowerCase() : "";
  if (/timed out|timeout/.test(mensajeInterno)) return "tiempo";
  if (/network|fetch|socket|xhr|offline/.test(mensajeInterno)) return "red";

  return "otro";
}

export function mensajeDeErrorSala(error: unknown): string {
  switch (tipoErrorSala(error)) {
    case "red":
      return "Revisa tu conexión e inténtalo de nuevo.";
    case "permisos":
      return "No tienes permiso para realizar esta acción. Revisa tu acceso e inténtalo de nuevo.";
    case "no-encontrada":
      return "No encontramos esta sala. Comprueba el código e inténtalo de nuevo.";
    case "tiempo":
      return "La solicitud tardó demasiado. Inténtalo de nuevo.";
    default:
      return "No pudimos completar la acción. Inténtalo de nuevo.";
  }
}
