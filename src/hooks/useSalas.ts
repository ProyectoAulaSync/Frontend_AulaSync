import { useCallback, useEffect, useState } from "react";
import { listarSalas, type Sala } from "../services/salas";

type EstadoSalas =
  | { uid: string; tipo: "cargando" }
  | { uid: string; tipo: "error"; error: unknown }
  | { uid: string; tipo: "listo"; salas: Sala[] };

// Estados lógicos del Panel (cargando, error, vacío = listo sin salas, éxito = listo con salas).
export function useSalas(uid: string) {
  const [estado, setEstado] = useState<EstadoSalas>({ uid, tipo: "cargando" });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (!uid) return;
    const controlador = new AbortController();
    listarSalas(controlador.signal)
      .then((salas) => setEstado({ uid, tipo: "listo", salas }))
      .catch((error: unknown) => {
        if (!controlador.signal.aborted) setEstado({ uid, tipo: "error", error });
      });
    return () => controlador.abort();
  }, [intento, uid]);

  const reintentar = useCallback(() => {
    setEstado({ uid, tipo: "cargando" });
    setIntento((i) => i + 1);
  }, [uid]);

  const eliminarSalaLocalmente = useCallback((salaId: string) => {
    setEstado((actual) =>
      actual.uid === uid && actual.tipo === "listo"
        ? { ...actual, salas: actual.salas.filter((sala) => sala.id !== salaId) }
        : actual,
    );
  }, [uid]);

  const actualizarSalaLocalmente = useCallback((salaId: string, nombre: string) => {
    setEstado((actual) =>
      actual.uid === uid && actual.tipo === "listo"
        ? {
            ...actual,
            salas: actual.salas.map((sala) =>
              sala.id === salaId ? { ...sala, nombre } : sala,
            ),
          }
        : actual,
    );
  }, [uid]);

  const estadoVisible: EstadoSalas =
    estado.uid === uid ? estado : { uid, tipo: "cargando" };

  return { estado: estadoVisible, reintentar, eliminarSalaLocalmente, actualizarSalaLocalmente };
}
