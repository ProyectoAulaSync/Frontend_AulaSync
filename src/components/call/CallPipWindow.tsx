import { Maximize2, Mic, MicOff, PhoneOff, Users, Video, VideoOff } from "lucide-react";
import ParticipantTile from "./ParticipantTile";
import type { ParticipanteLlamada } from "./types";

type CallPipWindowProps = {
  destacado: ParticipanteLlamada;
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
};

export default function CallPipWindow({
  destacado,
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
}: CallPipWindowProps) {
  return (
    <aside
      aria-label="Ventana flotante de videollamada"
      className="fixed bottom-24 right-6 z-40 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-80"
    >
      <div className="relative">
        <div className="absolute left-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
          <Users aria-hidden="true" className="h-3 w-3" />
          <span>{totalEnLlamada} en llamada</span>
        </div>

        <ParticipantTile
          participante={destacado}
          variante="pip"
          estaFijado={pinnedUid === destacado.uid}
          esAnfitrionActual={esAnfitrionActual}
          onTogglePin={onTogglePin}
          onMutePeer={onMutePeer}
          onDisableVideoPeer={onDisableVideoPeer}
        />
      </div>

      <div className="flex items-center justify-between gap-1.5 border-t border-slate-200 bg-white px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleAudio}
            aria-pressed={audioEnabled}
            aria-label={audioEnabled ? "Silenciar micrófono" : "Activar micrófono"}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
              audioEnabled
                ? "border-slate-200 bg-slate-100 text-slate-900 hover:bg-slate-200"
                : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
            }`}
          >
            {audioEnabled ? (
              <Mic aria-hidden="true" className="h-4 w-4" />
            ) : (
              <MicOff aria-hidden="true" className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleVideo}
            aria-pressed={videoEnabled}
            aria-label={videoEnabled ? "Apagar cámara" : "Encender cámara"}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
              videoEnabled
                ? "border-slate-200 bg-slate-100 text-slate-900 hover:bg-slate-200"
                : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
            }`}
          >
            {videoEnabled ? (
              <Video aria-hidden="true" className="h-4 w-4" />
            ) : (
              <VideoOff aria-hidden="true" className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onExpand}
            aria-label="Expandir vista de videollamada"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition-colors hover:bg-slate-50 hover:text-blue-600"
          >
            <Maximize2 aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onLeaveCall}
          aria-label="Salir de la llamada"
          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-red-600 px-3 text-xs font-semibold text-white transition-colors hover:bg-red-700"
        >
          <PhoneOff aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Salir</span>
        </button>
      </div>
    </aside>
  );
}
