import {
  Mic,
  MicOff,
  PhoneOff,
  PictureInPicture2,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import ParticipantTile from "./ParticipantTile";
import type { ParticipanteLlamada } from "./types";

type VideoCallStageProps = {
  destacado: ParticipanteLlamada;
  otrosParticipantes: ParticipanteLlamada[];
  totalEnLlamada: number;
  pinnedUid: string | null;
  esAnfitrionActual: boolean;
  audioEnabled: boolean;
  videoEnabled: boolean;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onEnterPip: () => void;
  onLeaveCall: () => void;
  onOpenAllParticipants: () => void;
  onTogglePin: (uid: string) => void;
  onMutePeer: (uid: string) => void;
  onDisableVideoPeer: (uid: string) => void;
};

export default function VideoCallStage({
  destacado,
  otrosParticipantes,
  totalEnLlamada,
  pinnedUid,
  esAnfitrionActual,
  audioEnabled,
  videoEnabled,
  onToggleAudio,
  onToggleVideo,
  onEnterPip,
  onLeaveCall,
  onOpenAllParticipants,
  onTogglePin,
  onMutePeer,
  onDisableVideoPeer,
}: VideoCallStageProps) {
  const hayDesbordamiento = otrosParticipantes.length > 3;
  const visiblesEnTira = hayDesbordamiento
    ? otrosParticipantes.slice(0, 2)
    : otrosParticipantes;
  const faltantes = otrosParticipantes.length - visiblesEnTira.length;

  return (
    <section
      aria-label="Escenario de videollamada"
      className="flex min-h-[380px] min-w-0 flex-1 flex-col gap-3 lg:min-h-0"
    >
      {/* Recuadro principal (pantalla) */}
      <div className="min-h-0 flex-1">
        <ParticipantTile
          participante={destacado}
          variante="main"
          estaFijado={pinnedUid === destacado.uid}
          esAnfitrionActual={esAnfitrionActual}
          onTogglePin={onTogglePin}
          onMutePeer={onMutePeer}
          onDisableVideoPeer={onDisableVideoPeer}
        />
      </div>

      {/* Tira de participantes (máximo 3 posiciones visibles) */}
      {otrosParticipantes.length > 0 && (
        <div
          aria-label="Otros participantes en llamada"
          className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-3"
        >
          {visiblesEnTira.map((participante) => (
            <ParticipantTile
              key={participante.uid}
              participante={participante}
              variante="strip"
              estaFijado={pinnedUid === participante.uid}
              esAnfitrionActual={esAnfitrionActual}
              onTogglePin={onTogglePin}
              onMutePeer={onMutePeer}
              onDisableVideoPeer={onDisableVideoPeer}
            />
          ))}

          {faltantes > 0 && (
            <button
              type="button"
              onClick={onOpenAllParticipants}
              aria-label={`Ver todos los participantes en llamada, ${faltantes} participantes más`}
              className="flex aspect-video w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-center text-slate-900 transition-colors hover:bg-slate-50"
            >
              <Users aria-hidden="true" className="h-5 w-5 text-blue-600" />
              <span className="text-xs font-semibold text-slate-900">
                +{faltantes} participantes más
              </span>
            </button>
          )}
        </div>
      )}

      {/* Barra inferior de controles */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
        <div className="hidden items-center gap-1.5 text-xs font-medium text-slate-500 sm:flex">
          <Users aria-hidden="true" className="h-4 w-4 text-slate-500" />
          <span>{totalEnLlamada} en llamada</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleAudio}
            aria-pressed={audioEnabled}
            aria-label={audioEnabled ? "Silenciar micrófono" : "Activar micrófono"}
            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors ${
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
            <span className="hidden xl:inline">
              {audioEnabled ? "Micrófono" : "Silenciado"}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleVideo}
            aria-pressed={videoEnabled}
            aria-label={videoEnabled ? "Apagar cámara" : "Encender cámara"}
            className={`inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-sm font-medium transition-colors ${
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
            <span className="hidden xl:inline">
              {videoEnabled ? "Cámara" : "Sin cámara"}
            </span>
          </button>

          <button
            type="button"
            onClick={onEnterPip}
            aria-label="Activar vista flotante PiP"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 hover:text-blue-600"
          >
            <PictureInPicture2 aria-hidden="true" className="h-4 w-4 text-blue-600" />
            <span className="hidden sm:inline">PiP</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onLeaveCall}
          aria-label="Salir de llamada"
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-red-600 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-700"
        >
          <PhoneOff aria-hidden="true" className="h-4 w-4" />
          <span>Salir de llamada</span>
        </button>
      </div>
    </section>
  );
}
