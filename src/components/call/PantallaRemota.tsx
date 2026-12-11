import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Boton from "../Boton";
import EstadoError from "../EstadoError";

type Props = {
  stream: MediaStream | null;
  /** Quien presenta. Sin nombre, es la vista previa de mi propia pantalla. */
  nombre?: string;
  compacta?: boolean;
};

const ESPERA_MAXIMA_MS = 12_000;

/** Video de una pantalla compartida, con sus estados de carga y error. */
export default function PantallaRemota({ stream, nombre, compacta = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<"cargando" | "lista" | "error">("cargando");
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    void video.play().catch(() => {});
  }, [stream, intento]);

  useEffect(() => {
    if (estado !== "cargando") return;
    const temporizador = window.setTimeout(() => setEstado("error"), ESPERA_MAXIMA_MS);
    return () => window.clearTimeout(temporizador);
  }, [estado, intento]);

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-900">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        aria-label={nombre ? `Pantalla compartida por ${nombre}` : "Vista previa de tu pantalla compartida"}
        onPlaying={() => setEstado("lista")}
        className="h-full w-full object-contain"
      />
      {estado === "cargando" && (
        <p role="status" className="absolute inset-0 flex items-center justify-center gap-2 px-4 text-center text-sm text-slate-200">
          <LoaderCircle aria-hidden="true" className="h-5 w-5 shrink-0 motion-safe:animate-spin" />
          {nombre ? `Cargando la pantalla de ${nombre}…` : "Cargando tu pantalla…"}
        </p>
      )}
      {estado === "error" && (
        <div className="absolute inset-0 flex items-center justify-center overflow-auto bg-white p-3">
          {compacta ? (
            <Boton variante="neutral" onClick={() => { setEstado("cargando"); setIntento((n) => n + 1); }}>
              Reintentar
            </Boton>
          ) : (
            <EstadoError
              titulo="No pudimos mostrar la pantalla"
              texto="Comprueba tu conexión e inténtalo de nuevo."
              onReintentar={() => { setEstado("cargando"); setIntento((n) => n + 1); }}
            />
          )}
        </div>
      )}
    </div>
  );
}
