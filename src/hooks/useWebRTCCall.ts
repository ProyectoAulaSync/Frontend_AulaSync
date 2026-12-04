import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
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

type CallJoinAck = {
  ok?: boolean;
  roomId?: string;
  peers?: CallPeerPayload[];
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

  const inCallRef = useRef(false);
  const audioEnabledRef = useRef(false);
  const videoEnabledRef = useRef(false);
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

      closeAllPeerConnections();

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

  const createPeerConnection = useCallback(
    (peerUid: string, socket: Socket, activeRoomId: string): RTCPeerConnection => {
      const existing = peerConnectionsRef.current.get(peerUid);
      if (existing && existing.signalingState !== "closed") {
        return existing;
      }
      if (existing) {
        peerConnectionsRef.current.delete(peerUid);
      }

      const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
      peerConnectionsRef.current.set(peerUid, pc);

      const stream = localStreamRef.current;
      const audioTracks = stream?.getAudioTracks() ?? [];
      const videoTracks = stream?.getVideoTracks() ?? [];

      if (audioTracks.length > 0 && stream) {
        for (const track of audioTracks) {
          pc.addTrack(track, stream);
        }
      } else {
        pc.addTransceiver("audio", { direction: "sendrecv" });
      }

      if (videoTracks.length > 0 && stream) {
        for (const track of videoTracks) {
          pc.addTrack(track, stream);
        }
      } else {
        pc.addTransceiver("video", { direction: "sendrecv" });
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
        const incomingStream = event.streams[0];
        if (incomingStream) {
          for (const track of incomingStream.getTracks()) {
            if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
              remoteStream.addTrack(track);
            }
          }
        } else if (!remoteStream.getTracks().some((t) => t.id === event.track.id)) {
          remoteStream.addTrack(event.track);
        }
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
    [],
  );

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
              const pc = createPeerConnection(peer.uid, socket, activeRoomId);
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
        const pc = createPeerConnection(data.fromUid, socket, roomId);
        await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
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
    };

    const onCallError = (data: { code?: string; message?: string; roomId?: string }) => {
      if (data.roomId && data.roomId !== roomId) return;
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
      for (const pc of peerConnectionsRef.current.values()) {
        const videoTransceiver = pc
          .getTransceivers()
          .find((t) => t.receiver.track?.kind === "video" || t.sender.track?.kind === "video");
        if (videoTransceiver?.sender) {
          try {
            await videoTransceiver.sender.replaceTrack(null);
          } catch (error) {
            console.warn("[WebRTC] No se pudo limpiar pista de video al desactivar por anfitrión:", error);
          }
        }
      }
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

    const onDisconnect = () => {
      roomJoinedRef.current = false;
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
    socket.on("call:error", onCallError);
    socket.on("call:replaced", onCallReplaced);
    socket.on("call:peer-muted", onPeerMutedByHost);
    socket.on("call:video-disabled", onVideoDisabledByHost);
    socket.on("disconnect", onDisconnect);
    socket.on("room:joined", onRoomJoined);

    return () => {
      socket.off("webrtc-offer", onOffer);
      socket.off("webrtc-answer", onAnswer);
      socket.off("webrtc-ice-candidate", onIceCandidate);
      socket.off("call:peer-joined", onPeerJoined);
      socket.off("media:state-changed", onMediaStateChanged);
      socket.off("call:peer-left", onPeerLeft);
      socket.off("call:error", onCallError);
      socket.off("call:replaced", onCallReplaced);
      socket.off("call:peer-muted", onPeerMutedByHost);
      socket.off("call:video-disabled", onVideoDisabledByHost);
      socket.off("disconnect", onDisconnect);
      socket.off("room:joined", onRoomJoined);
    };
  }, [
    roomId,
    socket,
    cleanupCall,
    closeAllPeerConnections,
    closePeerConnection,
    createPeerConnection,
    emitCallJoin,
    flushIceCandidates,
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
          acquiredStream = await navigator.mediaDevices.getUserMedia({
            audio: wantAudio,
            video: wantVideo,
          });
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
  }, [emitCallJoin, isJoining, socketRef]);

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
        const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const newAudioTrack = micStream.getAudioTracks()[0];
        if (!inCallRef.current || !newAudioTrack) {
          stopMediaStream(micStream);
          return;
        }
        const existingTracks = localStreamRef.current?.getTracks() ?? [];
        const nextStream = new MediaStream([...existingTracks, newAudioTrack]);
        localStreamRef.current = nextStream;
        setLocalStream(nextStream);
        setHasAudioTrack(true);
        audioEnabledRef.current = true;
        setAudioEnabled(true);

        for (const pc of peerConnectionsRef.current.values()) {
          const audioTransceiver = pc
            .getTransceivers()
            .find((t) => t.receiver.track?.kind === "audio" || t.sender.track?.kind === "audio");
          if (audioTransceiver?.sender) {
            try {
              await audioTransceiver.sender.replaceTrack(newAudioTrack);
            } catch (error) {
              console.warn("[WebRTC] Error al inyectar pista de audio:", error);
            }
          }
        }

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
  }, [socketRef]);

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

      for (const pc of peerConnectionsRef.current.values()) {
        const videoTransceiver = pc
          .getTransceivers()
          .find((t) => t.receiver.track?.kind === "video" || t.sender.track?.kind === "video");
        if (videoTransceiver?.sender) {
          try {
            await videoTransceiver.sender.replaceTrack(null);
          } catch (error) {
            console.warn("[WebRTC] Error al liberar pista de video en peer:", error);
          }
        }
      }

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
      const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
      const newVideoTrack = camStream.getVideoTracks()[0];
      if (!inCallRef.current || !newVideoTrack) {
        stopMediaStream(camStream);
        return;
      }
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

      for (const pc of peerConnectionsRef.current.values()) {
        const videoTransceiver = pc
          .getTransceivers()
          .find((t) => t.receiver.track?.kind === "video" || t.sender.track?.kind === "video");
        if (videoTransceiver?.sender) {
          try {
            await videoTransceiver.sender.replaceTrack(newVideoTrack);
          } catch (error) {
            console.warn("[WebRTC] Error al inyectar nueva pista de video en peer:", error);
          }
        }
      }

      const activeRoomId = roomIdRef.current;
      const socket = socketRef.current;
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
  }, [socketRef]);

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
    setIsPip,
    joinCall,
    leaveCall,
    cleanupCall,
    toggleAudio,
    toggleVideo,
    togglePin,
    mutePeer,
    disablePeerVideo,
    clearNotice,
  };
}
