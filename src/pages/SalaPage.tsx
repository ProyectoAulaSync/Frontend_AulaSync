import { useNavigate, useParams } from "react-router-dom";
import { Fragment, useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import type { Socket } from "socket.io-client";
import {
  AlertCircle,
  ArrowLeft,
  ChevronDown,
  LogOut,
  MessageSquare,
  MessageSquareOff,
  PhoneOff,
  RotateCw,
  Send,
  Settings,
  Users,
  UserX,
  Video,
  X,
} from "lucide-react";
import Boton from "../components/Boton";
import Campo from "../components/Campo";
import Cargando from "../components/Cargando";
import IdSala from "../components/IdSala";
import BotonControl from "../components/call/BotonControl";
import ModalBase from "../components/ModalBase";
import ModalConfirmacion from "../components/ModalConfirmacion";
import MenuOpciones from "../components/MenuOpciones";
import MensajeChat from "../components/MensajeChat";
import SkeletonMensajes from "../components/SkeletonMensaje";
import AllParticipantsModal from "../components/call/AllParticipantsModal";
import PreJoinCallModal from "../components/call/PreJoinCallModal";
import VideoCallStage from "../components/call/VideoCallStage";
import {
  construirParticipantesLlamada,
  seleccionarParticipanteDestacado,
} from "../components/call/types";
import { useAuth } from "../hooks/useAuth";
import { useCall } from "../hooks/useCall";
import { usePageTitle } from "../hooks/usePageTitle";
import { useToast } from "../hooks/useToast";
import {
  claveDiaLocal,
  formatearFechaCompletaConDia,
  formatearHoraMensaje,
  formatearSeparadorFecha,
  parsearFechaMensaje,
} from "../lib/fechasChat";
import { mensajeDeErrorSala, tipoErrorSala } from "../lib/erroresSala";
import { esAnfitrion } from "../lib/salas";
import { eliminarSalaExterna } from "../lib/salasExternas";
import { obtenerMateria } from "../lib/materias";
import { validarNombreDeSala } from "../lib/validaciones";
import { ApiError, obtenerHistorialMensajes, type MensajeApi } from "../services/api";
import { desconectar, conectar } from "../services/realtime";
import {
  actualizarSala,
  eliminarSala,
  listarMiembros,
  obtenerSala,
  sacarMiembro,
  toggleSilenciarMiembro,
  type MiembroSala,
} from "../services/salas";
import type { Sala } from "../types/sala";

type MiembroSalaConEstado = MiembroSala & { silenciado: boolean };
type ParticipanteOnline = {
  uid: string;
  nombre: string;
  username: string;
  device: string;
};
type MensajeChatData = {
  id: string;
  autorId: string;
  nombre: string;
  hora: string;
  fechaMs: number | null;
  texto: string;
  tipo?: "user" | "system";
};
type ChatEstado =
  | { tipo: "cargando"; roomId: string }
  | { tipo: "activo"; roomId: string; mensajes: MensajeChatData[] }
  | { tipo: "error"; roomId: string; mensaje: string; mensajes: MensajeChatData[] };
type EstadoSala =
  | { tipo: "cargando" }
  | { tipo: "error"; id: string; noEncontrada: boolean }
  | { tipo: "lista"; id: string; sala: Sala };
type ErrorRealtime = { code?: string; roomId?: string };
type DatosSalaUnida = { roomId: string; participants: ParticipanteOnline[]; silenciados?: string[] };

function mapearMensaje(mensaje: MensajeApi): MensajeChatData {
  const fecha = parsearFechaMensaje(mensaje.createdAt);
  return {
    id: mensaje.id,
    autorId: mensaje.autorId,
    nombre: mensaje.autorNombre,
    hora: formatearHoraMensaje(fecha ?? mensaje.createdAt),
    fechaMs: fecha ? fecha.getTime() : null,
    texto: mensaje.texto,
    tipo: mensaje.tipo === "system" ? "system" : "user",
  };
}

function emitirExpulsion(socket: Socket, roomId: string, targetUid: string): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.timeout(8000).emit("room:kick", { roomId, targetUid }, (error: Error | null, respuesta: { ok: boolean; message?: string }) => {
      if (error) {
        reject(error);
      } else if (!respuesta?.ok) {
        reject(new Error(respuesta?.message || "No se pudo sacar al participante."));
      } else {
        resolve();
      }
    });
  });
}

function emitirSilencio(socket: Socket, roomId: string, targetUid: string, muted: boolean): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.timeout(8000).emit("room:mute", { roomId, targetUid, muted }, (error: Error | null, respuesta: { ok: boolean; message?: string }) => {
      if (error) {
        reject(error);
      } else if (!respuesta?.ok) {
        reject(new Error(respuesta?.message || "No se pudo cambiar el estado del participante."));
      } else {
        resolve();
      }
    });
  });
}

const CHIP = "inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11px] font-semibold";

export default function SalaPage() {
  const { perfil } = useAuth();
  return <SalaPageContenido key={perfil?.uid ?? "sin-usuario"} />;
}

