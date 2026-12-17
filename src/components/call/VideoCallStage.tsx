import { Maximize2, Minimize2, MonitorUp, Users } from "lucide-react";
import BarraControles, { type BarraControlesProps } from "./BarraControles";
import Marco from "./Marco";
import ParticipantTile from "./ParticipantTile";
import type { ParticipanteLlamada } from "./types";
import VistaPresentacion from "./VistaPresentacion";

type VideoCallStageProps = Omit<BarraControlesProps, "nombrePresentador"> & {
  nombreSala: string;
  /** Vista previa de lo que estoy compartiendo. */
  pantallaPropia: MediaStream | null;
  destacado: ParticipanteLlamada;
  otrosParticipantes: ParticipanteLlamada[];
  totalEnLlamada: number;
  /** Otra persona que está presentando. */
  presentador: ParticipanteLlamada | null;
  /** Nombre que anuncia el servidor, por si su tarjeta aún no ha llegado. */
  nombrePresentador: string | null;
  pinnedUid: string | null;
  esAnfitrionActual: boolean;
  onOpenAllParticipants: () => void;
  onTogglePin: (uid: string) => void;
  onMutePeer: (uid: string) => void;
  onDisableVideoPeer: (uid: string) => void;
};

export default function VideoCallStage(props: VideoCallStageProps) {
  const {
    nombreSala,
    pantallaPropia,
    destacado,
    otrosParticipantes,
    totalEnLlamada,
    presentador,
    nombrePresentador,
    pinnedUid,
    compartiendoPantalla,
    pantallaCompleta,
    onOpenAllParticipants,
  } = props;
  const hayPresentacion = compartiendoPantalla || nombrePresentador !== null;
  const participantes = [destacado, ...otrosParticipantes];
  const hayFijado = pinnedUid !== null && destacado.uid === pinnedUid && otrosParticipantes.length > 0;

  const tarjeta = (participante: ParticipanteLlamada, variante: "main" | "grid" | "strip") => (
    <ParticipantTile
      key={participante.uid}
      participante={participante}
      variante={variante}
      ocultarVideo={!participante.esLocal && participante.uid === presentador?.uid}
      estaFijado={pinnedUid === participante.uid}
      esAnfitrionActual={props.esAnfitrionActual}
      onTogglePin={props.onTogglePin}
      onMutePeer={props.onMutePeer}
      onDisableVideoPeer={props.onDisableVideoPeer}
    />
  );

  const botonVerMas = (faltantes: number) => (
    <button
      type="button"
      onClick={onOpenAllParticipants}
      aria-label={`Ver todos los participantes en llamada, ${faltantes} más`}
      className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-center transition-colors hover:bg-slate-50"
    >
      <Users aria-hidden="true" className="h-5 w-5 text-blue-600" />
      <span className="text-xs font-semibold text-slate-900">+{faltantes} participantes más</span>
    </button>
  );

  function contenido() {
    if (hayPresentacion) {
      return (
        <VistaPresentacion
          presentador={compartiendoPantalla ? null : presentador}
          nombrePresentador={nombrePresentador ?? ""}
          pantallaPropia={compartiendoPantalla ? pantallaPropia : null}
          totalEnLlamada={totalEnLlamada}
        >
          {participantes.map((participante) => tarjeta(participante, "strip"))}
        </VistaPresentacion>
      );
    }

    if (hayFijado) {
      const visibles = otrosParticipantes.length > 3 ? otrosParticipantes.slice(0, 2) : otrosParticipantes;
      const faltantes = otrosParticipantes.length - visibles.length;
      return (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 px-3 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-1 sm:px-4 lg:pb-16">
          <Marco className="min-h-0 flex-1">{tarjeta(destacado, "main")}</Marco>
          <div className="grid shrink-0 grid-cols-3 gap-2.5">
            {visibles.map((participante) => tarjeta(participante, "strip"))}
            {faltantes > 0 && botonVerMas(faltantes)}
          </div>
        </div>
      );
    }

    const visibles = participantes.length > 4 ? participantes.slice(0, 3) : participantes;
    const faltantes = participantes.length - visibles.length;
    const rejilla =
      participantes.length === 1
        ? "grid-cols-1 grid-rows-1"
        : participantes.length === 2
          ? "grid-cols-1 grid-rows-2 sm:grid-cols-2 sm:grid-rows-1"
          : "grid-cols-2 grid-rows-2";
    return (
      <div className={`grid min-h-0 flex-1 gap-2.5 px-3 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-1 sm:px-4 lg:pb-16 ${rejilla}`}>
        {visibles.map((participante) => (
          <Marco key={participante.uid}>
            {tarjeta(participante, participantes.length === 1 ? "main" : "grid")}
          </Marco>
        ))}
        {faltantes > 0 && <Marco>{botonVerMas(faltantes)}</Marco>}
      </div>
    );
  }

  return (
    <section
      aria-label="Escenario de videollamada"
      className="relative flex min-h-0 min-w-0 flex-1 flex-col rounded-2xl border border-slate-200/90 bg-slate-100"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3">
        <div className="inline-flex min-w-0 items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 px-2.5 py-1 text-[11px] font-medium text-slate-600">
          <Users aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-blue-600" />
          <span>{totalEnLlamada} en llamada</span>
          {pantallaCompleta && (
            <span className="max-w-[140px] truncate font-semibold text-slate-800">· {nombreSala}</span>
          )}
        </div>

        <button
          type="button"
          onClick={props.onTogglePantallaCompleta}
          className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 lg:hidden"
        >
          {pantallaCompleta ? (
            <Minimize2 aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Maximize2 aria-hidden="true" className="h-4 w-4" />
          )}
          {pantallaCompleta ? "Volver a vista vertical" : "Pantalla completa"}
        </button>

        <div role="status" aria-live="polite" className="hidden min-w-0 lg:block">
          {hayPresentacion && (
            <div className="inline-flex max-w-full items-center gap-2 rounded-full bg-blue-600 px-3 py-1 text-[11px] font-semibold text-white">
              <MonitorUp aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {compartiendoPantalla ? "Estás presentando" : `${nombrePresentador} está presentando`}
              </span>
              {compartiendoPantalla && (
                <button
                  type="button"
                  onClick={props.onStopScreenShare}
                  className="rounded bg-white/20 px-1.5 py-0.5 text-[10px] transition-colors hover:bg-white/30"
                >
                  Detener
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {contenido()}

      <BarraControles {...props} nombrePresentador={compartiendoPantalla ? null : nombrePresentador} />
    </section>
  );
}
