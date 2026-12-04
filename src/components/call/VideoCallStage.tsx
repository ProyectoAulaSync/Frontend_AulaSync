import {
  Check,
  ChevronUp,
  Mic,
  MicOff,
  PhoneOff,
  PictureInPicture2,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  audioDevices: MediaDeviceInfo[];
  videoDevices: MediaDeviceInfo[];
  selectedAudioDeviceId: string;
  selectedVideoDeviceId: string;
  selectAudioDevice: (deviceId: string) => Promise<void>;
  selectVideoDevice: (deviceId: string) => Promise<void>;
  onToggleAudio: () => void;
  onToggleVideo: () => void;
  onEnterPip: () => void;
  onLeaveCall: () => void;
  onOpenAllParticipants: () => void;
  onTogglePin: (uid: string) => void;
  onMutePeer: (uid: string) => void;
  onUnmutePeer?: (uid: string) => void;
  onDisableVideoPeer: (uid: string) => void;
  onEnableVideoPeer?: (uid: string) => void;
};

export default function VideoCallStage({
  destacado,
  otrosParticipantes,
  totalEnLlamada,
  pinnedUid,
  esAnfitrionActual,
  audioEnabled,
  videoEnabled,
  audioDevices,
  videoDevices,
  selectedAudioDeviceId,
  selectedVideoDeviceId,
  selectAudioDevice,
  selectVideoDevice,
  onToggleAudio,
  onToggleVideo,
  onEnterPip,
  onLeaveCall,
  onOpenAllParticipants,
  onTogglePin,
  onMutePeer,
  onUnmutePeer,
  onDisableVideoPeer,
  onEnableVideoPeer,
}: VideoCallStageProps) {
  const [selectorAbierto, setSelectorAbierto] = useState<"audio" | "video" | null>(null);
  const selectorAudioRef = useRef<HTMLDivElement>(null);
  const selectorVideoRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!selectorAbierto) return;

    function cerrarAlHacerClickFuera(event: MouseEvent) {
      const target = event.target as Node;
      if (
        selectorAudioRef.current?.contains(target) ||
        selectorVideoRef.current?.contains(target)
      ) {
        return;
      }
      setSelectorAbierto(null);
    }

    function cerrarConEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSelectorAbierto(null);
      }
    }

    document.addEventListener("mousedown", cerrarAlHacerClickFuera);
    document.addEventListener("keydown", cerrarConEscape);
    return () => {
      document.removeEventListener("mousedown", cerrarAlHacerClickFuera);
      document.removeEventListener("keydown", cerrarConEscape);
    };
  }, [selectorAbierto]);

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
          onUnmutePeer={onUnmutePeer}
          onDisableVideoPeer={onDisableVideoPeer}
          onEnableVideoPeer={onEnableVideoPeer}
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
              onUnmutePeer={onUnmutePeer}
              onDisableVideoPeer={onDisableVideoPeer}
              onEnableVideoPeer={onEnableVideoPeer}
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
          <div className="relative flex" ref={selectorAudioRef}>
            <button
              type="button"
              onClick={onToggleAudio}
              aria-pressed={audioEnabled}
              aria-label={audioEnabled ? "Silenciar micrófono" : "Activar micrófono"}
              className={`inline-flex h-10 items-center gap-2 rounded-l-xl border border-r-0 px-3.5 text-sm font-medium transition-colors ${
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
              onClick={() =>
                setSelectorAbierto((abierto) => (abierto === "audio" ? null : "audio"))
              }
              aria-label="Seleccionar micrófono"
              aria-expanded={selectorAbierto === "audio"}
              className={`inline-flex h-10 items-center justify-center rounded-r-xl border px-2 transition-colors ${
                audioEnabled
                  ? "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200"
                  : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
              }`}
            >
              <ChevronUp aria-hidden="true" className="h-4 w-4" />
            </button>
            {selectorAbierto === "audio" && (
              <div
                role="menu"
                aria-label="Dispositivos de micrófono"
                className="absolute bottom-full left-0 z-30 mb-2 w-max min-w-[240px] max-w-[300px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
              >
                {audioDevices.filter((device) => device.kind === "audioinput").length > 0 ? (
                  audioDevices
                    .filter((device) => device.kind === "audioinput")
                    .map((device, index) => {
                      const seleccionado = device.deviceId === selectedAudioDeviceId;
                      return (
                        <button
                          key={device.deviceId}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            void selectAudioDevice(device.deviceId);
                            setSelectorAbierto(null);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-800 transition-colors hover:bg-slate-50"
                        >
                          <span className="truncate">
                            {device.label || `Micrófono ${index + 1}`}
                          </span>
                          {seleccionado && (
                            <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-600" />
                          )}
                        </button>
                      );
                    })
                ) : (
                  <p className="px-3 py-2 text-sm text-slate-500">No hay micrófonos disponibles</p>
                )}
              </div>
            )}
          </div>

          <div className="relative flex" ref={selectorVideoRef}>
            <button
              type="button"
              onClick={onToggleVideo}
              aria-pressed={videoEnabled}
              aria-label={videoEnabled ? "Apagar cámara" : "Encender cámara"}
              className={`inline-flex h-10 items-center gap-2 rounded-l-xl border border-r-0 px-3.5 text-sm font-medium transition-colors ${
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
              onClick={() =>
                setSelectorAbierto((abierto) => (abierto === "video" ? null : "video"))
              }
              aria-label="Seleccionar cámara"
              aria-expanded={selectorAbierto === "video"}
              className={`inline-flex h-10 items-center justify-center rounded-r-xl border px-2 transition-colors ${
                videoEnabled
                  ? "border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200"
                  : "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
              }`}
            >
              <ChevronUp aria-hidden="true" className="h-4 w-4" />
            </button>
            {selectorAbierto === "video" && (
              <div
                role="menu"
                aria-label="Dispositivos de cámara"
                className="absolute bottom-full left-0 z-30 mb-2 w-max min-w-[240px] max-w-[300px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
              >
                {videoDevices.filter((device) => device.kind === "videoinput").length > 0 ? (
                  videoDevices
                    .filter((device) => device.kind === "videoinput")
                    .map((device, index) => {
                      const seleccionado = device.deviceId === selectedVideoDeviceId;
                      return (
                        <button
                          key={device.deviceId}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            void selectVideoDevice(device.deviceId);
                            setSelectorAbierto(null);
                          }}
                          className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm text-slate-800 transition-colors hover:bg-slate-50"
                        >
                          <span className="truncate">
                            {device.label || `Cámara ${index + 1}`}
                          </span>
                          {seleccionado && (
                            <Check aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-600" />
                          )}
                        </button>
                      );
                    })
                ) : (
                  <p className="px-3 py-2 text-sm text-slate-500">No hay cámaras disponibles</p>
                )}
              </div>
            )}
          </div>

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
