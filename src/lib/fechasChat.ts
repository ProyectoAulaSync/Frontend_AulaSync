const DIAS_SEMANA = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
] as const;

const MESES_ES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

const MS_POR_DIA = 86_400_000;

/** Convierte distintos formatos de fecha/timestamp de la API o Firestore a Date local válido. */
export function parsearFechaMensaje(valor: unknown): Date | null {
  let fecha: Date | null = null;

  if (valor instanceof Date) {
    fecha = valor;
  } else if (typeof valor === "string" || typeof valor === "number") {
    fecha = new Date(valor);
  } else if (valor && typeof valor === "object") {
    const timestamp = valor as {
      _seconds?: unknown;
      seconds?: unknown;
      toDate?: () => Date;
    };
    if (typeof timestamp.toDate === "function") {
      fecha = timestamp.toDate();
    } else {
      const segundos = timestamp._seconds ?? timestamp.seconds;
      if (typeof segundos === "number" && Number.isFinite(segundos)) {
        fecha = new Date(segundos * 1000);
      }
    }
  }

  if (!fecha || Number.isNaN(fecha.getTime())) return null;
  return fecha;
}

/** Formatea una fecha como HH:mm en hora local. */
export function formatearHoraMensaje(valor: unknown): string {
  const fecha = parsearFechaMensaje(valor);
  if (!fecha) return "--:--";
  const horas = fecha.getHours().toString().padStart(2, "0");
  const minutos = fecha.getMinutes().toString().padStart(2, "0");
  return `${horas}:${minutos}`;
}

/** Devuelve una clave estable por día calendario local (YYYY-M-D). */
export function claveDiaLocal(fecha: Date): string {
  return `${fecha.getFullYear()}-${fecha.getMonth()}-${fecha.getDate()}`;
}

/** Formatea la etiqueta del separador de fecha en español según la cercanía al día actual. */
export function formatearSeparadorFecha(fecha: Date, referencia: Date = new Date()): string {
  const inicioMensaje = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  const inicioHoy = new Date(referencia.getFullYear(), referencia.getMonth(), referencia.getDate());
  const diferenciaDias = Math.round((inicioHoy.getTime() - inicioMensaje.getTime()) / MS_POR_DIA);

  if (diferenciaDias === 0) return "Hoy";
  if (diferenciaDias === 1) return "Ayer";
  if (diferenciaDias >= 2 && diferenciaDias <= 6) {
    return DIAS_SEMANA[fecha.getDay()];
  }

  return `${fecha.getDate()} de ${MESES_ES[fecha.getMonth()]} de ${fecha.getFullYear()}`;
}

/** Formatea la fecha completa en español con día de la semana (ej. "Jueves, 3 de diciembre de 2026"). */
export function formatearFechaCompletaConDia(fecha: Date): string {
  return `${DIAS_SEMANA[fecha.getDay()]}, ${fecha.getDate()} de ${MESES_ES[fecha.getMonth()]} de ${fecha.getFullYear()}`;
}
