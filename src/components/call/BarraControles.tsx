import {
  Check,
  ChevronUp,
  LoaderCircle,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  PhoneOff,
  PictureInPicture2,
  Video,
  VideoOff,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MENSAJE_PANTALLA_NO_DISPONIBLE, puedeCompartirPantalla } from "../../lib/pantallaCompartida";
import { clasesDeTono } from "../../lib/tonosControl";
import BotonControl from "./BotonControl";

export type BarraControlesProps = {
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
  compartiendoPantalla: boolean;
  iniciandoPantalla: boolean;
  /** Nombre de la otra persona que está presentando, si la hay. */
  nombrePresentador: string | null;
  onStartScreenShare: () => void;
  onStopScreenShare: () => void;
  chatAbierto: boolean;
  mensajesSinLeer: number;
  onToggleChat: () => void;
  onEnterPip: () => void;
  pantallaCompleta: boolean;
  onTogglePantallaCompleta: () => void;
  onLeaveCall: () => void;
};

type SelectorProps = {
  nombre: "micrófono" | "cámara";
  encendido: boolean;
  dispositivos: MediaDeviceInfo[];
  seleccionado: string;
  abierto: boolean;
  onAbrir: () => void;
  onCerrar: () => void;
  onAlternar: () => void;
  onElegir: (deviceId: string) => Promise<void>;
};

