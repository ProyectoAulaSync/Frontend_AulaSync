import type { ReactNode } from "react";
import PantallaRemota from "./PantallaRemota";
import type { ParticipanteLlamada } from "./types";

type Props = {
  /** Quien presenta, cuando es otra persona. null si presentas tú. */
  presentador: ParticipanteLlamada | null;
  nombrePresentador: string;
  /** Mi pantalla, cuando presento yo. */
  pantallaPropia: MediaStream | null;
  estasSolo: boolean;
  /** Tarjetas de los participantes. */
  children: ReactNode;
};

// Modo presentación del prototipo: lienzo principal + tira de participantes
// (al lado en computador, debajo en celular).
export default function VistaPresentacion({
  presentador,
  nombrePresentador,
  pantallaPropia,
  estasSolo,
  children,
}: Props) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 px-3 pb-16 pt-1 sm:flex-row sm:px-4">
      <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 shadow-md">
        {/* Posición absoluta: la resolución del video no debe estirar el lienzo. */}
        <div className="absolute inset-0">
          {presentador ? (
            <PantallaRemota key={presentador.uid} stream={presentador.stream} nombre={nombrePresentador} />
          ) : (
            <PantallaRemota stream={pantallaPropia} />
          )}
        </div>
        {!presentador && estasSolo && (
          <p className="absolute left-1/2 top-2 w-max max-w-[calc(100%-1rem)] -translate-x-1/2 rounded-full bg-slate-900/85 px-3 py-1 text-center text-xs text-white">
            Aún no hay nadie más en la llamada. Verán tu pantalla cuando entren.
          </p>
        )}
      </div>

      <div
        aria-label="Participantes en la llamada"
        className="flex shrink-0 gap-2 overflow-x-auto sm:w-44 sm:flex-col sm:overflow-y-auto sm:overflow-x-hidden [&>*]:w-36 [&>*]:shrink-0 sm:[&>*]:w-full"
      >
        {children}
      </div>
    </div>
  );
}
