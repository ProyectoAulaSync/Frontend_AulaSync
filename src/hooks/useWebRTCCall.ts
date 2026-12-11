import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { MENSAJE_PANTALLA_NO_DISPONIBLE, puedeCompartirPantalla } from "../lib/pantallaCompartida";
import { obtenerServidoresIce } from "../services/api";

export type CallPeer = {
  uid: string;
  nombre: string;
  username: string;
  avatar: string | null;
  audio: boolean;
  video: boolean;
  stream: MediaStream | null;
  locallyMutedByHost: boolean;
  locallyVideoDisabledByHost: boolean;
};

type CallPeerPayload = {
  roomId?: string;
  uid: string;
  nombre?: string;
  username?: string;
  avatar?: string | null;
  audio?: boolean;
  video?: boolean;
};

export type Presenter = { uid: string; nombre: string };

type ScreenAck = { ok?: boolean; code?: string };

type CallJoinAck = {
  ok?: boolean;
  roomId?: string;
  peers?: CallPeerPayload[];
  presenting?: Presenter | null;
  code?: string;
  message?: string;
};

export type JoinCallOptions = {
  audio: boolean;
  video: boolean;
  roomId?: string;
  socket?: Socket;
  isRoomJoined?: boolean;
};

type UseWebRTCCallParams = {
  roomId: string | null;
  socket: Socket | null;
  isRoomJoined: boolean;
  currentUid: string | undefined;
};

const FALLBACK_ICE_SERVERS: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];

function stopMediaStream(stream: MediaStream | null) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    track.stop();
  }
}

/** Se pide la cámara en 16:9 para que llene las tarjetas sin recortes. */
function restriccionVideo(deviceId: string): MediaTrackConstraints {
  return {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
  };
}

function getTransceiverByKind(
  pc: RTCPeerConnection,
  kind: "audio" | "video",
): RTCRtpTransceiver | undefined {
  return pc.getTransceivers().find((t) => t.receiver.track?.kind === kind);
}

function emitirInicioPantalla(socket: Socket, roomId: string): Promise<ScreenAck> {
  return new Promise((resolve) => {
    const limite = window.setTimeout(() => resolve({ ok: false }), 8_000);
    socket.emit("screen:start", { roomId }, (respuesta?: ScreenAck) => {
      window.clearTimeout(limite);
      resolve(respuesta ?? { ok: false });
    });
  });
}

