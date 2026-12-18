import {
  ExternalLink,
  Maximize2,
  Mic,
  MicOff,
  PhoneOff,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import BotonControl from "./BotonControl";
import PantallaRemota from "./PantallaRemota";
import ParticipantTile from "./ParticipantTile";
import type { ParticipanteLlamada } from "./types";

type DocumentPictureInPictureApi = {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  window?: Window | null;
};

type WindowWithDocumentPip = Window & {
  documentPictureInPicture?: DocumentPictureInPictureApi;
};

type CallPipWindowProps = {
  destacado: ParticipanteLlamada;
  presentador: ParticipanteLlamada | null;
  compartiendoPantalla: boolean;
  pantallaPropia: MediaStream | null;
  onStopScreenShare: () => void;
  totalEnLlamada: number;
  audioEnabled: boolean;
  videoEnabled: boolean;
  pinnedUid: string | null;
  esAnfitrionActual: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onExpand: () => void;
  onLeaveCall: () => void;
  onTogglePin: (uid: string) => void;
  onMutePeer: (uid: string) => void;
  onDisableVideoPeer: (uid: string) => void;
  onUnsupportedExternalPip?: () => void;
};

const VIEWPORT_MARGIN = 8;

function clampPosition(x: number, y: number, width: number, height: number) {
  const maxX = Math.max(VIEWPORT_MARGIN, window.innerWidth - width - VIEWPORT_MARGIN);
  const maxY = Math.max(VIEWPORT_MARGIN, window.innerHeight - height - VIEWPORT_MARGIN);
  return {
    x: Math.min(Math.max(VIEWPORT_MARGIN, x), maxX),
    y: Math.min(Math.max(VIEWPORT_MARGIN, y), maxY),
  };
}

function copyStylesToDocument(sourceDoc: Document, targetDoc: Document) {
  const headNodes = sourceDoc.head.querySelectorAll('link[rel="stylesheet"], style');
  for (const node of Array.from(headNodes)) {
    targetDoc.head.appendChild(node.cloneNode(true));
  }
}

export default function CallPipWindow({
  destacado,
  presentador,
  compartiendoPantalla,
  pantallaPropia,
  onStopScreenShare,
  totalEnLlamada,
  audioEnabled,
  videoEnabled,
  pinnedUid,
  esAnfitrionActual,
  onToggleAudio,
  onToggleVideo,
  onExpand,
  onLeaveCall,
  onTogglePin,
  onMutePeer,
  onDisableVideoPeer,
  onUnsupportedExternalPip,
}: CallPipWindowProps) {
  const asideRef = useRef<HTMLElement>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    width: number;
    height: number;
  } | null>(null);

  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const docPipWindowRef = useRef<Window | null>(null);
  const [docPipContainer, setDocPipContainer] = useState<HTMLElement | null>(null);

  const closeDocPipWindow = useCallback(() => {
    const pipWin = docPipWindowRef.current;
    docPipWindowRef.current = null;
    setDocPipContainer(null);
    if (pipWin && !pipWin.closed) {
      pipWin.close();
    }
  }, []);

  useEffect(() => {
    return () => {
      closeDocPipWindow();
    };
  }, [closeDocPipWindow]);

  // Mantener el PiP dentro de los límites visibles si cambia el tamaño de la ventana.
  useEffect(() => {
    if (!position) return;
    const handleResize = () => {
      const el = asideRef.current;
      const width = el?.offsetWidth ?? 320;
      const height = el?.offsetHeight ?? 240;
      setPosition((prev) => (prev ? clampPosition(prev.x, prev.y, width, height) : null));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [position]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    if ((event.target as HTMLElement).closest("button")) return;

    const el = asideRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: rect.left,
      originY: rect.top,
      width: rect.width,
      height: rect.height,
    };
    setPosition({ x: rect.left, y: rect.top });
    setIsDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const nextX = drag.originX + (event.clientX - drag.startX);
    const nextY = drag.originY + (event.clientY - drag.startY);
    setPosition(clampPosition(nextX, nextY, drag.width, drag.height));
  };

  const handlePointerUpOrCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragStateRef.current = null;
    setIsDragging(false);
  };

  const mountExternalPipWindow = useCallback((pipWin: Window) => {
    docPipWindowRef.current = pipWin;
    pipWin.document.title = "AulaSync — Videollamada";
    pipWin.document.head.innerHTML = "";
    pipWin.document.body.innerHTML = "";
    copyStylesToDocument(document, pipWin.document);
    pipWin.document.body.className = "m-0 bg-white overflow-hidden select-none";

    const container = pipWin.document.createElement("div");
    container.id = "aulasync-doc-pip-root";
    container.className = "flex h-screen w-screen flex-col bg-white";
    pipWin.document.body.appendChild(container);

    const handleClosed = () => {
      if (docPipWindowRef.current === pipWin) {
        docPipWindowRef.current = null;
        setDocPipContainer(null);
      }
    };
    pipWin.addEventListener("pagehide", handleClosed);
    pipWin.addEventListener("beforeunload", handleClosed);

    setDocPipContainer(container);
  }, []);

  const handleOpenExternalPip = () => {
    if (docPipWindowRef.current && !docPipWindowRef.current.closed) {
      docPipWindowRef.current.focus();
      return;
    }

    const docPip = (window as WindowWithDocumentPip).documentPictureInPicture;
    if ("documentPictureInPicture" in window && docPip && typeof docPip.requestWindow === "function") {
      void docPip
        .requestWindow({ width: 340, height: 280 })
        .then((pipWin) => {
          mountExternalPipWindow(pipWin);
        })
        .catch(() => {
          onUnsupportedExternalPip?.();
        });
      return;
    }

    // Fallback síncrono para Opera GX, Firefox, Safari y navegadores sin Document PiP
    const popupWin = window.open(
      "",
      "AulaSyncExternalPiP",
      "popup=yes,width=340,height=280,left=120,top=120,resizable=yes",
    );
    if (!popupWin) {
      onUnsupportedExternalPip?.();
      return;
    }
    mountExternalPipWindow(popupWin);
  };

  const renderPipContent = (isExternal: boolean) => (
    <>
      <div
        onPointerDown={isExternal ? undefined : handlePointerDown}
        onPointerMove={isExternal ? undefined : handlePointerMove}
        onPointerUp={isExternal ? undefined : handlePointerUpOrCancel}
        onPointerCancel={isExternal ? undefined : handlePointerUpOrCancel}
        className={`relative select-none ${
          isExternal
            ? "min-h-0 flex-1 overflow-hidden"
            : `touch-none ${isDragging ? "cursor-grabbing" : "cursor-grab"}`
        }`}
      >
        <div className="pointer-events-none absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
          <Users aria-hidden="true" className="h-3 w-3" />
          <span>{totalEnLlamada} en llamada</span>
        </div>

        {!isExternal && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={handleOpenExternalPip}
            title="Abrir ventana flotante externa"
            aria-label="Abrir ventana flotante externa"
            className={`absolute right-2.5 top-2.5 z-20 inline-flex items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-sm transition-colors hover:bg-white hover:text-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600 ${
              isExternal ? "h-7 w-7" : "h-11 w-11 lg:h-7 lg:w-7"
            }`}
          >
            <ExternalLink aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        )}

        {compartiendoPantalla && pantallaPropia ? (
          <div className="aspect-video w-full">
            <PantallaRemota key="pantalla-propia" stream={pantallaPropia} compacta />
          </div>
        ) : presentador ? (
          <div className="aspect-video w-full">
            <PantallaRemota key={presentador.uid} stream={presentador.stream} nombre={presentador.nombre} compacta />
          </div>
        ) : (
          <ParticipantTile
            participante={destacado}
            variante="pip"
            estaFijado={pinnedUid === destacado.uid}
            esAnfitrionActual={esAnfitrionActual}
            onTogglePin={onTogglePin}
            onMutePeer={onMutePeer}
            onDisableVideoPeer={onDisableVideoPeer}
          />
        )}

        {(presentador || compartiendoPantalla) && (
          <div className="absolute bottom-2 left-1/2 z-20 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-blue-600 px-3 py-1 text-[11px] font-semibold text-white">
            <span className="truncate">
              {compartiendoPantalla ? "Estás presentando" : `${presentador?.nombre} está presentando`}
            </span>
            {compartiendoPantalla && (
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={onStopScreenShare}
                className={
                  isExternal
                    ? "rounded bg-white/20 px-1.5 py-0.5 text-[10px] hover:bg-white/30"
                    : "min-h-11 rounded bg-white/20 px-3 text-xs hover:bg-white/30 lg:min-h-0 lg:px-1.5 lg:py-0.5 lg:text-[10px]"
                }
              >
                Detener
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-1.5 border-t border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-1.5">
          <BotonControl
            etiqueta={audioEnabled ? "Apagar micrófono" : "Prender micrófono"}
            tono={audioEnabled ? "encendido" : "apagado"}
            forma={isExternal ? "h-9 w-9 rounded-xl" : "h-11 w-11 rounded-xl lg:h-9 lg:w-9"}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onToggleAudio}
          >
            {audioEnabled ? (
              <Mic aria-hidden="true" className="h-4 w-4" />
            ) : (
              <MicOff aria-hidden="true" className="h-4 w-4" />
            )}
          </BotonControl>

          <BotonControl
            etiqueta={videoEnabled ? "Apagar cámara" : "Prender cámara"}
            tono={videoEnabled ? "encendido" : "apagado"}
            forma={isExternal ? "h-9 w-9 rounded-xl" : "h-11 w-11 rounded-xl lg:h-9 lg:w-9"}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onToggleVideo}
          >
            {videoEnabled ? (
              <Video aria-hidden="true" className="h-4 w-4" />
            ) : (
              <VideoOff aria-hidden="true" className="h-4 w-4" />
            )}
          </BotonControl>

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              if (isExternal) {
                window.focus();
                closeDocPipWindow();
              }
              onExpand();
            }}
            title={isExternal ? "Volver a la pestaña" : "Expandir vista de videollamada"}
            aria-label={isExternal ? "Volver a la pestaña" : "Expandir vista de videollamada"}
            className={`inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 hover:text-blue-600 ${
              isExternal ? "h-9 w-9" : "h-11 w-11 lg:h-9 lg:w-9"
            }`}
          >
            <Maximize2 aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            if (isExternal) {
              closeDocPipWindow();
            }
            onLeaveCall();
          }}
          aria-label="Salir de la llamada"
          className={`inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-red-700 ${
            isExternal ? "h-9" : "min-h-11 min-w-11 lg:min-h-0 lg:min-w-0 lg:h-9"
          }`}
        >
          <PhoneOff aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Salir</span>
        </button>
      </div>
    </>
  );

  if (docPipContainer) {
    return createPortal(
      <aside
        aria-label="Ventana flotante externa de videollamada"
        className="flex h-full w-full flex-col overflow-hidden bg-white"
      >
        {renderPipContent(true)}
      </aside>,
      docPipContainer,
    );
  }

  return (
    <aside
      ref={asideRef}
      aria-label="Ventana flotante de videollamada"
      style={
        position
          ? { left: `${position.x}px`, top: `${position.y}px`, right: "auto", bottom: "auto" }
          : undefined
      }
      className="fixed bottom-24 right-6 z-40 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-80"
    >
      {renderPipContent(false)}
    </aside>
  );
}
