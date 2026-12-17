import type { ReactNode } from "react";
import PantallaRemota from "./PantallaRemota";
import type { ParticipanteLlamada } from "./types";

type Props = {
  /** Quien presenta, cuando es otra persona. null si presentas tú. */
  presentador: ParticipanteLlamada | null;
  nombrePresentador: string;
  /** Mi pantalla, cuando presento yo. */
  pantallaPropia: MediaStream | null;
  totalEnLlamada: number;
  /** Tarjetas de los participantes. */
  children: ReactNode;
};

// Modo presentación del prototipo: lienzo principal + tira de participantes
// (al lado en computador, debajo en celular).
export default function VistaPresentacion({
  presentador,
  nombrePresentador,
  pantallaPropia,
  totalEnLlamada,
  children,
}: Props) {
  const columnasParticipantes = totalEnLlamada >= 2 ? "grid-cols-2" : "grid-cols-1";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 px-3 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-1 sm:px-4 lg:flex-row lg:pb-16 [@media(max-width:1023px)_and_(max-height:450px)]:flex-row">
      <div className="order-0 shrink-0 rounded-xl border border-slate-200 bg-white p-3 lg:hidden [@media(max-width:1023px)_and_(max-height:450px)]:w-40">
        <span
          role="status"
          aria-live="polite"
          className="inline-flex min-h-7 items-center rounded-full bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700"
        >
          Presentando
        </span>
        <h2 className="mt-2 text-base font-semibold text-slate-900">Pantalla compartida</h2>
        <p className="mt-1 text-sm text-slate-600">
          {presentador
            ? `Estás viendo la pantalla de ${nombrePresentador}.`
            : "Estás compartiendo tu pantalla."}
        </p>
      </div>

      <div className="relative order-1 min-h-0 min-w-0 flex-1 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 lg:order-none lg:overflow-visible lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 [@media(max-width:1023px)_and_(max-height:450px)]:order-none">
        {/* Posición absoluta: la resolución del video no debe estirar el lienzo. */}
        <div className="absolute inset-1.5 lg:inset-0">
          {presentador ? (
            <PantallaRemota key={presentador.uid} stream={presentador.stream} nombre={nombrePresentador} />
          ) : (
            <PantallaRemota stream={pantallaPropia} />
          )}
        </div>
      </div>

      <div className="order-2 flex min-h-0 shrink-0 flex-col gap-2 lg:order-none lg:w-44 [@media(max-width:1023px)_and_(max-height:450px)]:w-36">
        <div className="flex shrink-0 items-center justify-between gap-2 px-1 text-xs font-semibold text-slate-700 lg:hidden">
          <span>Participantes</span>
          <span>{totalEnLlamada} {totalEnLlamada === 1 ? "participante" : "participantes"}</span>
        </div>

        <div
          role="group"
          aria-label="Participantes en la llamada"
          className={`grid min-h-0 min-w-0 shrink-0 gap-2 overflow-x-hidden [&>*]:min-w-0 [&>*]:w-full ${columnasParticipantes} lg:w-44 lg:flex lg:flex-col lg:overflow-y-auto lg:[&>*]:w-full [@media(max-width:1023px)_and_(max-height:450px)]:w-44 [@media(max-width:1023px)_and_(max-height:450px)]:overflow-y-auto [@media(max-width:1023px)_and_(max-height:450px)]:overflow-x-hidden [@media(max-width:1023px)_and_(max-height:450px)]:[&>*]:w-full`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