export function useWebRTCCall({
  roomId,
  socket,
  isRoomJoined,
  currentUid,
}: UseWebRTCCallParams) {
  const [inCall, setInCall] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(false);
  const [hasAudioTrack, setHasAudioTrack] = useState(false);
  const [hasVideoTrack, setHasVideoTrack] = useState(false);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remotePeers, setRemotePeers] = useState<CallPeer[]>([]);
  const [pinnedUid, setPinnedUid] = useState<string | null>(null);
  const [isPip, setIsPip] = useState(false);
  const [callNotice, setCallNotice] = useState<string | null>(null);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioDeviceId, setSelectedAudioDeviceId] = useState<string>("");
  const [selectedVideoDeviceId, setSelectedVideoDeviceId] = useState<string>("");

  /** Pantalla que estoy compartiendo, para mostrarme una vista previa. */
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const isSharingScreen = screenStream !== null;
  const [isStartingScreenShare, setIsStartingScreenShare] = useState(false);
  const [presenter, setPresenter] = useState<Presenter | null>(null);

  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const startingScreenShareRef = useRef(false);
  const screenAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  /** Mezcla de micrófono y audio de la pantalla mientras se presenta con sonido. */
  const audioMixRef = useRef<{ context: AudioContext; track: MediaStreamTrack } | null>(null);
  const inCallRef = useRef(false);
  const audioEnabledRef = useRef(false);
  const videoEnabledRef = useRef(false);
  const selectedAudioDeviceIdRef = useRef<string>("");
  const selectedVideoDeviceIdRef = useRef<string>("");
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  const iceServersRef = useRef<RTCIceServer[]>(FALLBACK_ICE_SERVERS);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteStreamsRef = useRef<Map<string, MediaStream>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const callSessionSeqRef = useRef(0);
  const joinAbortRef = useRef<AbortController | null>(null);
  const joinTimeoutRef = useRef<number | null>(null);
  const needsRejoinRef = useRef(false);
  const roomJoinedRef = useRef(isRoomJoined);
  const currentUidRef = useRef(currentUid);
  const roomIdRef = useRef(roomId);
  const socketRef = useRef(socket);

  useEffect(() => {
    roomJoinedRef.current = isRoomJoined;
  }, [isRoomJoined]);

  useEffect(() => {
    currentUidRef.current = currentUid;
  }, [currentUid]);

  useEffect(() => {
    roomIdRef.current = roomId;
  }, [roomId]);

  useEffect(() => {
    socketRef.current = socket;
  }, [socket]);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const audios = devices.filter((d) => d.kind === "audioinput");
      const videos = devices.filter((d) => d.kind === "videoinput");
      setAudioDevices(audios);
      setVideoDevices(videos);
      setSelectedAudioDeviceId((prev) => {
        if (prev && audios.some((d) => d.deviceId === prev)) return prev;
        const next = audios[0]?.deviceId ?? "";
        selectedAudioDeviceIdRef.current = next;
        return next;
      });
      setSelectedVideoDeviceId((prev) => {
        if (prev && videos.some((d) => d.deviceId === prev)) return prev;
        const next = videos[0]?.deviceId ?? "";
        selectedVideoDeviceIdRef.current = next;
        return next;
      });
    } catch (error) {
      console.warn("[WebRTC] No se pudieron enumerar los dispositivos:", error);
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.addEventListener) return;
    const handleDeviceChange = () => {
      void refreshDevices();
    };
    mediaDevices.addEventListener("devicechange", handleDeviceChange);
    return () => {
      mediaDevices.removeEventListener("devicechange", handleDeviceChange);
    };
  }, [refreshDevices]);
  const clearJoinTimeout = useCallback(() => {
    if (joinTimeoutRef.current !== null) {
      window.clearTimeout(joinTimeoutRef.current);
      joinTimeoutRef.current = null;
    }
  }, []);

  const closePeerConnection = useCallback((peerUid: string) => {
    const pc = peerConnectionsRef.current.get(peerUid);
    if (pc) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.close();
      peerConnectionsRef.current.delete(peerUid);
    }
    pendingCandidatesRef.current.delete(peerUid);
    remoteStreamsRef.current.delete(peerUid);
  }, []);

  const closeAllPeerConnections = useCallback(() => {
    for (const [peerUid, pc] of peerConnectionsRef.current.entries()) {
      pc.ontrack = null;
      pc.onicecandidate = null;
      pc.onconnectionstatechange = null;
      pc.close();
      pendingCandidatesRef.current.delete(peerUid);
    }
    peerConnectionsRef.current.clear();
    remoteStreamsRef.current.clear();
    pendingCandidatesRef.current.clear();
    setRemotePeers([]);
  }, []);

  const cleanupCall = useCallback(
    (emitLeave = false) => {
      callSessionSeqRef.current += 1;
      clearJoinTimeout();
      if (joinAbortRef.current) {
        joinAbortRef.current.abort();
        joinAbortRef.current = null;
      }

      const activeRoomId = roomIdRef.current;
      const activeSocket = socketRef.current;
      if (emitLeave && inCallRef.current && activeRoomId && activeSocket?.connected) {
        activeSocket.emit("call:leave", { roomId: activeRoomId });
      }

      inCallRef.current = false;
      needsRejoinRef.current = false;
      audioEnabledRef.current = false;
      videoEnabledRef.current = false;

      stopMediaStream(localStreamRef.current);
      if (localVideoTrackRef.current) {
        localVideoTrackRef.current.stop();
        localVideoTrackRef.current = null;
      }
      localStreamRef.current = null;
      if (screenTrackRef.current) {
        screenTrackRef.current.onended = null;
        screenTrackRef.current.stop();
        screenTrackRef.current = null;
      }
      startingScreenShareRef.current = false;
      screenAudioTrackRef.current?.stop();
      screenAudioTrackRef.current = null;
      void audioMixRef.current?.context.close();
      audioMixRef.current = null;

      closeAllPeerConnections();

      setScreenStream(null);
      setIsStartingScreenShare(false);
      setPresenter(null);

      setInCall(false);
      setIsJoining(false);
      setAudioEnabled(false);
      setVideoEnabled(false);
      setHasAudioTrack(false);
      setHasVideoTrack(false);
      setLocalStream(null);
      setPinnedUid(null);
      setIsPip(false);
    },
    [clearJoinTimeout, closeAllPeerConnections],
  );

  const flushIceCandidates = useCallback(async (peerUid: string, pc: RTCPeerConnection) => {
    const queue = pendingCandidatesRef.current.get(peerUid);
    if (!queue || queue.length === 0 || !pc.remoteDescription) return;
    pendingCandidatesRef.current.delete(peerUid);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (error) {
        console.warn("[WebRTC] No se pudo agregar candidato ICE en cola:", error);
      }
    }
  }, []);

  /** Pista de video que reciben los demás: la pantalla si se está presentando; si no, la cámara. */
  const sendOutgoingVideo = useCallback(async () => {
    const track = screenTrackRef.current ?? localVideoTrackRef.current;
    for (const pc of peerConnectionsRef.current.values()) {
      const sender = getTransceiverByKind(pc, "video")?.sender;
      if (!sender) continue;
      try {
        await sender.replaceTrack(track);
      } catch (error) {
        console.warn("[WebRTC] No se pudo cambiar la pista de video enviada:", error);
      }
    }
  }, []);

  const outgoingAudioTrack = useCallback(
    () =>
      audioMixRef.current?.track ??
      screenAudioTrackRef.current ??
      localStreamRef.current?.getAudioTracks()[0] ??
      null,
    [],
  );

  /** Cada conexión admite una sola pista de audio: al presentar con sonido se mezcla con el micrófono. */
  const sendOutgoingAudio = useCallback(async () => {
    void audioMixRef.current?.context.close();
    audioMixRef.current = null;

    const screenAudio = screenAudioTrackRef.current;
    const microphone = localStreamRef.current?.getAudioTracks()[0];
    if (screenAudio && microphone) {
      const context = new AudioContext();
      const destination = context.createMediaStreamDestination();
      for (const source of [microphone, screenAudio]) {
        context.createMediaStreamSource(new MediaStream([source])).connect(destination);
      }
      void context.resume();
      audioMixRef.current = { context, track: destination.stream.getAudioTracks()[0] };
    }

    const track = outgoingAudioTrack();
    for (const pc of peerConnectionsRef.current.values()) {
      const sender = getTransceiverByKind(pc, "audio")?.sender;
      if (!sender) continue;
      try {
        await sender.replaceTrack(track);
      } catch (error) {
        console.warn("[WebRTC] No se pudo cambiar la pista de audio enviada:", error);
      }
    }
  }, [outgoingAudioTrack]);

  /** Quien responde usa los transceptores que creó la oferta; si creara otros, sus pistas no se enviarían. */
  const attachLocalTracks = useCallback(async (pc: RTCPeerConnection) => {
    for (const transceiver of pc.getTransceivers()) {
      const stream = localStreamRef.current;
      const track =
        transceiver.receiver.track.kind === "audio"
          ? outgoingAudioTrack()
          : (screenTrackRef.current ?? localVideoTrackRef.current);
      transceiver.direction = "sendrecv";
      await transceiver.sender.replaceTrack(track);
      if (track && stream) transceiver.sender.setStreams?.(stream);
    }
  }, [outgoingAudioTrack]);

  const createPeerConnection = useCallback(
    (peerUid: string, socket: Socket, activeRoomId: string, isOfferer: boolean): RTCPeerConnection => {
      const existing = peerConnectionsRef.current.get(peerUid);
      if (existing && existing.signalingState !== "closed") {
        return existing;
      }
      if (existing) {
        peerConnectionsRef.current.delete(peerUid);
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      peerConnectionsRef.current.set(peerUid, pc);

      if (isOfferer) {
        const stream = localStreamRef.current;
        const streams = stream ? [stream] : [];
        const audioTrack = outgoingAudioTrack();
        const videoTrack = screenTrackRef.current ?? localVideoTrackRef.current;
        pc.addTransceiver(audioTrack ?? "audio", { direction: "sendrecv", streams });
        pc.addTransceiver(videoTrack ?? "video", { direction: "sendrecv", streams });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate && socket.connected) {
          socket.emit("webrtc-ice-candidate", {
            roomId: activeRoomId,
            targetUid: peerUid,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        let remoteStream = remoteStreamsRef.current.get(peerUid);
        if (!remoteStream) {
          remoteStream = new MediaStream();
        }
        const incomingStream =
          event.streams && event.streams[0]
            ? event.streams[0]
            : new MediaStream([event.track]);
        for (const track of incomingStream.getTracks()) {
          if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
            remoteStream.addTrack(track);
          }
        }

        event.track.onunmute = () => {
          const current = remoteStreamsRef.current.get(peerUid) ?? remoteStream;
          const refreshed = new MediaStream(current.getTracks());
          remoteStreamsRef.current.set(peerUid, refreshed);
          setRemotePeers((prev) =>
            prev.map((p) => (p.uid === peerUid ? { ...p, stream: refreshed } : p)),
          );
        };

        const updatedStream = new MediaStream(remoteStream.getTracks());
        remoteStreamsRef.current.set(peerUid, updatedStream);

        setRemotePeers((prev) => {
          const exists = prev.some((p) => p.uid === peerUid);
          if (!exists) {
            return [
              ...prev,
              {
                uid: peerUid,
                nombre: peerUid,
                username: peerUid,
                avatar: null,
                audio: true,
                video: true,
                stream: updatedStream,
                locallyMutedByHost: false,
                locallyVideoDisabledByHost: false,
              },
            ];
          }
          return prev.map((p) => (p.uid === peerUid ? { ...p, stream: updatedStream } : p));
        });
      };

      return pc;
    },
    [outgoingAudioTrack],
  );

  const stopScreenShare = useCallback(async () => {
    const track = screenTrackRef.current;
    if (!track) return;
    screenTrackRef.current = null;
    track.onended = null;
    track.stop();
    setScreenStream(null);
    const hadAudio = screenAudioTrackRef.current !== null;
    screenAudioTrackRef.current?.stop();
    screenAudioTrackRef.current = null;

    const activeRoomId = roomIdRef.current;
    const socket = socketRef.current;
    if (activeRoomId && socket?.connected) {
      socket.emit("screen:stop", { roomId: activeRoomId });
    }
    await sendOutgoingVideo();
    if (hadAudio) await sendOutgoingAudio();
  }, [sendOutgoingAudio, sendOutgoingVideo]);
  const stopScreenShareRef = useRef(stopScreenShare);

  const emitCallJoin = useCallback(
    (socket: Socket, activeRoomId: string, sessionSeq: number) => {
      if (!roomJoinedRef.current) {
        socket.emit("room:join", { roomId: activeRoomId });
      }

      clearJoinTimeout();
      joinTimeoutRef.current = window.setTimeout(() => {
        if (callSessionSeqRef.current !== sessionSeq) return;
        setIsJoining(false);
        if (!inCallRef.current) {
          setCallNotice("El servidor tardó demasiado en responder al unirte a la llamada.");
          cleanupCall(false);
        }
      }, 10_000);

      socket.emit(
        "call:join",
        {
          roomId: activeRoomId,
          audio: audioEnabledRef.current,
          video: videoEnabledRef.current,
        },
        async (response?: CallJoinAck) => {
          clearJoinTimeout();
          if (callSessionSeqRef.current !== sessionSeq) return;
          setIsJoining(false);

          if (!response?.ok) {
            setCallNotice(response?.message || "No se pudo unir a la videollamada.");
            cleanupCall(false);
            return;
          }

          inCallRef.current = true;
          setInCall(true);

          const presenting = response.presenting;
          setPresenter(presenting && presenting.uid !== currentUidRef.current ? presenting : null);
          // Tras una reconexión el servidor olvida la presentación: hay que anunciarla otra vez.
          if (screenTrackRef.current) {
            void emitirInicioPantalla(socket, activeRoomId).then((result) => {
              if (!result.ok) void stopScreenShareRef.current();
            });
          }

          const rawPeers = Array.isArray(response.peers) ? response.peers : [];
          const otherPeers = rawPeers.filter((p) => p.uid && p.uid !== currentUidRef.current);

          setRemotePeers(
            otherPeers.map((p) => ({
              uid: p.uid,
              nombre: p.nombre || p.username || p.uid,
              username: p.username || p.uid,
              avatar: p.avatar ?? null,
              audio: Boolean(p.audio),
              video: Boolean(p.video),
              stream: remoteStreamsRef.current.get(p.uid) ?? null,
              locallyMutedByHost: false,
              locallyVideoDisabledByHost: false,
            })),
          );

          for (const peer of otherPeers) {
            if (callSessionSeqRef.current !== sessionSeq || !inCallRef.current) return;
            try {
              const pc = createPeerConnection(peer.uid, socket, activeRoomId, true);
              const offer = await pc.createOffer();
              if (callSessionSeqRef.current !== sessionSeq || !inCallRef.current) return;
              await pc.setLocalDescription(offer);
              socket.emit("webrtc-offer", {
                roomId: activeRoomId,
                targetUid: peer.uid,
                offer: pc.localDescription ?? offer,
              });
            } catch (error) {
              console.error(`[WebRTC] Error al crear oferta para ${peer.uid}:`, error);
            }
          }
        },
      );
    },
    [cleanupCall, clearJoinTimeout, createPeerConnection],
  );

  // Attach Socket.IO signaling listeners once socket is available for the current room.
  useEffect(() => {
    if (!socket || !roomId) return;

    const onOffer = async (data: {
      roomId: string;
      fromUid: string;
      fromName?: string;
      offer: RTCSessionDescriptionInit;
    }) => {
      if (data.roomId !== roomId || !inCallRef.current) return;
      if (!data.fromUid || data.fromUid === currentUidRef.current || !data.offer) return;

      setRemotePeers((prev) => {
        if (prev.some((p) => p.uid === data.fromUid)) return prev;
        return [
          ...prev,
          {
            uid: data.fromUid,
            nombre: data.fromName || data.fromUid,
            username: data.fromUid,
            avatar: null,
            audio: true,
            video: true,
            stream: remoteStreamsRef.current.get(data.fromUid) ?? null,
            locallyMutedByHost: false,
            locallyVideoDisabledByHost: false,
          },
        ];
      });

      try {
        const pc = createPeerConnection(data.fromUid, socket, roomId, false);
        await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
        await attachLocalTracks(pc);
        await flushIceCandidates(data.fromUid, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("webrtc-answer", {
          roomId,
          targetUid: data.fromUid,
          answer: pc.localDescription ?? answer,
        });
      } catch (error) {
        console.error(`[WebRTC] Error al responder oferta de ${data.fromUid}:`, error);
      }
    };

    const onAnswer = async (data: {
      roomId: string;
      fromUid: string;
      answer: RTCSessionDescriptionInit;
    }) => {
      if (data.roomId !== roomId || !inCallRef.current) return;
      if (!data.fromUid || !data.answer) return;
      const pc = peerConnectionsRef.current.get(data.fromUid);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
        await flushIceCandidates(data.fromUid, pc);
      } catch (error) {
        console.error(`[WebRTC] Error al aplicar respuesta de ${data.fromUid}:`, error);
      }
    };

    const onIceCandidate = async (data: {
      roomId: string;
      fromUid: string;
      candidate: RTCIceCandidateInit;
    }) => {
      if (data.roomId !== roomId || !inCallRef.current) return;
      if (!data.fromUid || !data.candidate) return;
      const pc = peerConnectionsRef.current.get(data.fromUid);
      if (!pc || !pc.remoteDescription) {
        const queue = pendingCandidatesRef.current.get(data.fromUid) ?? [];
        queue.push(data.candidate);
        pendingCandidatesRef.current.set(data.fromUid, queue);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
      } catch (error) {
        console.warn(`[WebRTC] Error al aplicar candidato ICE de ${data.fromUid}:`, error);
      }
    };

    const onPeerJoined = (data: CallPeerPayload) => {
      if (data.roomId !== roomId || !inCallRef.current) return;
      if (!data.uid || data.uid === currentUidRef.current) return;
      setRemotePeers((prev) => {
        const nextPeer: CallPeer = {
          uid: data.uid,
          nombre: data.nombre || data.username || data.uid,
          username: data.username || data.uid,
          avatar: data.avatar ?? null,
          audio: Boolean(data.audio),
          video: Boolean(data.video),
          stream: remoteStreamsRef.current.get(data.uid) ?? null,
          locallyMutedByHost: false,
          locallyVideoDisabledByHost: false,
        };
        const exists = prev.some((p) => p.uid === data.uid);
        if (!exists) return [...prev, nextPeer];
        return prev.map((p) =>
          p.uid === data.uid
            ? {
                ...p,
                nombre: nextPeer.nombre,
                username: nextPeer.username,
                avatar: nextPeer.avatar,
                audio: nextPeer.audio,
                video: nextPeer.video,
              }
            : p,
        );
      });
    };

    const onMediaStateChanged = (data: {
      roomId: string;
      uid: string;
      audio: boolean;
      video: boolean;
    }) => {
      if (data.roomId !== roomId) return;
      if (data.uid === currentUidRef.current) {
        setAudioEnabled(Boolean(data.audio));
        setVideoEnabled(Boolean(data.video));
        audioEnabledRef.current = Boolean(data.audio);
        videoEnabledRef.current = Boolean(data.video);
        return;
      }
      setRemotePeers((prev) =>
        prev.map((p) =>
          p.uid === data.uid
            ? {
                ...p,
                audio: Boolean(data.audio),
                video: Boolean(data.video),
                locallyMutedByHost: data.audio ? false : p.locallyMutedByHost,
                locallyVideoDisabledByHost: data.video ? false : p.locallyVideoDisabledByHost,
              }
            : p,
        ),
      );
    };

    const onPeerLeft = (data: { roomId: string; uid: string }) => {
      if (data.roomId !== roomId) return;
      if (!data.uid) return;
      closePeerConnection(data.uid);
      setRemotePeers((prev) => prev.filter((p) => p.uid !== data.uid));
      setPinnedUid((prev) => (prev === data.uid ? null : prev));
      setPresenter((prev) => (prev?.uid === data.uid ? null : prev));
    };

    const onScreenStarted = (data: { roomId: string; uid: string; nombre: string }) => {
      if (data.roomId !== roomId || !inCallRef.current) return;
      if (!data.uid || data.uid === currentUidRef.current) return;
      setPresenter({ uid: data.uid, nombre: data.nombre });
    };

    const onScreenStopped = (data: { roomId: string; uid: string }) => {
      if (data.roomId !== roomId) return;
      setPresenter((prev) => (prev?.uid === data.uid ? null : prev));
    };

    const onCallError = (data: { code?: string; message?: string; roomId?: string }) => {
      if (data.roomId && data.roomId !== roomId) return;
      // startScreenShare ya explica este caso con el nombre de quien presenta.
      if (data.code === "SCREEN_BUSY") return;
      setCallNotice(data.message || "Ocurrió un error en la videollamada.");
      if (data.code === "NOT_IN_ROOM" || data.code === "FORBIDDEN") {
        cleanupCall(false);
      }
    };

    const onCallReplaced = (data: { roomId?: string }) => {
      if (data.roomId && data.roomId !== roomId) return;
      setCallNotice("Tu llamada se abrió en otra ventana o dispositivo.");
      cleanupCall(false);
    };

    const onPeerMutedByHost = (data: { roomId?: string; targetUid?: string; uid?: string }) => {
      if (data.roomId && data.roomId !== roomId) return;
      const target = data.targetUid ?? data.uid;
      if (target && target !== currentUidRef.current) return;
      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getAudioTracks()) {
          track.enabled = false;
        }
      }
      audioEnabledRef.current = false;
      setAudioEnabled(false);
      setCallNotice("El anfitrión silenció tu micrófono.");
      if (socket.connected) {
        socket.emit("media:state", {
          roomId,
          audio: false,
          video: videoEnabledRef.current,
        });
      }
    };

    const onVideoDisabledByHost = async (data: { roomId?: string; targetUid?: string; uid?: string }) => {
      if (data.roomId && data.roomId !== roomId) return;
      const target = data.targetUid ?? data.uid;
      if (target && target !== currentUidRef.current) return;
      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getVideoTracks()) {
          track.stop();
          stream.removeTrack(track);
        }
        const remaining = stream.getTracks();
        const nextStream = remaining.length > 0 ? new MediaStream(remaining) : null;
        localStreamRef.current = nextStream;
        setLocalStream(nextStream);
      }
      if (localVideoTrackRef.current) {
        localVideoTrackRef.current.stop();
        localVideoTrackRef.current = null;
      }
      await sendOutgoingVideo();
      videoEnabledRef.current = false;
      setVideoEnabled(false);
      setHasVideoTrack(false);
      setCallNotice("El anfitrión desactivó tu cámara.");
      if (socket.connected) {
        socket.emit("media:state", {
          roomId,
          audio: audioEnabledRef.current,
          video: false,
        });
      }
    };

    const onPeerUnmutedByHost = (data: { roomId?: string; targetUid?: string; uid?: string }) => {
      if (data.roomId && data.roomId !== roomId) return;
      const target = data.targetUid ?? data.uid;
      if (target && target !== currentUidRef.current) {
        setRemotePeers((prev) =>
          prev.map((p) => (p.uid === target ? { ...p, locallyMutedByHost: false } : p)),
        );
        return;
      }
      setCallNotice("El anfitrión habilitó tu micrófono.");
    };

    const onVideoEnabledByHost = (data: { roomId?: string; targetUid?: string; uid?: string }) => {
      if (data.roomId && data.roomId !== roomId) return;
      const target = data.targetUid ?? data.uid;
      if (target && target !== currentUidRef.current) {
        setRemotePeers((prev) =>
          prev.map((p) => (p.uid === target ? { ...p, locallyVideoDisabledByHost: false } : p)),
        );
        return;
      }
      setCallNotice("El anfitrión habilitó tu cámara.");
    };

    const onRoomMemberMuted = (data: { roomId?: string; targetUid?: string; muted?: boolean }) => {
      if (data.roomId && data.roomId !== roomId) return;
      if (!data.targetUid || typeof data.muted !== "boolean") return;
      if (data.targetUid === currentUidRef.current) {
        if (!data.muted) {
          setCallNotice("El anfitrión habilitó tu micrófono.");
        }
        return;
      }
      setRemotePeers((prev) =>
        prev.map((p) =>
          p.uid === data.targetUid ? { ...p, locallyMutedByHost: Boolean(data.muted) } : p,
        ),
      );
    };

    const onDisconnect = () => {
      roomJoinedRef.current = false;
      setPresenter(null);
      if (inCallRef.current) {
        needsRejoinRef.current = true;
        closeAllPeerConnections();
      }
    };

    const onRoomJoined = (data: { roomId: string }) => {
      if (data.roomId !== roomId) return;
      roomJoinedRef.current = true;
      if (inCallRef.current && needsRejoinRef.current) {
        needsRejoinRef.current = false;
        closeAllPeerConnections();
        emitCallJoin(socket, roomId, callSessionSeqRef.current);
      }
    };

    socket.on("webrtc-offer", onOffer);
    socket.on("webrtc-answer", onAnswer);
    socket.on("webrtc-ice-candidate", onIceCandidate);
    socket.on("call:peer-joined", onPeerJoined);
    socket.on("media:state-changed", onMediaStateChanged);
    socket.on("call:peer-left", onPeerLeft);
    socket.on("screen:started", onScreenStarted);
    socket.on("screen:stopped", onScreenStopped);
    socket.on("call:error", onCallError);
    socket.on("call:replaced", onCallReplaced);
    socket.on("call:peer-muted", onPeerMutedByHost);
    socket.on("call:peer-unmuted", onPeerUnmutedByHost);
    socket.on("call:video-disabled", onVideoDisabledByHost);
    socket.on("call:video-enabled", onVideoEnabledByHost);
    socket.on("room:member-muted", onRoomMemberMuted);
    socket.on("disconnect", onDisconnect);
    socket.on("room:joined", onRoomJoined);

    return () => {
      socket.off("webrtc-offer", onOffer);
      socket.off("webrtc-answer", onAnswer);
      socket.off("webrtc-ice-candidate", onIceCandidate);
      socket.off("call:peer-joined", onPeerJoined);
      socket.off("media:state-changed", onMediaStateChanged);
      socket.off("call:peer-left", onPeerLeft);
      socket.off("screen:started", onScreenStarted);
      socket.off("screen:stopped", onScreenStopped);
      socket.off("call:error", onCallError);
      socket.off("call:replaced", onCallReplaced);
      socket.off("call:peer-muted", onPeerMutedByHost);
      socket.off("call:peer-unmuted", onPeerUnmutedByHost);
      socket.off("call:video-disabled", onVideoDisabledByHost);
      socket.off("call:video-enabled", onVideoEnabledByHost);
      socket.off("room:member-muted", onRoomMemberMuted);
      socket.off("disconnect", onDisconnect);
      socket.off("room:joined", onRoomJoined);
    };
  }, [
    roomId,
    socket,
    attachLocalTracks,
    cleanupCall,
    closeAllPeerConnections,
    closePeerConnection,
    createPeerConnection,
    emitCallJoin,
    flushIceCandidates,
    sendOutgoingVideo,
  ]);

  const joinCall = useCallback(async (options: JoinCallOptions = { audio: true, video: true }) => {
    if (options.roomId) roomIdRef.current = options.roomId;
    if (options.socket) socketRef.current = options.socket;
    if (typeof options.isRoomJoined === "boolean") roomJoinedRef.current = options.isRoomJoined;

    const socket = socketRef.current;
    const activeRoomId = roomIdRef.current;
    if (!activeRoomId || !socket || !socket.connected) {
      setCallNotice("Conéctate a la sala antes de unirte a la llamada.");
      return;
    }
    if (inCallRef.current || isJoining) return;

    const wantAudio = options.audio;
    const wantVideo = options.video;

    const sessionSeq = callSessionSeqRef.current + 1;
    callSessionSeqRef.current = sessionSeq;

    if (joinAbortRef.current) joinAbortRef.current.abort();
    const controller = new AbortController();
    joinAbortRef.current = controller;

    setIsJoining(true);
    setCallNotice(null);

    try {
      const servers = await obtenerServidoresIce(controller.signal);
      iceServersRef.current = servers.length > 0 ? servers : FALLBACK_ICE_SERVERS;
    } catch (error) {
      if (controller.signal.aborted || callSessionSeqRef.current !== sessionSeq) return;
      console.warn("[WebRTC] No se pudieron obtener servidores ICE; usando respaldo STUN.", error);
      iceServersRef.current = FALLBACK_ICE_SERVERS;
    }

    if (controller.signal.aborted || callSessionSeqRef.current !== sessionSeq) return;

    let acquiredStream: MediaStream | null = null;
    let noticeMessage: string | null = null;

    if (wantAudio || wantVideo) {
      if (!navigator.mediaDevices?.getUserMedia) {
        noticeMessage =
          "Tu navegador no permite acceder a cámara o micrófono. Entraste en modo espectador.";
      } else {
        try {
          const audioConstraint: boolean | MediaTrackConstraints = wantAudio
            ? selectedAudioDeviceIdRef.current
              ? { deviceId: { exact: selectedAudioDeviceIdRef.current } }
              : true
            : false;
          const videoConstraint: boolean | MediaTrackConstraints = wantVideo
            ? restriccionVideo(selectedVideoDeviceIdRef.current)
            : false;
          acquiredStream = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraint,
            video: videoConstraint,
          });
          void refreshDevices();
        } catch (primaryError) {
          const errorName = primaryError instanceof DOMException ? primaryError.name : "";
          if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError") {
            noticeMessage =
              "Permiso de cámara o micrófono denegado. Entraste a la llamada solo para ver y escuchar.";
          } else if (wantAudio && wantVideo) {
            // Try audio-only in case the user has a microphone without a camera
            try {
              acquiredStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
              noticeMessage = "No se detectó cámara disponible. Entraste solo con micrófono.";
            } catch {
              noticeMessage =
                "No se detectó cámara ni micrófono disponibles. Entraste en modo espectador.";
            }
          } else {
            noticeMessage = wantVideo
              ? "No se detectó cámara disponible. Entraste sin video."
              : "No se detectó micrófono disponible. Entraste silenciado.";
          }
        }
      }
    }

    if (controller.signal.aborted || callSessionSeqRef.current !== sessionSeq) {
      stopMediaStream(acquiredStream);
      return;
    }

    const audioTracks = acquiredStream?.getAudioTracks() ?? [];
    const videoTracks = acquiredStream?.getVideoTracks() ?? [];
    const hasAudio = audioTracks.length > 0;
    const hasVideo = videoTracks.length > 0;

    localStreamRef.current = acquiredStream;
    localVideoTrackRef.current = videoTracks[0] ?? null;
    audioEnabledRef.current = hasAudio && wantAudio;
    videoEnabledRef.current = hasVideo && wantVideo;

    setLocalStream(acquiredStream);
    setHasAudioTrack(hasAudio);
    setHasVideoTrack(hasVideo);
    setAudioEnabled(hasAudio && wantAudio);
    setVideoEnabled(hasVideo && wantVideo);
    if (noticeMessage) setCallNotice(noticeMessage);

    inCallRef.current = true;
    emitCallJoin(socket, activeRoomId, sessionSeq);
  }, [emitCallJoin, isJoining, refreshDevices, socketRef]);

  const leaveCall = useCallback(() => {
    cleanupCall(true);
  }, [cleanupCall]);

  const toggleAudio = useCallback(async () => {
    const stream = localStreamRef.current;
    const audioTracks = stream?.getAudioTracks() ?? [];

    if (audioTracks.length === 0) {
      if (audioEnabledRef.current) {
        audioEnabledRef.current = false;
        setAudioEnabled(false);
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCallNotice("Tu navegador no permite acceder al micrófono.");
        return;
      }
      try {
        const audioConstraint: boolean | MediaTrackConstraints = selectedAudioDeviceIdRef.current
          ? { deviceId: { exact: selectedAudioDeviceIdRef.current } }
          : true;
        const micStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraint });
        const newAudioTrack = micStream.getAudioTracks()[0];
        if (!inCallRef.current || !newAudioTrack) {
          stopMediaStream(micStream);
          return;
        }
        void refreshDevices();
        const existingTracks = localStreamRef.current?.getTracks() ?? [];
        const nextStream = new MediaStream([...existingTracks, newAudioTrack]);
        localStreamRef.current = nextStream;
        setLocalStream(nextStream);
        setHasAudioTrack(true);
        audioEnabledRef.current = true;
        setAudioEnabled(true);

        await sendOutgoingAudio();

        const activeRoomId = roomIdRef.current;
        const socket = socketRef.current;
        if (activeRoomId && socket?.connected) {
          socket.emit("media:state", {
            roomId: activeRoomId,
            audio: true,
            video: videoEnabledRef.current,
          });
        }
      } catch {
        setCallNotice("No tienes un micrófono disponible o el permiso fue denegado.");
      }
      return;
    }

    const nextAudio = !audioEnabledRef.current;
    for (const track of audioTracks) {
      track.enabled = nextAudio;
    }
    audioEnabledRef.current = nextAudio;
    setAudioEnabled(nextAudio);

    const activeRoomId = roomIdRef.current;
    const socket = socketRef.current;
    if (activeRoomId && socket?.connected) {
      socket.emit("media:state", {
        roomId: activeRoomId,
        audio: nextAudio,
        video: videoEnabledRef.current,
      });
    }
  }, [refreshDevices, sendOutgoingAudio, socketRef]);

  const toggleVideo = useCallback(async () => {
    const currentlyEnabled = videoEnabledRef.current;

    if (currentlyEnabled) {
      // Apagado real de hardware: detener pista, quitarla del stream y replaceTrack(null)
      const stream = localStreamRef.current;
      if (stream) {
        for (const track of stream.getVideoTracks()) {
          track.stop();
          stream.removeTrack(track);
        }
        const remainingTracks = stream.getTracks();
        const nextStream = remainingTracks.length > 0 ? new MediaStream(remainingTracks) : null;
        localStreamRef.current = nextStream;
        setLocalStream(nextStream);
      }
      if (localVideoTrackRef.current) {
        localVideoTrackRef.current.stop();
        localVideoTrackRef.current = null;
      }

      videoEnabledRef.current = false;
      setVideoEnabled(false);
      setHasVideoTrack(false);

      await sendOutgoingVideo();

      const activeRoomId = roomIdRef.current;
      const socket = socketRef.current;
      if (activeRoomId && socket?.connected) {
        socket.emit("media:state", {
          roomId: activeRoomId,
          audio: audioEnabledRef.current,
          video: false,
        });
      }
      return;
    }

    // Encender cámara desde cero solicitando una nueva pista física
    if (!navigator.mediaDevices?.getUserMedia) {
      setCallNotice("Tu navegador no permite acceder a la cámara.");
      return;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: restriccionVideo(selectedVideoDeviceIdRef.current),
      });
      const newVideoTrack = camStream.getVideoTracks()[0];
      if (!inCallRef.current || !newVideoTrack) {
        stopMediaStream(camStream);
        return;
      }
      void refreshDevices();
      // Detener cualquier pista adicional inesperada
      for (const extra of camStream.getTracks()) {
        if (extra !== newVideoTrack) extra.stop();
      }

      const existingTracks = localStreamRef.current?.getTracks().filter((t) => t.kind !== "video") ?? [];
      const nextStream = new MediaStream([...existingTracks, newVideoTrack]);
      localVideoTrackRef.current = newVideoTrack;
      localStreamRef.current = nextStream;
      setLocalStream(nextStream);
      setHasVideoTrack(true);
      videoEnabledRef.current = true;
      setVideoEnabled(true);

      const activeRoomId = roomIdRef.current;
      const socket = socketRef.current;

      for (const [peerUid, pc] of peerConnectionsRef.current.entries()) {
        const videoTransceiver = getTransceiverByKind(pc, "video");
        if (videoTransceiver?.sender) {
          try {
            videoTransceiver.direction = "sendrecv";
            await videoTransceiver.sender.replaceTrack(screenTrackRef.current ?? newVideoTrack);
            videoTransceiver.sender.setStreams?.(nextStream);
            if (socket?.connected && activeRoomId && pc.signalingState === "stable") {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              socket.emit("webrtc-offer", {
                roomId: activeRoomId,
                targetUid: peerUid,
                offer: pc.localDescription ?? offer,
              });
            }
          } catch (error) {
            console.warn("[WebRTC] Error al inyectar nueva pista de video en peer:", error);
          }
        }
      }

      if (activeRoomId && socket?.connected) {
        socket.emit("media:state", {
          roomId: activeRoomId,
          audio: audioEnabledRef.current,
          video: true,
        });
      }
    } catch {
      setCallNotice("No tienes una cámara disponible o el permiso fue denegado.");
    }
  }, [refreshDevices, sendOutgoingVideo, socketRef]);

  const selectAudioDevice = useCallback(
    async (deviceId: string) => {
      selectedAudioDeviceIdRef.current = deviceId;
      setSelectedAudioDeviceId(deviceId);

      if (!audioEnabledRef.current || !inCallRef.current) {
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCallNotice("Tu navegador no permite cambiar de micrófono.");
        return;
      }

      try {
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: deviceId ? { deviceId: { exact: deviceId } } : true,
        });
        const newAudioTrack = micStream.getAudioTracks()[0];
        if (!inCallRef.current || !newAudioTrack) {
          stopMediaStream(micStream);
          return;
        }
        for (const extra of micStream.getTracks()) {
          if (extra !== newAudioTrack) extra.stop();
        }
        void refreshDevices();

        const stream = localStreamRef.current;
        if (stream) {
          for (const oldTrack of stream.getAudioTracks()) {
            oldTrack.stop();
            stream.removeTrack(oldTrack);
          }
        }
        const remainingTracks = localStreamRef.current?.getTracks().filter((t) => t.kind !== "audio") ?? [];
        const nextStream = new MediaStream([...remainingTracks, newAudioTrack]);
        localStreamRef.current = nextStream;
        setLocalStream(nextStream);
        setHasAudioTrack(true);

        await sendOutgoingAudio();
      } catch {
        setCallNotice("No se pudo cambiar al micrófono seleccionado.");
      }
    },
    [refreshDevices, sendOutgoingAudio],
  );

  const selectVideoDevice = useCallback(
    async (deviceId: string) => {
      selectedVideoDeviceIdRef.current = deviceId;
      setSelectedVideoDeviceId(deviceId);

      if (!videoEnabledRef.current || !inCallRef.current) {
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setCallNotice("Tu navegador no permite cambiar de cámara.");
        return;
      }

      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: restriccionVideo(deviceId),
        });
        const newVideoTrack = camStream.getVideoTracks()[0];
        if (!inCallRef.current || !newVideoTrack) {
          stopMediaStream(camStream);
          return;
        }
        for (const extra of camStream.getTracks()) {
          if (extra !== newVideoTrack) extra.stop();
        }
        void refreshDevices();

        const stream = localStreamRef.current;
        if (stream) {
          for (const oldTrack of stream.getVideoTracks()) {
            oldTrack.stop();
            stream.removeTrack(oldTrack);
          }
        }
        if (localVideoTrackRef.current) {
          localVideoTrackRef.current.stop();
        }
        const remainingTracks = localStreamRef.current?.getTracks().filter((t) => t.kind !== "video") ?? [];
        const nextStream = new MediaStream([...remainingTracks, newVideoTrack]);
        localVideoTrackRef.current = newVideoTrack;
        localStreamRef.current = nextStream;
        setLocalStream(nextStream);
        setHasVideoTrack(true);

        for (const pc of peerConnectionsRef.current.values()) {
          const videoTransceiver = getTransceiverByKind(pc, "video");
          if (videoTransceiver?.sender) {
            try {
              videoTransceiver.direction = "sendrecv";
              await videoTransceiver.sender.replaceTrack(screenTrackRef.current ?? newVideoTrack);
              videoTransceiver.sender.setStreams?.(nextStream);
            } catch (error) {
              console.warn("[WebRTC] Error al cambiar pista de video en peer:", error);
            }
          }
        }
      } catch {
        setCallNotice("No se pudo cambiar a la cámara seleccionada.");
      }
    },
    [refreshDevices],
  );

  useEffect(() => {
    stopScreenShareRef.current = stopScreenShare;
  }, [stopScreenShare]);

  const startScreenShare = useCallback(async () => {
    if (!inCallRef.current || screenTrackRef.current || startingScreenShareRef.current) return;
    if (!puedeCompartirPantalla()) {
      setCallNotice(MENSAJE_PANTALLA_NO_DISPONIBLE);
      return;
    }

    const sessionSeq = callSessionSeqRef.current;
    startingScreenShareRef.current = true;
    setIsStartingScreenShare(true);
    setCallNotice(null);

    try {
      let display: MediaStream;
      try {
        const opciones = {
          video: true,
          // El navegador muestra la casilla para compartir el audio.
          audio: true,
          // Sin esta pestaña (efecto espejo) ni audio del sistema (devolvería las voces como eco).
          selfBrowserSurface: "exclude",
          systemAudio: "exclude",
        };
        display = await navigator.mediaDevices.getDisplayMedia(opciones);
      } catch (error) {
        const cancelado = error instanceof DOMException && error.name === "NotAllowedError";
        setCallNotice(
          cancelado
            ? "No se compartió la pantalla. Si quieres presentar, inténtalo de nuevo y acepta el permiso."
            : "No pudimos compartir tu pantalla. Verifica los permisos del navegador.",
        );
        return;
      }
      const track = display.getVideoTracks()[0];

      const socket = socketRef.current;
      const activeRoomId = roomIdRef.current;
      if (!track || callSessionSeqRef.current !== sessionSeq || !socket?.connected || !activeRoomId) {
        stopMediaStream(display);
        return;
      }

      const result = await emitirInicioPantalla(socket, activeRoomId);
      if (callSessionSeqRef.current !== sessionSeq) {
        stopMediaStream(display);
        return;
      }
      if (!result.ok) {
        stopMediaStream(display);
        setCallNotice(
          result.code === "SCREEN_BUSY"
            ? "Otra persona ya está presentando. Espera a que termine para compartir tu pantalla."
            : "No pudimos compartir tu pantalla. Inténtalo de nuevo.",
        );
        return;
      }
      // La persona pudo detenerla desde el navegador mientras el servidor respondía.
      if (track.readyState === "ended") {
        stopMediaStream(display);
        socket.emit("screen:stop", { roomId: activeRoomId });
        return;
      }

      screenTrackRef.current = track;
      // Botón «Dejar de compartir» del propio navegador.
      track.onended = () => void stopScreenShareRef.current();
      setPresenter(null);
      setScreenStream(new MediaStream([track]));
      await sendOutgoingVideo();
      screenAudioTrackRef.current = display.getAudioTracks()[0] ?? null;
      if (screenAudioTrackRef.current) await sendOutgoingAudio();
    } finally {
      startingScreenShareRef.current = false;
      setIsStartingScreenShare(false);
    }
  }, [sendOutgoingAudio, sendOutgoingVideo]);

  const togglePin = useCallback((uid: string) => {
    setPinnedUid((prev) => (prev === uid ? null : uid));
  }, []);

  const mutePeer = useCallback(
    (targetUid: string) => {
      const activeRoomId = roomIdRef.current;
      const socket = socketRef.current;
      if (activeRoomId && socket?.connected) {
        socket.emit("call:mute-peer", { roomId: activeRoomId, targetUid });
      }
      setRemotePeers((prev) =>
        prev.map((peer) =>
          peer.uid === targetUid ? { ...peer, locallyMutedByHost: true } : peer,
        ),
      );
    },
    [socketRef],
  );

  const unmutePeer = useCallback(
    (targetUid: string) => {
      const activeRoomId = roomIdRef.current;
      const socket = socketRef.current;
      if (activeRoomId && socket?.connected) {
        socket.emit("call:unmute-peer", { roomId: activeRoomId, targetUid });
      }
      setRemotePeers((prev) =>
        prev.map((peer) =>
          peer.uid === targetUid ? { ...peer, locallyMutedByHost: false } : peer,
        ),
      );
    },
    [socketRef],
  );

  const disablePeerVideo = useCallback(
    (targetUid: string) => {
      const activeRoomId = roomIdRef.current;
      const socket = socketRef.current;
      if (activeRoomId && socket?.connected) {
        socket.emit("call:disable-video-peer", { roomId: activeRoomId, targetUid });
      }
      setRemotePeers((prev) =>
        prev.map((peer) =>
          peer.uid === targetUid ? { ...peer, locallyVideoDisabledByHost: true } : peer,
        ),
      );
    },
    [socketRef],
  );

  const enablePeerVideo = useCallback(
    (targetUid: string) => {
      const activeRoomId = roomIdRef.current;
      const socket = socketRef.current;
      if (activeRoomId && socket?.connected) {
        socket.emit("call:enable-video-peer", { roomId: activeRoomId, targetUid });
      }
      setRemotePeers((prev) =>
        prev.map((peer) =>
          peer.uid === targetUid ? { ...peer, locallyVideoDisabledByHost: false } : peer,
        ),
      );
    },
    [socketRef],
  );

  const clearNotice = useCallback(() => {
    setCallNotice(null);
  }, []);

  return {
    inCall,
    isJoining,
    audioEnabled,
    videoEnabled,
    hasAudioTrack,
    hasVideoTrack,
    localStream,
    remotePeers,
    pinnedUid,
    isPip,
    callNotice,
    audioDevices,
    videoDevices,
    selectedAudioDeviceId,
    selectedVideoDeviceId,
    setIsPip,
    joinCall,
    leaveCall,
    cleanupCall,
    toggleAudio,
    toggleVideo,
    isSharingScreen,
    screenStream,
    isStartingScreenShare,
    presenter,
    startScreenShare,
    stopScreenShare,
    selectAudioDevice,
    selectVideoDevice,
    togglePin,
    mutePeer,
    unmutePeer,
    disablePeerVideo,
    enablePeerVideo,
    clearNotice,
  };
}