function SalaPageContenido() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { perfil } = useAuth();
  const uidPerfil = perfil?.uid;
  const { mostrarAviso } = useToast();
  const [estadoSala, setEstadoSala] = useState<EstadoSala>({ tipo: "cargando" });
  const [chat, setChat] = useState<ChatEstado>({ tipo: "cargando", roomId: "" });
  const [textoMensaje, setTextoMensaje] = useState("");
  const [miembros, setMiembros] = useState<MiembroSalaConEstado[]>([]);
  const [cargandoMiembros, setCargandoMiembros] = useState(true);
  const [participantesSilenciados, setParticipantesSilenciados] = useState<Set<string>>(new Set());
  const [presenciaSala, setPresenciaSala] = useState<{ roomId: string; participantes: ParticipanteOnline[] }>({
    roomId: "",
    participantes: [],
  });
  const [salaConectadaId, setSalaConectadaId] = useState<string | null>(null);
  const [errorRealtimeSala, setErrorRealtimeSala] = useState<{ roomId: string; mensaje: string } | null>(null);
  const [mostrarParticipantes, setMostrarParticipantes] = useState(false);
  const [mostrarAjustes, setMostrarAjustes] = useState(false);
  const [mostrarConfirmacionSalida, setMostrarConfirmacionSalida] = useState(false);
  const [mostrarEdicionSala, setMostrarEdicionSala] = useState(false);
  const [nombreSalaEditada, setNombreSalaEditada] = useState("");
  const [intentoGuardarNombreSala, setIntentoGuardarNombreSala] = useState(false);
  const [guardandoNombreSala, setGuardandoNombreSala] = useState(false);
  const [mostrarConfirmacionEliminar, setMostrarConfirmacionEliminar] = useState(false);
  const [eliminandoSala, setEliminandoSala] = useState(false);
  const [miembroPorExpulsar, setMiembroPorExpulsar] = useState<MiembroSalaConEstado | null>(null);
  const [expulsandoMiembro, setExpulsandoMiembro] = useState(false);
  const [errorExpulsion, setErrorExpulsion] = useState<string | null>(null);
  const [intentoSala, setIntentoSala] = useState(0);
  const [intentoChat, setIntentoChat] = useState(0);
  const [socketActivo, setSocketActivo] = useState<Socket | null>(null);
  const [mostrarTodosEnLlamada, setMostrarTodosEnLlamada] = useState(false);
  const [mostrarPreJoinModal, setMostrarPreJoinModal] = useState(false);
  const [chatAbierto, setChatAbierto] = useState(false);
  const [mensajesVistos, setMensajesVistos] = useState(0);
  const [pantallaCompletaActiva, setPantallaCompletaActiva] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const mensajesRef = useRef<MensajeChatData[]>([]);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const menusRef = useRef<HTMLDivElement>(null);
  const idSalaCargada = estadoSala.tipo === "lista" ? estadoSala.id : null;

  usePageTitle("Sala");

  const isRoomJoinedRealtime = Boolean(idSalaCargada && presenciaSala.roomId === idSalaCargada);
  const llamada = useCall();
  const cleanupCallRef = useRef(llamada.cleanupCall);
  const activeCallRoomIdRef = useRef(llamada.activeRoomId);
  const inCallRef = useRef(llamada.inCall);
  const isJoiningRef = useRef(llamada.isJoining);
  useEffect(() => {
    cleanupCallRef.current = llamada.cleanupCall;
    activeCallRoomIdRef.current = llamada.activeRoomId;
    inCallRef.current = llamada.inCall;
    isJoiningRef.current = llamada.isJoining;
  }, [llamada.cleanupCall, llamada.activeRoomId, llamada.inCall, llamada.isJoining]);

  const salaCargadaNombre = estadoSala.tipo === "lista" ? estadoSala.sala.nombre : undefined;
  const salaCargadaAnfitrionId = estadoSala.tipo === "lista" ? (estadoSala.sala.anfitrionId ?? null) : undefined;
  const syncRoomMeta = llamada.syncRoomMeta;

  useEffect(() => {
    if (!idSalaCargada || llamada.activeRoomId !== idSalaCargada) return;
    syncRoomMeta({
      roomId: idSalaCargada,
      roomName: salaCargadaNombre,
      anfitrionId: salaCargadaAnfitrionId,
      socket: socketActivo,
      isRoomJoined: isRoomJoinedRealtime,
      members: miembros,
    });
  }, [
    idSalaCargada,
    llamada.activeRoomId,
    salaCargadaNombre,
    salaCargadaAnfitrionId,
    socketActivo,
    isRoomJoinedRealtime,
    miembros,
    syncRoomMeta,
  ]);

  const manejarAccesoDenegado = useCallback((roomId: string) => {
    cleanupCallRef.current(false);
    eliminarSalaExterna(roomId, uidPerfil);
    desconectar();
    mostrarAviso("Ya no tienes acceso a esta sala. Vuelve al panel para continuar.", "error");
    navigate("/panel");
  }, [mostrarAviso, navigate, uidPerfil]);

  const aplicarEstadoSilencio = useCallback((uid: string, silenciado: boolean) => {
    setParticipantesSilenciados((actuales) => {
      const siguiente = new Set(actuales);
      if (silenciado) siguiente.add(uid);
      else siguiente.delete(uid);
      return siguiente;
    });
    setMiembros((actuales) => actuales.map((miembro) =>
      miembro.uid === uid ? { ...miembro, silenciado, esSilenciado: silenciado } : miembro,
    ));
  }, []);

  useEffect(() => {
    if (!id) return;
    const roomId = id;

    const controlador = new AbortController();

    async function cargarSala() {
      try {
        const sala = await obtenerSala(roomId, controlador.signal);
        setEstadoSala({ tipo: "lista", id: roomId, sala });
        setCargandoMiembros(true);

        try {
          const listaMiembros = (await listarMiembros(roomId, controlador.signal))
            .map((miembro) => ({ ...miembro, silenciado: miembro.esSilenciado ?? false }));
          const anfitrionId = sala.anfitrionId;
          const anfitrionYaEsta = listaMiembros.some((miembro) => miembro.uid === anfitrionId);
          const miembrosCompletos = anfitrionId && !anfitrionYaEsta
            ? [
                ...listaMiembros,
                {
                  uid: anfitrionId,
                  nombre: anfitrionId === uidPerfil
                    ? `${perfil?.nombres ?? ""} ${perfil?.apellidos ?? ""}`.trim() || anfitrionId
                    : anfitrionId,
                  username: anfitrionId === uidPerfil ? perfil?.username ?? anfitrionId : anfitrionId,
                  esAnfitrion: true,
                  esSilenciado: false,
                  silenciado: false,
                },
              ]
            : listaMiembros;

          setMiembros(miembrosCompletos);
          setParticipantesSilenciados(
            new Set(miembrosCompletos.filter((miembro) => miembro.esSilenciado).map((miembro) => miembro.uid)),
          );
        } catch (error) {
          if (controlador.signal.aborted) return;
          if (error instanceof ApiError && error.status === 403) {
            manejarAccesoDenegado(roomId);
            return;
          }
          mostrarAviso(mensajeDeErrorSala(error), "error");
        } finally {
          if (!controlador.signal.aborted) setCargandoMiembros(false);
        }
      } catch (error) {
        if (controlador.signal.aborted) return;
        if (error instanceof ApiError && error.status === 403) {
          manejarAccesoDenegado(roomId);
          return;
        }
        setEstadoSala({
          tipo: "error",
          id: roomId,
          noEncontrada: tipoErrorSala(error) === "no-encontrada",
        });
      }
    }

    void cargarSala();
    return () => controlador.abort();
  }, [id, uidPerfil, perfil?.nombres, perfil?.apellidos, perfil?.username, intentoSala, manejarAccesoDenegado, mostrarAviso]);

  useEffect(() => {
    const cerrarMenusFuera = (evento: MouseEvent) => {
      if (menusRef.current && !menusRef.current.contains(evento.target as Node)) {
        setMostrarParticipantes(false);
        setMostrarAjustes(false);
      }
    };
    const cerrarMenusEscape = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") {
        setMostrarParticipantes(false);
        setMostrarAjustes(false);
      }
    };
    document.addEventListener("mousedown", cerrarMenusFuera);
    document.addEventListener("keydown", cerrarMenusEscape);
    return () => {
      document.removeEventListener("mousedown", cerrarMenusFuera);
      document.removeEventListener("keydown", cerrarMenusEscape);
    };
  }, []);

  useEffect(() => {
    if (estadoSala.tipo !== "lista" || !idSalaCargada) return;

    const roomId = idSalaCargada;
    const controlador = new AbortController();
    const socket = conectar(roomId);
    socketRef.current = socket;
    mensajesRef.current = [];

    const obtenerMensajesActuales = () =>
      mensajesRef.current;

    const recargarMiembros = async () => {
      try {
        const listaMiembros = (await listarMiembros(roomId, controlador.signal))
          .map((miembro) => ({ ...miembro, silenciado: miembro.esSilenciado ?? false }));
        if (controlador.signal.aborted) return;
        setMiembros(listaMiembros);
        setParticipantesSilenciados(
          new Set(listaMiembros.filter((miembro) => miembro.esSilenciado).map((miembro) => miembro.uid)),
        );
      } catch (error) {
        if (controlador.signal.aborted) return;
        if (error instanceof ApiError && error.status === 403) {
          manejarAccesoDenegado(roomId);
          return;
        }
        mostrarAviso(mensajeDeErrorSala(error), "error");
      }
    };

    const incorporarMensaje = (mensaje: MensajeApi) => {
      const nuevoMensaje = mapearMensaje(mensaje);
      setChat((anterior) => {
        const estadoAnterior = anterior.roomId === roomId
          ? anterior
          : { tipo: "cargando" as const, roomId };
        const actuales = estadoAnterior.tipo === "activo" || estadoAnterior.tipo === "error"
          ? estadoAnterior.mensajes
          : obtenerMensajesActuales();
        if (actuales.some((actual) => actual.id === nuevoMensaje.id)) return estadoAnterior;

        const actualizados = [...actuales, nuevoMensaje];
        mensajesRef.current = actualizados;
        return { tipo: "activo", roomId, mensajes: actualizados };
      });
    };

    const onSalaUnida = (datos: DatosSalaUnida) => {
      if (datos.roomId !== roomId) return;
      const participantesUnicos = new Map(datos.participants.map((participante) => [participante.uid, participante]));
      setPresenciaSala({ roomId, participantes: [...participantesUnicos.values()] });
      if (Array.isArray(datos.silenciados)) {
        setParticipantesSilenciados(new Set(datos.silenciados));
        setMiembros((actuales) => actuales.map((miembro) => ({
          ...miembro,
          silenciado: datos.silenciados?.includes(miembro.uid) ?? false,
          esSilenciado: datos.silenciados?.includes(miembro.uid) ?? false,
        })));
      }
    };
    const onUsuarioUnido = (participante: ParticipanteOnline & { roomId: string }) => {
      if (participante.roomId !== roomId) return;
      setPresenciaSala((anterior) => ({
        roomId,
        participantes: [
          ...(anterior.roomId === roomId ? anterior.participantes : [])
            .filter((actual) => actual.uid !== participante.uid),
          participante,
        ],
      }));
      void recargarMiembros();
    };
    const onUsuarioSalio = (participante: ParticipanteOnline & { roomId: string }) => {
      if (participante.roomId !== roomId) return;
      setPresenciaSala((anterior) => ({
        roomId,
        participantes: (anterior.roomId === roomId ? anterior.participantes : [])
          .filter((actual) => actual.uid !== participante.uid),
      }));
      void recargarMiembros();
    };
    const onMiembroSilenciado = (datos: { roomId: string; targetUid: string; muted: boolean }) => {
      if (datos.roomId !== roomId) return;
      aplicarEstadoSilencio(datos.targetUid, datos.muted);
    };
    const onSalaKickeada = (datos: { roomId: string }) => {
      if (datos.roomId !== roomId) return;
      manejarAccesoDenegado(roomId);
    };
    const onMensaje = (mensaje: MensajeApi) => {
      if (mensaje.roomId !== roomId) return;
      incorporarMensaje(mensaje);
    };
    const onSalaEliminada = (datos: { roomId: string }) => {
      if (datos.roomId !== roomId) return;
      cleanupCallRef.current(false);
      eliminarSalaExterna(roomId, uidPerfil);
      desconectar();
      mostrarAviso("La sala fue cerrada por el anfitrión.", "info");
      navigate("/panel");
    };
    const onErrorSala = (error: ErrorRealtime) => {
      if (error.roomId && error.roomId !== roomId) return;
      if (error.code === "FORBIDDEN") {
        manejarAccesoDenegado(roomId);
        return;
      }
      const mensaje = mensajeDeErrorSala(error);
      setErrorRealtimeSala({ roomId, mensaje });
      mostrarAviso(mensaje, "error");
    };
    const onErrorChat = (error: ErrorRealtime) => {
      if (error.roomId && error.roomId !== roomId) return;
      if (error.code === "USER_MUTED" && uidPerfil) {
        aplicarEstadoSilencio(uidPerfil, true);
      }
      if (error.code === "NOT_IN_ROOM") {
        manejarAccesoDenegado(roomId);
        return;
      }
      mostrarAviso(mensajeDeErrorSala(error), "error");
    };
    const onConnect = () => {
      setSalaConectadaId(roomId);
      setSocketActivo(socket);
      setErrorRealtimeSala(null);
      socket?.emit("room:join", { roomId });
    };
    const onDisconnect = () => {
      setSalaConectadaId((actual) => actual === roomId ? null : actual);
    };
    const onConnectError = (error: Error) => {
      const mensaje = mensajeDeErrorSala(error);
      setSalaConectadaId((actual) => actual === roomId ? null : actual);
      setErrorRealtimeSala({ roomId, mensaje });
      mostrarAviso(mensaje, "error");
    };

    if (socket) {
      socket.on("room:joined", onSalaUnida);
      socket.on("room:user-joined", onUsuarioUnido);
      socket.on("room:user-left", onUsuarioSalio);
      socket.on("room:member-muted", onMiembroSilenciado);
      socket.on("room:kicked", onSalaKickeada);
      socket.on("chat:message", onMensaje);
      socket.on("room:deleted", onSalaEliminada);
      socket.on("room:error", onErrorSala);
      socket.on("chat:error", onErrorChat);
      socket.on("connect", onConnect);
      socket.on("disconnect", onDisconnect);
      socket.on("connect_error", onConnectError);
      if (socket.connected) onConnect();
    } else {
      const mensaje = "No pudimos conectarte con la sala. Inténtalo de nuevo.";
      mostrarAviso(mensaje, "error");
    }

    void obtenerHistorialMensajes(roomId, controlador.signal)
      .then((historial) => {
        const mensajesHistorial = historial.map(mapearMensaje);
        setChat((anterior) => {
          const estadoAnterior = anterior.roomId === roomId
            ? anterior
            : { tipo: "cargando" as const, roomId };
          const mensajesEnTiempoReal = estadoAnterior.tipo === "activo" || estadoAnterior.tipo === "error"
            ? estadoAnterior.mensajes
            : obtenerMensajesActuales();
          const idsHistorial = new Set(mensajesHistorial.map((mensaje) => mensaje.id));
          const combinados = [
            ...mensajesHistorial,
            ...mensajesEnTiempoReal.filter((mensaje) => !idsHistorial.has(mensaje.id)),
          ];
          mensajesRef.current = combinados;
          return { tipo: "activo", roomId, mensajes: combinados };
        });
      })
      .catch((error: unknown) => {
        if (controlador.signal.aborted) return;
        if (error instanceof ApiError && error.status === 403) {
          manejarAccesoDenegado(roomId);
          return;
        }
        const mensaje = mensajeDeErrorSala(error);
        setChat((anterior) => {
          const estadoAnterior = anterior.roomId === roomId
            ? anterior
            : { tipo: "cargando" as const, roomId };
          const mensajes = estadoAnterior.tipo === "activo" || estadoAnterior.tipo === "error"
            ? estadoAnterior.mensajes
            : obtenerMensajesActuales();
          return { tipo: "error", roomId, mensaje, mensajes };
        });
      });

    return () => {
      controlador.abort();
      const mantenerLlamadaActiva =
        activeCallRoomIdRef.current === roomId && (inCallRef.current || isJoiningRef.current);

      socket?.off("room:joined", onSalaUnida);
      socket?.off("room:user-joined", onUsuarioUnido);
      socket?.off("room:user-left", onUsuarioSalio);
      socket?.off("room:member-muted", onMiembroSilenciado);
      socket?.off("room:kicked", onSalaKickeada);
      socket?.off("chat:message", onMensaje);
      socket?.off("room:deleted", onSalaEliminada);
      socket?.off("room:error", onErrorSala);
      socket?.off("chat:error", onErrorChat);
      socket?.off("connect", onConnect);
      socket?.off("disconnect", onDisconnect);
      socket?.off("connect_error", onConnectError);

      if (!mantenerLlamadaActiva) {
        socket?.emit("room:leave", { roomId });
        if (socketRef.current === socket) socketRef.current = null;
        setSocketActivo(null);
        desconectar();
      }
    };
  }, [
    estadoSala.tipo,
    idSalaCargada,
    intentoChat,
    mostrarAviso,
    navigate,
    uidPerfil,
    manejarAccesoDenegado,
    aplicarEstadoSilencio,
  ]);

  useEffect(() => {
    const contenedor = messagesContainerRef.current;
    if (contenedor) contenedor.scrollTop = contenedor.scrollHeight;
  }, [chat, chatAbierto]);

  useEffect(() => {
    if (!pantallaCompletaActiva) return;
    const salirConEscape = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setPantallaCompletaActiva(false);
    };
    window.addEventListener("keydown", salirConEscape);
    return () => window.removeEventListener("keydown", salirConEscape);
  }, [pantallaCompletaActiva]);

  const sala = estadoSala.tipo === "lista" ? estadoSala.sala : null;
  const esLaPersonaAnfitriona = Boolean(sala && uidPerfil && esAnfitrion(sala, uidPerfil));
  const estaUsuarioActualSilenciado = Boolean(uidPerfil && participantesSilenciados.has(uidPerfil));
  const participantesEnLinea = presenciaSala.roomId === idSalaCargada ? presenciaSala.participantes : [];
  const socketConectado = Boolean(idSalaCargada && salaConectadaId === idSalaCargada);
  const errorRealtime = errorRealtimeSala?.roomId === idSalaCargada ? errorRealtimeSala.mensaje : null;
  const chatActual: ChatEstado = chat.roomId === idSalaCargada
    ? chat
    : { tipo: "cargando", roomId: idSalaCargada ?? "" };
  const mensajes = chatActual.tipo === "activo" || chatActual.tipo === "error" ? chatActual.mensajes : [];
  const participantesUnicos = [...new Map(participantesEnLinea.map((participante) => [participante.uid, participante])).values()];

  function handleSend() {
    const clean = textoMensaje.trim();
    const socket = socketRef.current;
    if (
      !clean
      || !idSalaCargada
      || chatActual.tipo !== "activo"
      || !socket
      || !socket.connected
      || estaUsuarioActualSilenciado
    ) return;

    socket.emit("chat:send", { roomId: idSalaCargada, texto: clean });
    setTextoMensaje("");
    inputRef.current?.focus();
  }

  function manejarTeclaMensaje(evento: ReactKeyboardEvent<HTMLInputElement>) {
    if (evento.key !== "Enter") return;
    evento.preventDefault();
    if (!evento.shiftKey) {
      handleSend();
    }
  }

  function enviarFormulario(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    handleSend();
  }

  async function cambiarSilencio(miembro: MiembroSalaConEstado) {
    const socket = socketRef.current;
    if (!id || !socket?.connected) {
      mostrarAviso("No pudimos cambiar el permiso de escritura. Inténtalo de nuevo.", "error");
      return;
    }
    const estaSilenciado = participantesSilenciados.has(miembro.uid);
    try {
      await emitirSilencio(socket, id, miembro.uid, !estaSilenciado);
      aplicarEstadoSilencio(miembro.uid, !estaSilenciado);
      try {
        await toggleSilenciarMiembro(id, miembro.uid, !estaSilenciado);
      } catch {
        mostrarAviso("El cambio se aplicó a quienes están conectados, pero no pudimos guardarlo. Inténtalo de nuevo.", "error");
        return;
      }
      mostrarAviso(estaSilenciado ? "Se habilitó la escritura del participante." : "Se silenció al participante.");
    } catch (error) {
      mostrarAviso(mensajeDeErrorSala(error), "error");
    }
  }

  async function confirmarExpulsion() {
    const miembro = miembroPorExpulsar;
    const socket = socketRef.current;
    if (!id || !miembro) return;
    if (!socket?.connected) {
      const mensaje = "No pudimos sacar al participante de la sala. Inténtalo de nuevo.";
      setErrorExpulsion(mensaje);
      mostrarAviso(mensaje, "error");
      return;
    }
    setExpulsandoMiembro(true);
    setErrorExpulsion(null);
    try {
      await emitirExpulsion(socket, id, miembro.uid);
      setMiembros((actuales) => actuales.filter((actual) => actual.uid !== miembro.uid));
      setParticipantesSilenciados((actuales) => {
        const siguiente = new Set(actuales);
        siguiente.delete(miembro.uid);
        return siguiente;
      });
      setMiembroPorExpulsar(null);
      try {
        await sacarMiembro(id, miembro.uid);
      } catch {
        mostrarAviso("El participante fue sacado de la sala, pero no pudimos guardar el cambio. Inténtalo de nuevo.", "error");
        return;
      }
      mostrarAviso(`${miembro.nombre || miembro.username} fue sacado de la sala.`);
    } catch (error) {
      const mensaje = mensajeDeErrorSala(error);
      setErrorExpulsion(mensaje);
      mostrarAviso(mensaje, "error");
    } finally {
      setExpulsandoMiembro(false);
    }
  }

  function abrirEdicionSala() {
    if (!sala) return;
    setNombreSalaEditada(sala.nombre);
    setIntentoGuardarNombreSala(false);
    setMostrarEdicionSala(true);
  }

  async function guardarCambiosSala(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setIntentoGuardarNombreSala(true);
    if (!id || !sala || validarNombreDeSala(nombreSalaEditada)) {
      return;
    }
    setGuardandoNombreSala(true);
    try {
      const salaActualizada = await actualizarSala(id, nombreSalaEditada.trim());
      setEstadoSala({ tipo: "lista", id, sala: salaActualizada });
      setMostrarEdicionSala(false);
      mostrarAviso("Se actualizó el nombre de la sala.");
    } catch (error) {
      mostrarAviso(mensajeDeErrorSala(error), "error");
    } finally {
      setGuardandoNombreSala(false);
    }
  }

  async function borrarSala() {
    if (!id) return;
    setEliminandoSala(true);
    try {
      await eliminarSala(id);
      mostrarAviso("Se eliminó la sala.");
      navigate("/panel");
    } catch (error) {
      mostrarAviso(mensajeDeErrorSala(error), "error");
    } finally {
      setEliminandoSala(false);
    }
  }

  function salirDeSala() {
    setMostrarConfirmacionSalida(false);
    if (llamada.activeRoomId === id && (llamada.inCall || llamada.isJoining)) {
      llamada.leaveCall();
    }
    if (id) {
      socketRef.current?.emit("room:leave", { roomId: id });
    }
    desconectar();
    navigate("/panel");
  }

  if (estadoSala.tipo === "cargando" || estadoSala.id !== id) return <Cargando texto="Cargando sala..." />;

  if (estadoSala.tipo === "error") {
    return (
      <div className="mx-auto max-w-lg px-4 py-12 text-center">
        <AlertCircle aria-hidden="true" className="mx-auto mb-4 h-10 w-10 text-primary" />
        <h1 className="mb-2 text-xl font-semibold text-ink">
          {estadoSala.noEncontrada ? "No encontramos esta sala" : "No se pudo cargar la sala"}
        </h1>
        <p className="mb-6 text-sm text-text-muted">
          {estadoSala.noEncontrada ? "Es posible que haya sido eliminada." : "Comprueba tu conexión e inténtalo de nuevo."}
        </p>
        <div className="flex justify-center gap-3">
          <Boton variante="neutral" onClick={() => navigate("/panel")}>Volver al panel</Boton>
          <Boton onClick={() => {
            setEstadoSala({ tipo: "cargando" });
            setCargandoMiembros(true);
            setIntentoSala((intento) => intento + 1);
          }}>
            <RotateCw aria-hidden="true" className="mr-2 h-4 w-4" />
            Reintentar
          </Boton>
        </div>
      </div>
    );
  }

  const materia = uidPerfil ? obtenerMateria(uidPerfil, estadoSala.sala.id) : null;

  const estaEnLlamadaDeEstaSala = Boolean(
    idSalaCargada && llamada.activeRoomId === idSalaCargada && llamada.inCall,
  );
  const reconexionLlamadaPendiente = Boolean(
    idSalaCargada &&
    llamada.activeRoomId === idSalaCargada &&
    socketActivo &&
    !socketConectado,
  );
  const estaUniendoseAEstaSala = Boolean(
    idSalaCargada && llamada.activeRoomId === idSalaCargada && llamada.isJoining,
  );

  const nombreLocalLlamada = `${perfil?.nombres ?? ""} ${perfil?.apellidos ?? ""}`.trim()
    || perfil?.username
    || uidPerfil
    || "Tú";
  const miembrosPorUid = new Map(miembros.map((miembro) => [miembro.uid, miembro]));
  const {
    participanteLocal: participanteLocalLlamada,
    participantesRemotos: participantesRemotosLlamada,
    participantes: participantesEnLlamada,
  } = construirParticipantesLlamada({
    uidLocal: uidPerfil,
    nombreLocal: nombreLocalLlamada,
    usernameLocal: perfil?.username ?? "",
    avatarLocal: perfil?.avatar ?? null,
    esAnfitrionLocal: esLaPersonaAnfitriona,
    anfitrionId: estadoSala.sala.anfitrionId ?? null,
    audioEnabled: llamada.audioEnabled,
    videoEnabled: llamada.videoEnabled,
    localStream: llamada.localStream,
    remotePeers: llamada.remotePeers,
    miembrosPorUid,
  });
  const participanteDestacado = seleccionarParticipanteDestacado({
    pinnedUid: llamada.pinnedUid,
    participantes: participantesEnLlamada,
    participantesRemotos: participantesRemotosLlamada,
    participanteLocal: participanteLocalLlamada,
  });
  const otrosParticipantesLlamada = participantesEnLlamada.filter(
    (participante) => participante.uid !== participanteDestacado.uid,
  );
  const mostrarVistaDividida = estaEnLlamadaDeEstaSala && !llamada.isPip;
  const pantallaCompleta = mostrarVistaDividida && pantallaCompletaActiva;
  const presentadorLlamada = estaEnLlamadaDeEstaSala ? llamada.presenter : null;
  const participantePresentador =
    participantesRemotosLlamada.find((participante) => participante.uid === presentadorLlamada?.uid) ?? null;
  const mensajesSinLeer = chatAbierto ? 0 : Math.max(0, mensajes.length - mensajesVistos);
  function alternarParticipantes() {
    setMostrarParticipantes((visible) => !visible);
    setMostrarAjustes(false);
  }
  function alternarAjustes() {
    setMostrarAjustes((visible) => !visible);
    setMostrarParticipantes(false);
  }
  function alternarChat() {
    setMensajesVistos(mensajes.length);
    setChatAbierto((abierto) => !abierto);
  }

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-slate-50 px-0 py-0 lg:h-screen lg:px-8 lg:py-4">
      <main className={`mx-auto flex min-h-0 w-full ${mostrarVistaDividida ? "max-w-7xl" : "max-w-6xl"} flex-1 flex-col px-3 py-2 lg:px-0 lg:py-0`}>
        <header className="mb-2 flex shrink-0 flex-col items-stretch gap-2 border-b border-border-decor bg-white px-3 py-2 lg:mb-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-3 lg:border-b-0 lg:bg-transparent lg:px-0 lg:py-0">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-2 lg:flex-initial lg:gap-x-3">
            <button
              type="button"
              onClick={() => navigate("/panel")}
              aria-label="Volver a Mis salas"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink transition-colors hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 lg:hidden"
            >
              <ArrowLeft aria-hidden="true" className="h-5 w-5" />
            </button>
            <h1 className="min-w-0 flex-1 truncate text-lg font-bold text-ink sm:text-xl lg:flex-initial lg:break-words lg:text-2xl">{estadoSala.sala.nombre}</h1>
            <span
              aria-live="polite"
              className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700"
            >
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-500" />
              {participantesUnicos.length} en línea
            </span>
            <span className="hidden lg:inline-flex"><IdSala id={estadoSala.sala.id} /></span>
            {materia && <span className="hidden text-sm text-text-muted lg:inline">{materia}</span>}
          </div>

          <div ref={menusRef} className="relative flex w-full flex-wrap items-center justify-end gap-2 lg:w-auto">
            {!estaEnLlamadaDeEstaSala && (
              <Boton
                variante="primary"
                cargando={estaUniendoseAEstaSala}
                textoCargando="Conectando..."
                disabled={!socketConectado}
                aria-label="Unirse a llamada"
                onClick={() => setMostrarPreJoinModal(true)}
                icono={<Video aria-hidden="true" className="h-4 w-4" />}
              >
                <span className="sr-only lg:not-sr-only">Unirse a llamada</span>
              </Boton>
            )}

            {estaEnLlamadaDeEstaSala ? (
              <>
                <BotonControl
                  etiqueta="Usuarios"
                  ayuda="abajo"
                  forma="h-11 gap-1.5 rounded-xl px-2.5 lg:h-10"
                  tono={mostrarParticipantes ? "abierto" : "normal"}
                  aria-expanded={mostrarParticipantes}
                  aria-controls="menu-participantes"
                  onClick={alternarParticipantes}
                >
                  <Users aria-hidden="true" className="h-4 w-4" />
                  <span className="sr-only lg:not-sr-only">Usuarios</span>
                  <span className="rounded-full bg-primary-tint px-1.5 text-[11px] font-semibold text-primary">{miembros.length}</span>
                  <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                </BotonControl>
                {esLaPersonaAnfitriona && (
                  <BotonControl
                    etiqueta="Ajustes de sala"
                    ayuda="abajo"
                    forma="h-11 gap-1 rounded-xl px-2.5 lg:h-10"
                    tono={mostrarAjustes ? "abierto" : "normal"}
                    aria-expanded={mostrarAjustes}
                    aria-controls="menu-ajustes-sala"
                    onClick={alternarAjustes}
                  >
                    <Settings aria-hidden="true" className="h-4 w-4" />
                    <span className="sr-only lg:not-sr-only">Ajustes de sala</span>
                    <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
                  </BotonControl>
                )}
                <BotonControl
                  etiqueta="Salir de la sala"
                  ayuda="abajoDerecha"
                  forma="h-11 w-11 rounded-xl lg:h-10 lg:w-10"
                  onClick={() => setMostrarConfirmacionSalida(true)}
                >
                  <LogOut aria-hidden="true" className="h-4 w-4" />
                </BotonControl>
              </>
            ) : (
              <>
                <Boton
                  variante="neutral"
                  aria-expanded={mostrarParticipantes}
                  aria-controls="menu-participantes"
                  onClick={alternarParticipantes}
                  icono={<Users aria-hidden="true" className="h-4 w-4" />}
                >
                  <span className="sr-only lg:not-sr-only">Usuarios</span>
                  <span className="rounded-full bg-primary-tint px-2 py-0.5 text-xs text-primary">{miembros.length}</span>
                  <ChevronDown aria-hidden="true" className="h-4 w-4" />
                </Boton>
                {esLaPersonaAnfitriona && (
                  <Boton
                    variante="neutral"
                    aria-expanded={mostrarAjustes}
                    aria-controls="menu-ajustes-sala"
                    onClick={alternarAjustes}
                    icono={<Settings aria-hidden="true" className="h-4 w-4" />}
                  >
                    <span className="sr-only lg:not-sr-only">Ajustes de sala</span>
                    <ChevronDown aria-hidden="true" className="h-4 w-4" />
                  </Boton>
                )}
                <Boton
                  variante="neutral"
                  onClick={() => setMostrarConfirmacionSalida(true)}
                  icono={<LogOut aria-hidden="true" className="h-4 w-4" />}
                >
                  <span className="sr-only lg:not-sr-only">Salir de la sala</span>
                </Boton>
              </>
            )}

            {mostrarParticipantes && (
              <section
                id="menu-participantes"
                aria-label="Usuarios de la sala"
                className="absolute right-0 top-full z-30 mt-2 max-h-[calc(100dvh-8rem)] w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-border-decor bg-white p-4 shadow-lg lg:max-h-[70vh]"
              >
                <h2 className="mb-3 text-base font-semibold text-ink">Usuarios</h2>
                {cargandoMiembros ? (
                  <Cargando texto="Cargando usuarios…" />
                ) : miembros.length === 0 ? (
                  <p className="text-sm text-text-muted">No hay usuarios para mostrar.</p>
                ) : (
                  <ul className="space-y-3">
                    {miembros.map((miembro) => {
                      const nombre = miembro.nombre || miembro.username || miembro.uid;
                      const estaEnLinea = participantesUnicos.some((participante) => participante.uid === miembro.uid);
                      const estaSilenciado = participantesSilenciados.has(miembro.uid);
                      const puedeGestionar = esLaPersonaAnfitriona && !miembro.esAnfitrion && miembro.uid !== uidPerfil;
                      return (
                        <li key={miembro.uid} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 lg:bg-transparent lg:p-0">
                          <span
                            aria-label={estaEnLinea ? "En línea" : "Desconectado"}
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${estaEnLinea ? "bg-emerald-500" : "bg-slate-300"}`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold text-ink">{nombre}</p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-text-muted">
                              <span className="mr-0.5">{estaEnLinea ? "En línea" : "Desconectado"}</span>
                              {miembro.esAnfitrion && (
                                <span className={`${CHIP} bg-primary-tint text-primary`}>
                                  Anfitrión
                                </span>
                              )}
                              {estaSilenciado && (
                                <span className={`${CHIP} bg-amber-50 text-amber-800`}>
                                  <MessageSquareOff aria-hidden="true" className="h-3 w-3" />
                                  No puede escribir
                                </span>
                              )}
                              {estaEnLlamadaDeEstaSala
                                && (miembro.uid === uidPerfil || llamada.remotePeers.some((peer) => peer.uid === miembro.uid))
                                && (
                                  <span className={`${CHIP} bg-emerald-50 text-emerald-700`}>
                                    En llamada
                                  </span>
                                )}
                            </div>
                          </div>
                          {puedeGestionar && (
                            <MenuOpciones
                              opciones={[
                                {
                                  texto: "Sacar de la sala",
                                  icono: <UserX className="h-4 w-4" />,
                                  onClick: () => {
                                    setErrorExpulsion(null);
                                    setMiembroPorExpulsar(miembro);
                                  },
                                },
                                {
                                  texto: estaSilenciado ? "Habilitar escritura" : "Silenciar participante",
                                  icono: estaSilenciado
                                    ? <MessageSquare className="h-4 w-4" />
                                    : <MessageSquareOff className="h-4 w-4" />,
                                  onClick: () => void cambiarSilencio(miembro),
                                },
                              ]}
                            />
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {mostrarAjustes && esLaPersonaAnfitriona && (
              <section
                id="menu-ajustes-sala"
                aria-label="Ajustes de la sala"
                className="absolute right-0 top-full z-30 mt-2 w-56 rounded-xl border border-border-decor bg-white p-2 shadow-lg"
              >
                <button
                  type="button"
                  className="w-full rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-surface-alt"
                  onClick={() => {
                    setMostrarAjustes(false);
                    abrirEdicionSala();
                  }}
                >
                  Editar sala
                </button>
                <button
                  type="button"
                  className="w-full rounded-lg px-3 py-2 text-left text-sm text-ink hover:bg-surface-alt"
                  onClick={() => {
                    setMostrarAjustes(false);
                    setMostrarConfirmacionEliminar(true);
                  }}
                >
                  Eliminar sala
                </button>
              </section>
            )}
          </div>
        </header>

        <div aria-live="polite" className={llamada.callNotice ? "mb-3 shrink-0" : "sr-only"}>
          {llamada.callNotice && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-700 shadow-sm"
            >
              <div className="flex items-center gap-2">
                <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-600" />
                <span>{llamada.callNotice}</span>
              </div>
              <button
                type="button"
                onClick={llamada.clearNotice}
                aria-label="Cerrar aviso de llamada"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {reconexionLlamadaPendiente && (
          <section
            aria-labelledby="reconexion-llamada-titulo"
            aria-live="polite"
            className="mx-3 mb-2 shrink-0 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950 lg:hidden"
          >
            <p role="status" className="text-xs font-medium">
              Se interrumpió la conexión – Estamos intentando restablecer la llamada.
            </p>
            <h2 id="reconexion-llamada-titulo" className="mt-2 text-sm font-semibold">
              Reintentando conexión…
            </h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Boton
                variante="primary"
                ancho
                onClick={() => socketRef.current?.connect()}
              >
                Reconectar ahora
              </Boton>
              <Boton
                variante="neutral"
                ancho
                onClick={() => navigate("/panel")}
              >
                Volver a Mis salas
              </Boton>
            </div>
          </section>
        )}

        <div
          className={
            pantallaCompleta
              ? "fixed inset-0 z-50 flex gap-2 bg-slate-50 p-1.5"
              : mostrarVistaDividida
                ? "relative flex min-h-0 flex-1 gap-3"
                : "grid min-h-0 flex-1 grid-cols-1 gap-3 lg:gap-5"
          }
        >
          {mostrarVistaDividida && (
            <VideoCallStage
              nombreSala={estadoSala.sala.nombre}
              presentador={participantePresentador}
              nombrePresentador={
                presentadorLlamada ? (participantePresentador?.nombre ?? presentadorLlamada.nombre) : null
              }
              compartiendoPantalla={llamada.isSharingScreen}
              pantallaPropia={llamada.screenStream}
              iniciandoPantalla={llamada.isStartingScreenShare}
              onStartScreenShare={() => void llamada.startScreenShare()}
              onStopScreenShare={() => void llamada.stopScreenShare()}
              chatAbierto={chatAbierto}
              mensajesSinLeer={mensajesSinLeer}
              onToggleChat={alternarChat}
              pantallaCompleta={pantallaCompleta}
              onTogglePantallaCompleta={() => setPantallaCompletaActiva((activa) => !activa)}
              destacado={participanteDestacado}
              otrosParticipantes={otrosParticipantesLlamada}
              totalEnLlamada={participantesEnLlamada.length}
              pinnedUid={llamada.pinnedUid}
              esAnfitrionActual={esLaPersonaAnfitriona}
              audioEnabled={llamada.audioEnabled}
              videoEnabled={llamada.videoEnabled}
              audioDevices={llamada.audioDevices}
              videoDevices={llamada.videoDevices}
              selectedAudioDeviceId={llamada.selectedAudioDeviceId}
              selectedVideoDeviceId={llamada.selectedVideoDeviceId}
              selectAudioDevice={llamada.selectAudioDevice}
              selectVideoDevice={llamada.selectVideoDevice}
              onToggleAudio={() => void llamada.toggleAudio()}
              onToggleVideo={() => void llamada.toggleVideo()}
              onEnterPip={() => {
                setPantallaCompletaActiva(false);
                llamada.setIsPip(true);
              }}
              onLeaveCall={() => {
                setMostrarTodosEnLlamada(false);
                setPantallaCompletaActiva(false);
                llamada.leaveCall();
              }}
              onOpenAllParticipants={() => setMostrarTodosEnLlamada(true)}
              onTogglePin={llamada.togglePin}
              onMutePeer={llamada.mutePeer}
              onDisableVideoPeer={llamada.disablePeerVideo}
            />
          )}

          {/* En llamada el chat es un panel que se abre desde la barra: al lado en computador, encima en celular. */}
          <section
            aria-label="Chat de la sala"
            className={
              !mostrarVistaDividida
                ? "flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border-decor bg-white shadow-sm"
                : !chatAbierto
                  ? "hidden"
                  : `absolute right-2 top-2 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-30 flex w-[calc(100%-1rem)] max-w-[340px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl lg:bottom-2 ${
                      pantallaCompleta ? "" : "lg:static lg:w-[340px] lg:shrink-0 lg:shadow-sm xl:w-[370px] xl:max-w-none"
                    }`
            }
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-decor px-4 py-3 lg:px-5 lg:py-4">
              <div>
                <h2 className="font-semibold text-ink">Chat de la sala</h2>
                <p className="mt-0.5 text-sm text-text-muted">Conversación visible para todos</p>
              </div>
              {errorRealtime && (
                <p role="status" className="flex min-w-0 items-center gap-2 rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900 lg:bg-transparent lg:px-0 lg:py-0 lg:text-sm lg:text-text-muted">
                  <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                  <span>{errorRealtime}</span>
                </p>
              )}
              {mostrarVistaDividida && (
                <button
                  type="button"
                  onClick={alternarChat}
                  aria-label="Cerrar chat"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 lg:h-9 lg:w-9"
                >
                  <X aria-hidden="true" className="h-4 w-4" />
                </button>
              )}
            </div>

            <div
              ref={messagesContainerRef}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 lg:p-5"
              role="log"
              aria-live="polite"
              aria-label="Mensajes de la sala"
            >
              {chatActual.tipo === "cargando" ? (
                <SkeletonMensajes />
              ) : (
                <>
                  {chatActual.tipo === "error" && (
                    <div className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-surface-alt p-3">
                      <p className="flex items-center gap-2 text-sm text-text-muted">
                        <AlertCircle aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />
                        {chatActual.mensaje}
                      </p>
                      <button
                        type="button"
                        className="btn btn-neutral"
                        onClick={() => {
                          setChat({ tipo: "cargando", roomId: estadoSala.id });
                          setIntentoChat((intento) => intento + 1);
                        }}
                      >
                        <RotateCw aria-hidden="true" className="mr-2 h-4 w-4" />
                        Reintentar
                      </button>
                    </div>
                  )}
                  {mensajes.length === 0 ? (
                    <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center">
                      <Send aria-hidden="true" className="h-8 w-8 text-primary" />
                      <h3 className="mt-4 font-semibold text-ink">Aún no hay mensajes</h3>
                      <p className="mt-1 text-sm text-text-muted">Escribe el primero.</p>
                    </div>
                  ) : (
                    mensajes.map((mensaje, indice) => {
                      const fechaMsg = mensaje.fechaMs !== null ? new Date(mensaje.fechaMs) : null;
                      const mensajeAnterior = indice > 0 ? mensajes[indice - 1] : null;
                      const fechaAnterior =
                        mensajeAnterior && mensajeAnterior.fechaMs !== null
                          ? new Date(mensajeAnterior.fechaMs)
                          : null;
                      const cambiaDia =
                        fechaMsg !== null &&
                        (fechaAnterior === null ||
                          claveDiaLocal(fechaMsg) !== claveDiaLocal(fechaAnterior));
                      const separador = cambiaDia && fechaMsg ? formatearSeparadorFecha(fechaMsg) : null;
                      const fechaCompleta = cambiaDia && fechaMsg ? formatearFechaCompletaConDia(fechaMsg) : null;

                      return (
                        <Fragment key={mensaje.id}>
                          {separador && fechaCompleta && (
                            <div className="w-full flex justify-center my-3">
                              <div
                                tabIndex={0}
                                title={fechaCompleta}
                                className="group relative inline-flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                              >
                                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                                  {separador}
                                </span>
                                <span
                                  role="tooltip"
                                  className="pointer-events-none absolute bottom-full z-20 mb-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-medium text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                                >
                                  {fechaCompleta}
                                </span>
                              </div>
                            </div>
                          )}
                          {mensaje.tipo === "system" || mensaje.autorId === "system" ? (
                            <div className="w-full flex justify-center my-2">
                              <div className="inline-flex items-center gap-1.5 bg-blue-50 text-blue-700 border border-blue-200 text-xs font-medium px-3 py-1 rounded-full">
                                {mensaje.texto.toLowerCase().includes("finalizada") ? (
                                  <PhoneOff aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                                ) : mensaje.texto.toLowerCase().includes("iniciada") ? (
                                  <Video aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                                ) : null}
                                <span>{mensaje.texto}</span>
                                <span className="text-blue-500">{mensaje.hora}</span>
                              </div>
                            </div>
                          ) : (
                            <MensajeChat
                              texto={mensaje.texto}
                              nombre={mensaje.nombre}
                              hora={mensaje.hora}
                              esPropio={mensaje.autorId === uidPerfil}
                            />
                          )}
                        </Fragment>
                      );
                    })
                  )}
                </>
              )}
            </div>

            <div className="shrink-0 border-t border-border-decor p-3 lg:p-5">
              {estaUsuarioActualSilenciado && (
                <p role="status" aria-live="polite" className="mb-3 flex items-center gap-2 rounded-lg bg-primary-tint px-3 py-2 text-sm text-primary">
                  <MessageSquareOff aria-hidden="true" className="h-4 w-4 shrink-0" />
                  Has sido silenciado, no puedes enviar mensajes.
                </p>
              )}
              <form
                onSubmit={enviarFormulario}
                className="flex flex-col items-stretch gap-2 lg:flex-row lg:items-end [@media(max-width:1023px)_and_(max-height:450px)]:flex-row [@media(max-width:1023px)_and_(max-height:450px)]:items-end"
                aria-label="Enviar mensaje"
              >
                <div className="w-full flex-1 lg:w-auto">
                  <Campo
                    id="mensaje"
                    etiqueta="Mensaje"
                    obligatorio={false}
                    ref={inputRef}
                    value={textoMensaje}
                    onChange={(evento) => setTextoMensaje(evento.target.value)}
                    onKeyDown={manejarTeclaMensaje}
                    placeholder="Escribe un mensaje"
                    disabled={chatActual.tipo !== "activo" || !socketConectado || estaUsuarioActualSilenciado}
                    etiquetaOculta
                  />
                </div>
                <div className="w-full lg:w-auto [@media(max-width:1023px)_and_(max-height:450px)]:w-auto">
                  <Boton
                    variante="primary"
                    ancho
                    disabled={
                      chatActual.tipo !== "activo"
                      || !socketConectado
                      || estaUsuarioActualSilenciado
                      || !textoMensaje.trim()
                    }
                    type="submit"
                    icono={<Send aria-hidden="true" className="h-4 w-4" />}
                  >
                    Enviar
                  </Boton>
                </div>
              </form>
              {!estaUsuarioActualSilenciado && (
                <p className="mt-2 text-xs text-text-muted">
                  {socketConectado ? "Presiona Enter para enviar." : "Conectando con la sala..."}
                </p>
              )}
            </div>
          </section>
        </div>
      </main>

      <ModalConfirmacion
        abierto={miembroPorExpulsar !== null}
        titulo="Sacar participante de la sala"
        descripcion={`¿Quieres sacar a ${miembroPorExpulsar?.nombre || miembroPorExpulsar?.username || "este participante"} de la sala?`}
        error={errorExpulsion}
        textoConfirmar="Sacar de la sala"
        textoConfirmando="Expulsando..."
        confirmando={expulsandoMiembro}
        onCerrar={() => {
          if (!expulsandoMiembro) {
            setMiembroPorExpulsar(null);
            setErrorExpulsion(null);
          }
        }}
        onConfirmar={() => void confirmarExpulsion()}
      />

      <ModalConfirmacion
        abierto={mostrarConfirmacionSalida}
        titulo="Salir de la sala"
        descripcion="¿Estás seguro de que quieres salir de esta sala? Podrás volver a entrar mientras la sala exista."
        textoConfirmar="Salir de la sala"
        textoConfirmando="Saliendo..."
        onCerrar={() => setMostrarConfirmacionSalida(false)}
        onConfirmar={salirDeSala}
      />

      <ModalBase
        abierto={mostrarEdicionSala}
        titulo="Editar nombre de la sala"
        descripcion="Elige el nombre que verán los participantes."
        confirmando={guardandoNombreSala}
        selectorFocoInicial="[data-editar-sala-nombre]"
        onCerrar={() => setMostrarEdicionSala(false)}
      >
        <form onSubmit={guardarCambiosSala} noValidate>
          <div className="mt-5">
            <Campo
              id="nombre-sala-edicion"
              data-editar-sala-nombre
              etiqueta="Nombre de la sala"
              obligatorio
              autoComplete="off"
              value={nombreSalaEditada}
              onChange={(evento) => setNombreSalaEditada(evento.target.value)}
              error={intentoGuardarNombreSala ? validarNombreDeSala(nombreSalaEditada) : undefined}
            />
          </div>
          <div className="mt-6 flex flex-col-reverse justify-end gap-3 sm:flex-row">
            <Boton
              variante="neutral"
              onClick={() => setMostrarEdicionSala(false)}
              disabled={guardandoNombreSala}
            >
              Cancelar
            </Boton>
            <Boton type="submit" cargando={guardandoNombreSala} textoCargando="Guardando...">
              Guardar cambios
            </Boton>
          </div>
        </form>
      </ModalBase>

      <ModalConfirmacion
        abierto={mostrarConfirmacionEliminar}
        titulo="Eliminar sala"
        descripcion="La sala se cerrará para todos los participantes conectados. Esta acción no se puede deshacer."
        textoConfirmar="Eliminar sala"
        textoConfirmando="Eliminando..."
        confirmando={eliminandoSala}
        onCerrar={() => setMostrarConfirmacionEliminar(false)}
        onConfirmar={() => void borrarSala()}
      />

      <PreJoinCallModal
        abierto={mostrarPreJoinModal}
        cargando={estaUniendoseAEstaSala}
        onCerrar={() => setMostrarPreJoinModal(false)}
        onConfirmar={(opciones) => {
          setMostrarPreJoinModal(false);
          if (!socketActivo || !idSalaCargada) return;
          void llamada.joinRoomCall({
            roomId: idSalaCargada,
            roomName: estadoSala.sala.nombre,
            anfitrionId: estadoSala.sala.anfitrionId ?? null,
            socket: socketActivo,
            isRoomJoined: isRoomJoinedRealtime,
            audio: opciones.audio,
            video: opciones.video,
            members: miembros,
          });
        }}
      />

      <AllParticipantsModal
        abierto={estaEnLlamadaDeEstaSala && mostrarTodosEnLlamada}
        participantes={participantesEnLlamada}
        pinnedUid={llamada.pinnedUid}
        esAnfitrionActual={esLaPersonaAnfitriona}
        onCerrar={() => setMostrarTodosEnLlamada(false)}
        onTogglePin={llamada.togglePin}
        onMutePeer={llamada.mutePeer}
        onDisableVideoPeer={llamada.disablePeerVideo}
      />
    </div>
  );
}
