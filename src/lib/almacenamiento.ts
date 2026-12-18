const CLAVES = {
  prefijoAplicacion: "aulasync:",
  preferenciaMenu: "aulasync:menu-contraido",
  salasExternas: "salas-externas",
  materia: "materia:",
} as const;

type SufijoUsuario =
  | typeof CLAVES.salasExternas
  | `${typeof CLAVES.materia}${string}`;

let uidActivo: string | null = null;
let almacenamientoInicializado = false;

function prefijoUsuario(uid: string): string {
  return `${CLAVES.prefijoAplicacion}${uid}:`;
}

function obtenerAlmacenes(): Storage[] {
  try {
    return [window.localStorage, window.sessionStorage];
  } catch {
    return [];
  }
}

function limpiarClavesAplicacion(conservarPrefijoUsuario: string | null): void {
  const almacenes = obtenerAlmacenes();
  const almacenLocal = almacenes[0];
  for (const almacen of almacenes) {
    try {
      const claves = Array.from({ length: almacen.length }, (_, indice) => almacen.key(indice))
        .filter((clave): clave is string => clave !== null && clave.startsWith(CLAVES.prefijoAplicacion));

      for (const clave of claves) {
        const esPreferenciaMenu = almacen === almacenLocal && clave === CLAVES.preferenciaMenu;
        if (esPreferenciaMenu || (conservarPrefijoUsuario && clave.startsWith(conservarPrefijoUsuario))) {
          continue;
        }
        almacen.removeItem(clave);
      }
    } catch {
      continue;
    }
  }
}

/** Alinea el almacenamiento al usuario autenticado y purga claves heredadas/ajenas. */
export function sincronizarAlmacenamientoUsuario(uid: string | null): void {
  if (!almacenamientoInicializado) {
    limpiarClavesAplicacion(uid ? prefijoUsuario(uid) : null);
    almacenamientoInicializado = true;
  } else if (uidActivo !== uid) {
    limpiarClavesAplicacion(null);
  }
  uidActivo = uid;
}

/** Elimina los datos de usuario de la app, conservando únicamente preferencias visuales. */
export function limpiarDatosUsuario(): void {
  limpiarClavesAplicacion(null);
  uidActivo = null;
  almacenamientoInicializado = true;
}

export function obtenerUidAlmacenamientoActivo(): string | null {
  return uidActivo;
}

export function leerDatoUsuario(uid: string, sufijo: SufijoUsuario): string | null {
  if (!uid) return null;
  try {
    return window.localStorage.getItem(`${prefijoUsuario(uid)}${sufijo}`);
  } catch {
    return null;
  }
}

export function escribirDatoUsuario(
  uid: string,
  sufijo: SufijoUsuario,
  valor: string | null,
): void {
  if (!uid) return;
  try {
    const clave = `${prefijoUsuario(uid)}${sufijo}`;
    if (valor === null) {
      window.localStorage.removeItem(clave);
    } else {
      window.localStorage.setItem(clave, valor);
    }
  } catch {
    return;
  }
}

export function leerPreferenciaMenuContraido(): boolean {
  try {
    return window.localStorage.getItem(CLAVES.preferenciaMenu) === "1";
  } catch {
    return false;
  }
}

export function guardarPreferenciaMenuContraido(contraido: boolean): void {
  try {
    window.localStorage.setItem(CLAVES.preferenciaMenu, contraido ? "1" : "0");
  } catch {
    return;
  }
}

export const CLAVES_ALMACENAMIENTO = {
  salasExternas: CLAVES.salasExternas,
  prefijoMateria: CLAVES.materia,
} as const;
