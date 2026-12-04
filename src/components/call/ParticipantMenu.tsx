import { Mic, MicOff, MoreVertical, Pin, PinOff, Video, VideoOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ParticipanteLlamada } from "./types";

type ParticipantMenuProps = {
  participante: ParticipanteLlamada;
  estaFijado: boolean;
  esAnfitrionActual: boolean;
  onTogglePin: (uid: string) => void;
  onMutePeer: (uid: string) => void;
  onUnmutePeer?: (uid: string) => void;
  onDisableVideoPeer: (uid: string) => void;
  onEnableVideoPeer?: (uid: string) => void;
};

export default function ParticipantMenu({
  participante,
  estaFijado,
  esAnfitrionActual,
  onTogglePin,
  onMutePeer,
  onUnmutePeer,
  onDisableVideoPeer,
  onEnableVideoPeer,
}: ParticipantMenuProps) {
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState<{ top: number; left: number } | null>(null);
  const botonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const cerrar = useCallback((devolverFoco = false) => {
    setAbierto(false);
    setPosicion(null);
    if (devolverFoco) {
      botonRef.current?.focus();
    }
  }, []);

  const alternar = useCallback(
    (evento: React.MouseEvent<HTMLButtonElement>) => {
      evento.stopPropagation();
      if (abierto) {
        cerrar();
        return;
      }
      const rect = botonRef.current?.getBoundingClientRect();
      if (rect) {
        const anchoMenu = 224;
        const margen = 8;
        const left = Math.max(
          margen,
          Math.min(rect.right - anchoMenu, window.innerWidth - anchoMenu - margen),
        );
        const top = Math.min(rect.bottom + 6, window.innerHeight - 160);
        setPosicion({ top, left });
      }
      setAbierto(true);
    },
    [abierto, cerrar],
  );

  useEffect(() => {
    if (!abierto) return;

    function manejarClickFuera(evento: MouseEvent) {
      const target = evento.target as Node;
      if (
        botonRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      cerrar(false);
    }

    function manejarTecla(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        evento.preventDefault();
        evento.stopPropagation();
        cerrar(true);
      }
    }

    document.addEventListener("mousedown", manejarClickFuera);
    document.addEventListener("keydown", manejarTecla);
    return () => {
      document.removeEventListener("mousedown", manejarClickFuera);
      document.removeEventListener("keydown", manejarTecla);
    };
  }, [abierto, cerrar]);

  const mostrarModeracionAnfitrion = esAnfitrionActual && !participante.esLocal;

  return (
    <>
      <button
        ref={botonRef}
        type="button"
        onClick={alternar}
        aria-expanded={abierto}
        aria-haspopup="menu"
        aria-label={`Opciones de ${participante.nombre}`}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-sm transition-colors hover:bg-white hover:text-slate-900"
      >
        <MoreVertical aria-hidden="true" className="h-4 w-4" />
      </button>

      {abierto &&
        posicion &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={`Acciones para ${participante.nombre}`}
            style={{ top: `${posicion.top}px`, left: `${posicion.left}px` }}
            className="fixed z-[110] w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onTogglePin(participante.uid);
                cerrar(true);
              }}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50"
            >
              {estaFijado ? (
                <>
                  <PinOff aria-hidden="true" className="h-4 w-4 text-blue-600" />
                  <span>Desfijar cámara</span>
                </>
              ) : (
                <>
                  <Pin aria-hidden="true" className="h-4 w-4 text-blue-600" />
                  <span>Fijar cámara</span>
                </>
              )}
            </button>

            {mostrarModeracionAnfitrion && (
              <>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (participante.silenciadoPorAnfitrion) {
                      onUnmutePeer?.(participante.uid);
                    } else {
                      onMutePeer(participante.uid);
                    }
                    cerrar(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50"
                >
                  {participante.silenciadoPorAnfitrion ? (
                    <>
                      <Mic aria-hidden="true" className="h-4 w-4 text-blue-600" />
                      <span>Habilitar micrófono</span>
                    </>
                  ) : (
                    <>
                      <MicOff aria-hidden="true" className="h-4 w-4 text-slate-600" />
                      <span>Silenciar micrófono</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    if (participante.camaraDesactivadaPorAnfitrion) {
                      onEnableVideoPeer?.(participante.uid);
                    } else {
                      onDisableVideoPeer(participante.uid);
                    }
                    cerrar(true);
                  }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50"
                >
                  {participante.camaraDesactivadaPorAnfitrion ? (
                    <>
                      <Video aria-hidden="true" className="h-4 w-4 text-blue-600" />
                      <span>Habilitar cámara</span>
                    </>
                  ) : (
                    <>
                      <VideoOff aria-hidden="true" className="h-4 w-4 text-slate-600" />
                      <span>Apagar cámara</span>
                    </>
                  )}
                </button>
              </>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
