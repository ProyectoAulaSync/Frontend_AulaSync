import type { ReactNode } from "react";
import PantallaRemota from "./PantallaRemota";
import type { ParticipanteLlamada } from "./types";

type Props = {
  /** Quien presenta, cuando es otra persona. null si presentas tú. */
  presentador: ParticipanteLlamada | null;
  nombrePresentador: string;
  /** Mi pantalla, cuando presento yo. */
  pantallaPropia: MediaStream | null;
  /** Tarjetas de los participantes. */
  children: ReactNode;
};

// Modo presentación del prototipo: lienzo principal + tira de participantes
// (al lado en computador, debajo en celular).
export default function VistaPresentacion({
  presentador,
  nombrePresentador,
  pantallaPropia,
  children,
}: Props) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 px-3 pb-16 pt-1 sm:flex-row sm:px-4">
      <div className="relative min-h-0 min-w-0 flex-1">
        {/* Posición absoluta: la resolución del video no debe estirar el lienzo. */}
        <div className="absolute inset-0">
          {presentador ? (
            <PantallaRemota key={presentador.uid} stream={presentador.stream} nombre={nombrePresentador} />
          ) : (
            <PantallaRemota stream={pantallaPropia} />
          )}
        </div>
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
