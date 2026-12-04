import { MicOff, Pin, VideoOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ParticipantMenu from "./ParticipantMenu";
import { inicialesDeParticipante, type ParticipanteLlamada } from "./types";

type ParticipantTileProps = {
  participante: ParticipanteLlamada;
  variante: "main" | "strip" | "modal" | "pip";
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
  const mostrarVideo =
    participante.video && !participante.camaraDesactivadaPorAnfitrion && tienePistaVideoViva;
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

  const radioContenedor = variante === "main" ? "rounded-2xl" : variante === "pip" ? "rounded-none" : "rounded-xl";
  const claseFondo = mostrarVideo
    ? "bg-slate-900"
    : variante === "pip"
      ? "bg-slate-100"
      : "bg-slate-100 border border-slate-200";
  const claseAltura =
    variante === "main"
      ? "h-full w-full min-h-[220px]"
      : "aspect-video w-full";

  const tamanoAvatar =
    variante === "main"
      ? "h-20 w-20 text-2xl"
      : variante === "modal"
        ? "h-14 w-14 text-base"
        : "h-11 w-11 text-sm";

  const etiquetaNombre = participante.esLocal ? `${participante.nombre} (Tú)` : participante.nombre;

  return (
    <div
      className={`relative overflow-hidden ${radioContenedor} ${claseFondo} ${claseAltura}`}
    >
      {mostrarVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`h-full w-full object-cover ${participante.esLocal ? "-scale-x-100" : ""}`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center px-3 text-center">
          <div
            aria-hidden="true"
            className={`flex shrink-0 items-center justify-center rounded-full bg-blue-600 font-heading font-semibold text-white ${tamanoAvatar}`}
          >
            {inicialesDeParticipante(participante.nombre)}
          </div>
          {variante === "main" && (
            <p className="mt-3 max-w-full truncate text-base font-semibold text-slate-900">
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
          {estaFijado && variante === "main" && (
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

      <div className="absolute bottom-2.5 left-2.5 z-10 flex max-w-[calc(100%-3rem)] flex-wrap items-center gap-1.5 rounded-xl bg-slate-900/80 px-2.5 py-1 text-xs font-medium text-white">
        <span className="truncate">{etiquetaNombre}</span>
        {participante.esAnfitrion && (
          <span className="shrink-0 rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
            Anfitrión
          </span>
        )}
        {microfonoSilenciado && (
          <MicOff
            aria-label="Micrófono silenciado"
            className="h-3.5 w-3.5 shrink-0 text-red-300"
          />
        )}
        {participante.silenciadoPorAnfitrion && (
          <span className="text-[10px] text-slate-200">
            Silenciado por el anfitrión
          </span>
        )}
        {!mostrarVideo && (
          <VideoOff
            aria-label="Cámara apagada"
            className="h-3.5 w-3.5 shrink-0 text-slate-300"
          />
        )}
      </div>
    </div>
  );
}
