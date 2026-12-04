import { Mic, MicOff, Video, VideoOff } from "lucide-react";
import { useState } from "react";
import Boton from "../Boton";
import ModalBase from "../ModalBase";

type PreJoinCallModalProps = {
  abierto: boolean;
  cargando?: boolean;
  onCerrar: () => void;
  onConfirmar: (opciones: { audio: boolean; video: boolean }) => void;
};

/** Modal previo a la videollamada para elegir el estado inicial de micrófono y cámara. */
export default function PreJoinCallModal({
  abierto,
  cargando = false,
  onCerrar,
  onConfirmar,
}: PreJoinCallModalProps) {
  const [audioActivo, setAudioActivo] = useState(true);
  const [videoActivo, setVideoActivo] = useState(true);

  const manejarCerrar = () => {
    setAudioActivo(true);
    setVideoActivo(true);
    onCerrar();
  };

  const manejarConfirmar = () => {
    const opciones = { audio: audioActivo, video: videoActivo };
    setAudioActivo(true);
    setVideoActivo(true);
    onConfirmar(opciones);
  };

  return (
    <ModalBase
      abierto={abierto}
      titulo="¿Quieres unirte a la llamada?"
      descripcion="Configura tu audio y video antes de entrar."
      confirmando={cargando}
      onCerrar={manejarCerrar}
      mostrarCerrar
      ancho="max-w-md"
    >
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setAudioActivo((actual) => !actual)}
            aria-pressed={audioActivo}
            aria-label={audioActivo ? "Desactivar micrófono antes de entrar" : "Activar micrófono antes de entrar"}
            disabled={cargando}
            className={`flex flex-col items-center justify-center gap-2 rounded-xl border px-4 py-4 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 ${
              audioActivo
                ? "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100/70"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full ${
                audioActivo ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-700"
              }`}
            >
              {audioActivo ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
            </span>
            <span className="text-sm font-semibold text-slate-900">Micrófono</span>
            <span className={`text-xs font-medium ${audioActivo ? "text-blue-700" : "text-slate-500"}`}>
              {audioActivo ? "Activado" : "Desactivado"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setVideoActivo((actual) => !actual)}
            aria-pressed={videoActivo}
            aria-label={videoActivo ? "Desactivar cámara antes de entrar" : "Activar cámara antes de entrar"}
            disabled={cargando}
            className={`flex flex-col items-center justify-center gap-2 rounded-xl border px-4 py-4 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 ${
              videoActivo
                ? "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100/70"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-flex h-11 w-11 items-center justify-center rounded-full ${
                videoActivo ? "bg-blue-600 text-white" : "bg-slate-200 text-slate-700"
              }`}
            >
              {videoActivo ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            </span>
            <span className="text-sm font-semibold text-slate-900">Cámara</span>
            <span className={`text-xs font-medium ${videoActivo ? "text-blue-700" : "text-slate-500"}`}>
              {videoActivo ? "Activada" : "Desactivada"}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4">
          <Boton variante="neutral" disabled={cargando} onClick={manejarCerrar}>
            Cancelar
          </Boton>
          <Boton
            variante="primary"
            cargando={cargando}
            textoCargando="Conectando..."
            onClick={manejarConfirmar}
          >
            Unirse a la llamada
          </Boton>
        </div>
      </div>
    </ModalBase>
  );
}