/** Botón dividido: encender/apagar + lista de dispositivos. */
function ControlDispositivo({
  nombre,
  encendido,
  dispositivos,
  seleccionado,
  abierto,
  onAbrir,
  onCerrar,
  onAlternar,
  onElegir,
}: SelectorProps) {
  const esMicrofono = nombre === "micrófono";
  const Icono = esMicrofono ? (encendido ? Mic : MicOff) : encendido ? Video : VideoOff;
  const titulo = esMicrofono ? "Micrófono" : "Cámara";

  return (
    <div className="relative flex">
      <BotonControl
        etiqueta={`${encendido ? "Apagar" : "Prender"} ${nombre}`}
        tono={encendido ? "encendido" : "apagado"}
        forma="h-12 w-14 flex-col gap-1 rounded-xl lg:h-10 lg:w-10 lg:flex-row lg:gap-0 lg:rounded-l-xl"
        onClick={onAlternar}
      >
        <Icono aria-hidden="true" className="h-4 w-4" />
        <span className="text-[9px] leading-none lg:hidden">{titulo}</span>
      </BotonControl>
      <button
        type="button"
        onClick={onAbrir}
        aria-label={`Seleccionar ${nombre}`}
        aria-expanded={abierto}
        className={`hidden h-10 w-6 items-center justify-center rounded-r-xl border border-l-0 transition-colors lg:inline-flex ${clasesDeTono(encendido ? "normal" : "apagado")}`}
      >
        <ChevronUp aria-hidden="true" className={`h-3 w-3 transition-transform ${abierto ? "rotate-180" : ""}`} />
      </button>

      {abierto && (
        <div
          role="menu"
          aria-label={`Dispositivos de ${nombre}`}
          className="absolute bottom-full left-0 z-50 mb-2.5 w-60 max-w-[75vw] rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl"
        >
          <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">{titulo}</p>
          {dispositivos.length === 0 ? (
            <p className="px-2.5 py-1.5 text-xs text-slate-500">
              {esMicrofono ? "No hay micrófonos disponibles" : "No hay cámaras disponibles"}
            </p>
          ) : (
            dispositivos.map((dispositivo, indice) => (
              <button
                key={dispositivo.deviceId}
                type="button"
                role="menuitemradio"
                aria-checked={dispositivo.deviceId === seleccionado}
                onClick={() => {
                  void onElegir(dispositivo.deviceId);
                  onCerrar();
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
              >
                <span className="truncate">{dispositivo.label || `${titulo} ${indice + 1}`}</span>
                {dispositivo.deviceId === seleccionado && (
                  <Check aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                )}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// Dock flotante del prototipo: micrófono · cámara · pantalla · chat · PiP · pantalla completa | salir.
export default function BarraControles(props: BarraControlesProps) {
  const [selector, setSelector] = useState<"audio" | "video" | null>(null);
  const barraRef = useRef<HTMLDivElement>(null);
  const puedeCompartir = puedeCompartirPantalla();

  useEffect(() => {
    if (!selector) return;
    function cerrarAlHacerClicFuera(evento: MouseEvent) {
      if (!barraRef.current?.contains(evento.target as Node)) setSelector(null);
    }
    function cerrarConEscape(evento: KeyboardEvent) {
      if (evento.key !== "Escape") return;
      evento.stopImmediatePropagation();
      setSelector(null);
    }
    document.addEventListener("mousedown", cerrarAlHacerClicFuera);
    document.addEventListener("keydown", cerrarConEscape, true);
    return () => {
      document.removeEventListener("mousedown", cerrarAlHacerClicFuera);
      document.removeEventListener("keydown", cerrarConEscape, true);
    };
  }, [selector]);

  // Cuando no se puede compartir, el botón sigue activo para explicar el motivo al tocarlo.
  const motivoBloqueo = !puedeCompartir
    ? MENSAJE_PANTALLA_NO_DISPONIBLE
    : props.nombrePresentador
      ? `${props.nombrePresentador} está presentando. Espera a que termine para compartir tu pantalla.`
      : null;
  const [explicacion, setExplicacion] = useState<string | null>(null);

  useEffect(() => {
    if (!explicacion) return;
    const temporizador = window.setTimeout(() => setExplicacion(null), 6000);
    return () => window.clearTimeout(temporizador);
  }, [explicacion]);

  const etiquetaPantalla = props.compartiendoPantalla
    ? "Dejar de compartir pantalla"
    : props.iniciandoPantalla
      ? "Iniciando presentación…"
      : "Compartir pantalla";

  return (
    <div
      ref={barraRef}
      role="toolbar"
      aria-label="Controles de la llamada"
      className="fixed inset-x-0 bottom-0 z-40 flex w-full items-center justify-around gap-1 rounded-t-2xl border-x-0 border-b-0 border-t border-slate-200/90 bg-white/95 px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-lg shadow-slate-900/10 backdrop-blur-md lg:absolute lg:bottom-3 lg:left-1/2 lg:right-auto lg:z-20 lg:w-max lg:-translate-x-1/2 lg:justify-start lg:rounded-2xl lg:border lg:px-1.5 lg:py-1.5 sm:gap-1.5 sm:px-2"
    >
      {explicacion && motivoBloqueo && (
        <p
          role="status"
          className="absolute bottom-full left-1/2 z-50 mb-2.5 w-[min(18rem,80vw)] -translate-x-1/2 rounded-xl bg-slate-900 px-3 py-2 text-center text-xs font-medium text-white shadow-lg"
        >
          {motivoBloqueo}
        </p>
      )}

      <ControlDispositivo
        nombre="micrófono"
        encendido={props.audioEnabled}
        dispositivos={props.audioDevices}
        seleccionado={props.selectedAudioDeviceId}
        abierto={selector === "audio"}
        onAbrir={() => setSelector((actual) => (actual === "audio" ? null : "audio"))}
        onCerrar={() => setSelector(null)}
        onAlternar={props.onToggleAudio}
        onElegir={props.selectAudioDevice}
      />
      <ControlDispositivo
        nombre="cámara"
        encendido={props.videoEnabled}
        dispositivos={props.videoDevices}
        seleccionado={props.selectedVideoDeviceId}
        abierto={selector === "video"}
        onAbrir={() => setSelector((actual) => (actual === "video" ? null : "video"))}
        onCerrar={() => setSelector(null)}
        onAlternar={props.onToggleVideo}
        onElegir={props.selectVideoDevice}
      />

      <BotonControl
        etiqueta={motivoBloqueo && !props.compartiendoPantalla ? "No puedes compartir pantalla ahora" : etiquetaPantalla}
        tono={props.compartiendoPantalla ? "compartiendo" : motivoBloqueo ? "noDisponible" : "normal"}
        forma="h-12 w-14 flex-col gap-1 rounded-xl lg:h-10 lg:w-10 lg:flex-row lg:gap-0"
        aria-disabled={Boolean(motivoBloqueo) && !props.compartiendoPantalla}
        aria-busy={props.iniciandoPantalla || undefined}
        onClick={() => {
          if (props.compartiendoPantalla) props.onStopScreenShare();
          else if (motivoBloqueo) setExplicacion(motivoBloqueo);
          else props.onStartScreenShare();
        }}
      >
        {props.iniciandoPantalla ? (
          <LoaderCircle aria-hidden="true" className="h-4 w-4 motion-safe:animate-spin" />
        ) : (
          <MonitorUp aria-hidden="true" className="h-4 w-4" />
        )}
        <span className="text-[9px] leading-none lg:hidden">Compartir</span>
      </BotonControl>

      <BotonControl
        etiqueta={props.chatAbierto ? "Cerrar chat" : "Abrir chat"}
        tono={props.chatAbierto ? "abierto" : "normal"}
        forma="h-12 w-14 flex-col gap-1 rounded-xl lg:h-10 lg:w-10 lg:flex-row lg:gap-0"
        aria-expanded={props.chatAbierto}
        onClick={props.onToggleChat}
      >
        <MessageSquare aria-hidden="true" className="h-4 w-4" />
        {!props.chatAbierto && props.mensajesSinLeer > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {props.mensajesSinLeer > 9 ? "9+" : props.mensajesSinLeer}
            <span className="sr-only"> mensajes sin leer</span>
          </span>
        )}
        <span className="text-[9px] leading-none lg:hidden">Chat</span>
      </BotonControl>

      <div className="hidden lg:inline-flex">
        <BotonControl etiqueta="Ventana flotante (PiP)" tono="encendido" onClick={props.onEnterPip}>
          <PictureInPicture2 aria-hidden="true" className="h-4 w-4" />
        </BotonControl>
      </div>

      <div className="hidden lg:inline-flex">
        <BotonControl
          etiqueta={props.pantallaCompleta ? "Salir de pantalla completa" : "Pantalla completa"}
          tono={props.pantallaCompleta ? "oscuro" : "normal"}
          onClick={props.onTogglePantallaCompleta}
        >
          {props.pantallaCompleta ? (
            <Minimize2 aria-hidden="true" className="h-4 w-4" />
          ) : (
            <Maximize2 aria-hidden="true" className="h-4 w-4" />
          )}
        </BotonControl>
      </div>

      <span aria-hidden="true" className="mx-0.5 hidden h-5 w-px bg-slate-200 lg:inline" />

      <BotonControl
        etiqueta="Salir de la llamada"
        tono="colgar"
        forma="h-12 w-14 flex-col gap-1 rounded-xl lg:h-10 lg:w-11 lg:flex-row lg:gap-0"
        onClick={props.onLeaveCall}
      >
        <PhoneOff aria-hidden="true" className="h-4 w-4" />
        <span className="text-[9px] leading-none lg:hidden">Salir</span>
      </BotonControl>
    </div>
  );
}
