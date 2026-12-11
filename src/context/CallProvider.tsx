import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { Socket } from "socket.io-client";
import CallPipWindow from "../components/call/CallPipWindow";
import RemoteAudioTracks from "../components/call/RemoteAudioTracks";
import {
  construirParticipantesLlamada,
  seleccionarParticipanteDestacado,
  type MiembroResumenLlamada,
} from "../components/call/types";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";
import { useWebRTCCall } from "../hooks/useWebRTCCall";
import { eliminarSalaExterna } from "../lib/salasExternas";
import { desconectar } from "../services/realtime";
import {
  CallContext,
  type CallContextValue,
  type JoinRoomCallParams,
  type SyncRoomMetaParams,
} from "./call-context";

export default function CallProvider({ children }: { children: ReactNode }) {
  const { estado, perfil } = useAuth();
  const { mostrarAviso } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoomName, setActiveRoomName] = useState("");
  const [activeAnfitrionId, setActiveAnfitrionId] = useState<string | null>(null);
  const [activeMembers, setActiveMembers] = useState<MiembroResumenLlamada[]>([]);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isRoomJoined, setIsRoomJoined] = useState(false);

  const locationPathnameRef = useRef(location.pathname);
  const prevPathnameRef = useRef(location.pathname);
  useEffect(() => {
    locationPathnameRef.current = location.pathname;
  }, [location.pathname]);

  const llamada = useWebRTCCall({
    roomId: activeRoomId,
    socket,
    isRoomJoined,
    currentUid: perfil?.uid,
  });

  const {
    inCall,
    isJoining,
    isPip,
    setIsPip,
    joinCall,
    cleanupCall: rawCleanupCall,
    leaveCall: rawLeaveCall,
  } = llamada;

  const cleanupCall = useCallback(
    (emitLeave = false) => {
      rawCleanupCall(emitLeave);
      setActiveRoomId(null);
      setActiveRoomName("");
      setActiveAnfitrionId(null);
      setActiveMembers([]);
      setSocket(null);
      setIsRoomJoined(false);
    },
    [rawCleanupCall],
  );

  const leaveCall = useCallback(() => {
    const currentRoomId = activeRoomId;
    const currentSocket = socket;
    const estaEnSalaActiva =
      Boolean(currentRoomId) && locationPathnameRef.current === `/salas/${currentRoomId}`;

    rawLeaveCall();

    if (currentRoomId && !estaEnSalaActiva) {
      currentSocket?.emit("room:leave", { roomId: currentRoomId });
      desconectar();
    }

    setActiveRoomId(null);
    setActiveRoomName("");
    setActiveAnfitrionId(null);
    setActiveMembers([]);
    if (!estaEnSalaActiva) {
      setSocket(null);
      setIsRoomJoined(false);
    }
  }, [activeRoomId, rawLeaveCall, socket]);

  const joinRoomCall = useCallback(
    async (params: JoinRoomCallParams) => {
      if (activeRoomId && activeRoomId !== params.roomId && (inCall || isJoining)) {
        rawLeaveCall();
      }
      setActiveRoomId(params.roomId);
      setActiveRoomName(params.roomName);
      setActiveAnfitrionId(params.anfitrionId);
      if (params.members) {
        setActiveMembers(params.members);
      }
      setSocket(params.socket);
      setIsRoomJoined(params.isRoomJoined);

      await joinCall({
        audio: params.audio,
        video: params.video,
        roomId: params.roomId,
        socket: params.socket,
        isRoomJoined: params.isRoomJoined,
      });
    },
    [activeRoomId, inCall, isJoining, joinCall, rawLeaveCall],
  );

  const syncRoomMeta = useCallback(
    (params: SyncRoomMetaParams) => {
      if (!activeRoomId || params.roomId !== activeRoomId) return;
      if (params.roomName !== undefined) setActiveRoomName(params.roomName);
      if (params.anfitrionId !== undefined) setActiveAnfitrionId(params.anfitrionId);
      if (params.members !== undefined) setActiveMembers(params.members);
      if (params.socket !== undefined) setSocket(params.socket);
      if (params.isRoomJoined !== undefined) setIsRoomJoined(params.isRoomJoined);
    },
    [activeRoomId],
  );

  const expandCall = useCallback(() => {
    setIsPip(false);
    if (activeRoomId && locationPathnameRef.current !== `/salas/${activeRoomId}`) {
      navigate(`/salas/${activeRoomId}`);
    }
  }, [activeRoomId, navigate, setIsPip]);

  // Activar PiP automáticamente solo cuando el usuario sale de la sala hacia otra ruta.
  useEffect(() => {
    const prevPathname = prevPathnameRef.current;
    prevPathnameRef.current = location.pathname;

    if (!inCall || !activeRoomId) return;
    const roomPath = `/salas/${activeRoomId}`;
    const salioDeLaSala = prevPathname === roomPath && location.pathname !== roomPath;
    if (salioDeLaSala && !isPip) {
      setIsPip(true);
    }
  }, [activeRoomId, inCall, isPip, location.pathname, setIsPip]);

  // Cerrar la llamada y liberar hardware si el usuario cierra sesión.
  useEffect(() => {
    if (estado === "sin-sesion" && (inCall || isJoining || activeRoomId !== null)) {
      cleanupCall(true);
      desconectar();
    }
  }, [activeRoomId, cleanupCall, estado, inCall, isJoining]);

  // Escuchar expulsión o eliminación de la sala mientras el usuario navega fuera de SalaPage.
  useEffect(() => {
    if (!socket || !activeRoomId || !inCall) return;
    const estaEnLaSala = location.pathname === `/salas/${activeRoomId}`;
    if (estaEnLaSala) return;

    const onKicked = (datos: { roomId: string; message?: string }) => {
      if (datos.roomId !== activeRoomId) return;
      cleanupCall(false);
      eliminarSalaExterna(activeRoomId);
      desconectar();
      mostrarAviso(datos.message || "Has sido expulsado de la sala por el anfitrión.", "info");
    };

    const onDeleted = (datos: { roomId: string; message?: string }) => {
      if (datos.roomId !== activeRoomId) return;
      cleanupCall(false);
      eliminarSalaExterna(activeRoomId);
      desconectar();
      mostrarAviso(datos.message || "La sala fue eliminada por el anfitrión.", "info");
    };

    socket.on("room:kicked", onKicked);
    socket.on("room:deleted", onDeleted);
    return () => {
      socket.off("room:kicked", onKicked);
      socket.off("room:deleted", onDeleted);
    };
  }, [activeRoomId, cleanupCall, inCall, location.pathname, mostrarAviso, socket]);

  const miembrosPorUid = useMemo(
    () => new Map(activeMembers.map((m) => [m.uid, m])),
    [activeMembers],
  );

  const uidPerfil = perfil?.uid;
  const esAnfitrionActual = Boolean(
    activeAnfitrionId && uidPerfil && activeAnfitrionId === uidPerfil,
  );
  const nombreLocal =
    `${perfil?.nombres ?? ""} ${perfil?.apellidos ?? ""}`.trim() ||
    perfil?.username ||
    uidPerfil ||
    "Tú";

  const { participanteLocal, participantesRemotos, participantes } = useMemo(
    () =>
      construirParticipantesLlamada({
        uidLocal: uidPerfil,
        nombreLocal,
        usernameLocal: perfil?.username ?? "",
        avatarLocal: perfil?.avatar ?? null,
        esAnfitrionLocal: esAnfitrionActual,
        anfitrionId: activeAnfitrionId,
        audioEnabled: llamada.audioEnabled,
        videoEnabled: llamada.videoEnabled,
        localStream: llamada.localStream,
        remotePeers: llamada.remotePeers,
        miembrosPorUid,
      }),
    [
      activeAnfitrionId,
      esAnfitrionActual,
      llamada.audioEnabled,
      llamada.localStream,
      llamada.remotePeers,
      llamada.videoEnabled,
      miembrosPorUid,
      nombreLocal,
      perfil?.avatar,
      perfil?.username,
      uidPerfil,
    ],
  );

  const participanteDestacado = useMemo(
    () =>
      seleccionarParticipanteDestacado({
        pinnedUid: llamada.pinnedUid,
        participantes,
        participantesRemotos,
        participanteLocal,
      }),
    [llamada.pinnedUid, participanteLocal, participantes, participantesRemotos],
  );

  const estaEnSalaActiva = Boolean(activeRoomId && location.pathname === `/salas/${activeRoomId}`);
  const mostrarPipGlobal = inCall && (isPip || !estaEnSalaActiva);

  const value: CallContextValue = useMemo(
    () => ({
      activeRoomId,
      activeRoomName,
      inCall: llamada.inCall,
      isJoining: llamada.isJoining,
      audioEnabled: llamada.audioEnabled,
      videoEnabled: llamada.videoEnabled,
      isSharingScreen: llamada.isSharingScreen,
      screenStream: llamada.screenStream,
      isStartingScreenShare: llamada.isStartingScreenShare,
      presenter: llamada.presenter,
      startScreenShare: llamada.startScreenShare,
      stopScreenShare: llamada.stopScreenShare,
      hasAudioTrack: llamada.hasAudioTrack,
      hasVideoTrack: llamada.hasVideoTrack,
      localStream: llamada.localStream,
      remotePeers: llamada.remotePeers,
      pinnedUid: llamada.pinnedUid,
      isPip: llamada.isPip,
      callNotice: llamada.callNotice,
      audioDevices: llamada.audioDevices,
      videoDevices: llamada.videoDevices,
      selectedAudioDeviceId: llamada.selectedAudioDeviceId,
      selectedVideoDeviceId: llamada.selectedVideoDeviceId,
      setIsPip: llamada.setIsPip,
      joinRoomCall,
      syncRoomMeta,
      leaveCall,
      cleanupCall,
      expandCall,
      toggleAudio: llamada.toggleAudio,
      toggleVideo: llamada.toggleVideo,
      selectAudioDevice: llamada.selectAudioDevice,
      selectVideoDevice: llamada.selectVideoDevice,
      togglePin: llamada.togglePin,
      mutePeer: llamada.mutePeer,
      disablePeerVideo: llamada.disablePeerVideo,
      clearNotice: llamada.clearNotice,
    }),
    [
      activeRoomId,
      activeRoomName,
      cleanupCall,
      expandCall,
      joinRoomCall,
      leaveCall,
      llamada.audioDevices,
      llamada.audioEnabled,
      llamada.callNotice,
      llamada.clearNotice,
      llamada.disablePeerVideo,
      llamada.hasAudioTrack,
      llamada.hasVideoTrack,
      llamada.inCall,
      llamada.isJoining,
      llamada.isPip,
      llamada.localStream,
      llamada.mutePeer,
      llamada.pinnedUid,
      llamada.remotePeers,
      llamada.selectAudioDevice,
      llamada.selectVideoDevice,
      llamada.selectedAudioDeviceId,
      llamada.selectedVideoDeviceId,
      llamada.setIsPip,
      llamada.toggleAudio,
      llamada.togglePin,
      llamada.toggleVideo,
      llamada.videoDevices,
      llamada.videoEnabled,
      llamada.isSharingScreen,
      llamada.screenStream,
      llamada.isStartingScreenShare,
      llamada.presenter,
      llamada.startScreenShare,
      llamada.stopScreenShare,
      syncRoomMeta,
    ],
  );

  // Avisar cuando el anfitrión cambia mi micrófono o mi cámara, aunque no esté en la sala.
  const ultimoAvisoAnfitrionRef = useRef(0);
  useEffect(() => {
    const evento = llamada.hostEvent;
    if (!evento || evento.id === ultimoAvisoAnfitrionRef.current) return;
    ultimoAvisoAnfitrionRef.current = evento.id;
    mostrarAviso(evento.mensaje, "info");
  }, [llamada.hostEvent, mostrarAviso]);

  return (
    <CallContext.Provider value={value}>
      {children}

      {inCall && <RemoteAudioTracks peers={llamada.remotePeers} />}

      {mostrarPipGlobal && (
        <CallPipWindow
          destacado={participanteDestacado}
          presentador={participantes.find((p) => p.uid === llamada.presenter?.uid) ?? null}
          compartiendoPantalla={llamada.isSharingScreen}
          pantallaPropia={llamada.screenStream}
          onStopScreenShare={() => void llamada.stopScreenShare()}
          totalEnLlamada={participantes.length}
          audioEnabled={llamada.audioEnabled}
          videoEnabled={llamada.videoEnabled}
          pinnedUid={llamada.pinnedUid}
          esAnfitrionActual={esAnfitrionActual}
          onToggleAudio={() => void llamada.toggleAudio()}
          onToggleVideo={() => void llamada.toggleVideo()}
          onExpand={expandCall}
          onLeaveCall={leaveCall}
          onTogglePin={llamada.togglePin}
          onMutePeer={llamada.mutePeer}
          onDisableVideoPeer={llamada.disablePeerVideo}
          onUnsupportedExternalPip={() =>
            mostrarAviso(
              "El navegador bloqueó la ventana flotante externa. Permite las ventanas emergentes para abrirla.",
              "info",
            )
          }
        />
      )}
    </CallContext.Provider>
  );
}
