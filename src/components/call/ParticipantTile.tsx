import { Mic, MicOff, Pin, Shield, Video, VideoOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ParticipantMenu from "./ParticipantMenu";
import { inicialesDeParticipante, type ParticipanteLlamada } from "./types";

type ParticipantTileProps = {
  participante: ParticipanteLlamada;
  variante: "main" | "grid" | "strip" | "modal" | "pip";
  /** Muestra el avatar aunque haya video (su pista está ocupada por la pantalla compartida). */
  ocultarVideo?: boolean;
  estaFijado: boolean;
  esAnfitrionActual: boolean;
  onTogglePin: (uid: string) => void;
  onMutePeer: (uid: string) => void;
  onUnmutePeer?: (uid: string) => void;
  onDisableVideoPeer: (uid: string) => void;
  onEnableVideoPeer?: (uid: string) => void;
};

export default function ParticipantTile({
  participante,
  variante,
  ocultarVideo = false,
  estaFijado,
  esAnfitrionActual,
  onTogglePin,
  onMutePeer,
  onUnmutePeer,
  onDisableVideoPeer,
  onEnableVideoPeer,
}: ParticipantTileProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoTrackRevision, setVideoTrackRevision] = useState(0);

  useEffect(() => {
    const tracks = participante.stream?.getVideoTracks() ?? [];
    if (tracks.length === 0) return;

    const handleTrackChange = () => {
      setVideoTrackRevision((rev) => rev + 1);
    };

    for (const track of tracks) {
      track.addEventListener("mute", handleTrackChange);
      track.addEventListener("unmute", handleTrackChange);
      track.addEventListener("ended", handleTrackChange);
    }

    return () => {
      for (const track of tracks) {
        track.removeEventListener("mute", handleTrackChange);
        track.removeEventListener("unmute", handleTrackChange);
        track.removeEventListener("ended", handleTrackChange);
      }
    };
  }, [participante.stream]);

  // Detección estricta: la cámara solo está activa si el estado lógico es true y la pista está 'live' (y no muted/ended).
  void videoTrackRevision;
  const tienePistaVideoViva = Boolean(
    participante.stream?.getVideoTracks().some((track) => {
      if (track.readyState !== "live") return false;
      return participante.esLocal ? true : !track.muted;
    }),
  );
  const camaraEncendida = participante.video && !participante.camaraDesactivadaPorAnfitrion;
  const mostrarVideo = !ocultarVideo && camaraEncendida && tienePistaVideoViva;
  const esGrande = variante === "main" || variante === "grid";
  const microfonoSilenciado = !participante.audio || participante.silenciadoPorAnfitrion;

  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (mostrarVideo && participante.stream) {
      if (videoEl.srcObject !== participante.stream) {
        videoEl.srcObject = participante.stream;
      }
    } else if (videoEl.srcObject !== null) {
      videoEl.srcObject = null;
    }
  }, [mostrarVideo, participante.stream]);

  const radioContenedor = esGrande ? "rounded-2xl" : variante === "pip" ? "rounded-none" : "rounded-xl";
  const claseFondo = mostrarVideo
    ? "bg-slate-900"
    : variante === "pip"
      ? "bg-slate-100"
      : "bg-slate-200 border border-slate-300";
  // "main" y "grid" llenan el marco 16:9 que define el escenario.
  const claseAltura = esGrande ? "h-full w-full" : "aspect-video w-full";

  const tamanoAvatar =
    variante === "main"
      ? "h-16 w-16 text-xl sm:h-20 sm:w-20 sm:text-2xl"
      : variante === "grid" || variante === "modal"
        ? "h-11 w-11 text-sm sm:h-14 sm:w-14 sm:text-base"
        : variante === "strip"
          ? "mb-4 h-8 w-8 text-xs"
          : "h-11 w-11 text-sm";

  const etiquetaMicrofono = participante.silenciadoPorAnfitrion
    ? "Micrófono silenciado por el anfitrión"
    : microfonoSilenciado
      ? "Micrófono apagado"
      : "Micrófono encendido";
  const etiquetaCamara = camaraEncendida ? "Cámara encendida" : "Cámara apagada";
  const etiquetaNombre = participante.esLocal ? `${participante.nombre} (Tú)` : participante.nombre;

  return (
    <div
      className={`@container relative overflow-hidden ${radioContenedor} ${claseFondo} ${claseAltura}`}
    >
      {mostrarVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          disablePictureInPicture
          disableRemotePlayback
          className={`pointer-events-none h-full w-full object-cover ${participante.esLocal ? "-scale-x-100" : ""}`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center px-3 text-center">
          <div
            aria-hidden="true"
            className={`flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-blue-700 font-heading font-semibold text-white shadow-md shadow-blue-600/20 ${tamanoAvatar}`}
          >
            {inicialesDeParticipante(participante.nombre)}
          </div>
          {esGrande && (
            <p className="mt-2 max-w-full truncate text-sm font-semibold text-slate-800 sm:mt-3">
              {etiquetaNombre}
            </p>
          )}
          {participante.camaraDesactivadaPorAnfitrion && (
            <p className="mt-1 text-xs font-medium text-slate-500">
              Cámara desactivada por el anfitrión
            </p>
          )}
        </div>
      )}

      {variante !== "pip" && (
        <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1.5">
          {estaFijado && esGrande && (
            <span
              aria-label="Cámara fijada"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-blue-600 shadow-sm"
            >
              <Pin aria-hidden="true" className="h-3.5 w-3.5" />
            </span>
          )}
          <ParticipantMenu
            participante={participante}
            estaFijado={estaFijado}
            esAnfitrionActual={esAnfitrionActual}
            onTogglePin={onTogglePin}
            onMutePeer={onMutePeer}
            onUnmutePeer={onUnmutePeer}
            onDisableVideoPeer={onDisableVideoPeer}
            onEnableVideoPeer={onEnableVideoPeer}
          />
        </div>
      )}

      {/* Etiqueta de participante: misma altura, tipografía y orden en todos los tamaños. */}
      <div className="absolute bottom-1.5 left-1.5 z-10 flex h-7 max-w-[calc(100%-0.75rem)] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 text-xs shadow-sm">
        <span className="min-w-0 truncate font-semibold text-slate-800">{etiquetaNombre}</span>
        {participante.esAnfitrion && (
          <span
            title="Anfitrión"
            className="inline-flex h-[18px] min-w-[18px] shrink-0 items-center justify-center gap-1 rounded bg-blue-600 px-1 text-[10px] font-semibold text-white"
          >
            <Shield aria-hidden="true" className="h-2.5 w-2.5" />
            <span className="sr-only @xs:not-sr-only">Anfitrión</span>
          </span>
        )}
        <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-slate-200" />
        <span role="img" aria-label={etiquetaMicrofono} title={etiquetaMicrofono} className="shrink-0">
          {microfonoSilenciado ? (
            <MicOff aria-hidden="true" className="h-3.5 w-3.5 text-rose-500" />
          ) : (
            <Mic aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
          )}
        </span>
        <span role="img" aria-label={etiquetaCamara} title={etiquetaCamara} className="shrink-0">
          {camaraEncendida ? (
            <Video aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <VideoOff aria-hidden="true" className="h-3.5 w-3.5 text-slate-400" />
          )}
        </span>
      </div>
    </div>
  );
}
