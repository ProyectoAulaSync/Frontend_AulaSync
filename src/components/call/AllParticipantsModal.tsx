import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import ModalBase from "../ModalBase";
import ParticipantTile from "./ParticipantTile";
import type { ParticipanteLlamada } from "./types";

type AllParticipantsModalProps = {
  abierto: boolean;
  participantes: ParticipanteLlamada[];
  pinnedUid: string | null;
  esAnfitrionActual: boolean;
  onCerrar: () => void;
  onTogglePin: (uid: string) => void;
  onMutePeer: (uid: string) => void;
  onUnmutePeer?: (uid: string) => void;
  onDisableVideoPeer: (uid: string) => void;
  onEnableVideoPeer?: (uid: string) => void;
};

export default function AllParticipantsModal({
  abierto,
  participantes,
  pinnedUid,
  esAnfitrionActual,
  onCerrar,
  onTogglePin,
  onMutePeer,
  onUnmutePeer,
  onDisableVideoPeer,
  onEnableVideoPeer,
}: AllParticipantsModalProps) {
  return (
    <ModalBase
      abierto={abierto}
      titulo="Todos los participantes en llamada"
      descripcion={`${participantes.length} participantes conectados actualmente`}
      ancho="max-w-3xl"
      mostrarCerrar
      onCerrar={onCerrar}
    >
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
        {participantes.map((participante) => {
          const micActivo = participante.audio && !participante.silenciadoPorAnfitrion;
          const camActiva = participante.video && !participante.camaraDesactivadaPorAnfitrion;
          return (
            <div
              key={participante.uid}
              className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <ParticipantTile
                participante={participante}
                variante="modal"
                estaFijado={pinnedUid === participante.uid}
                esAnfitrionActual={esAnfitrionActual}
                onTogglePin={onTogglePin}
                onMutePeer={onMutePeer}
                onUnmutePeer={onUnmutePeer}
                onDisableVideoPeer={onDisableVideoPeer}
                onEnableVideoPeer={onEnableVideoPeer}
              />
              <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
                <span className="truncate font-medium text-slate-900">
                  {participante.esLocal ? `${participante.nombre} (Tú)` : participante.nombre}
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    aria-label={micActivo ? "Micrófono encendido" : "Micrófono apagado"}
                    className={micActivo ? "text-slate-600" : "text-red-600"}
                  >
                    {micActivo ? (
                      <Mic aria-hidden="true" className="h-3.5 w-3.5" />
                    ) : (
                      <MicOff aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <span
                    aria-label={camActiva ? "Cámara encendida" : "Cámara apagada"}
                    className={camActiva ? "text-slate-600" : "text-red-600"}
                  >
                    {camActiva ? (
                      <Video aria-hidden="true" className="h-3.5 w-3.5" />
                    ) : (
                      <VideoOff aria-hidden="true" className="h-3.5 w-3.5" />
                    )}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </ModalBase>
  );
}
