import type { CallPeer } from "../../hooks/useWebRTCCall";

export type ParticipanteLlamada = {
  uid: string;
  nombre: string;
  username: string;
  avatar: string | null;
  esAnfitrion: boolean;
  esLocal: boolean;
  audio: boolean;
  video: boolean;
  stream: MediaStream | null;
  silenciadoPorAnfitrion: boolean;
  camaraDesactivadaPorAnfitrion: boolean;
};

export type MiembroResumenLlamada = {
  uid: string;
  nombre: string;
  username: string;
};

export function construirParticipantesLlamada(params: {
  uidLocal: string | undefined;
  nombreLocal: string;
  usernameLocal: string;
  avatarLocal: string | null;
  esAnfitrionLocal: boolean;
  anfitrionId: string | null;
  audioEnabled: boolean;
  videoEnabled: boolean;
  localStream: MediaStream | null;
  remotePeers: CallPeer[];
  miembrosPorUid: Map<string, MiembroResumenLlamada>;
}): {
  participanteLocal: ParticipanteLlamada;
  participantesRemotos: ParticipanteLlamada[];
  participantes: ParticipanteLlamada[];
} {
  const participanteLocal: ParticipanteLlamada = {
    uid: params.uidLocal ?? "local",
    nombre: params.nombreLocal,
    username: params.usernameLocal,
    avatar: params.avatarLocal,
    esAnfitrion: params.esAnfitrionLocal,
    esLocal: true,
    audio: params.audioEnabled,
    video: params.videoEnabled,
    stream: params.localStream,
    silenciadoPorAnfitrion: false,
    camaraDesactivadaPorAnfitrion: false,
  };

  const participantesRemotos: ParticipanteLlamada[] = params.remotePeers.map((peer) => {
    const miembro = params.miembrosPorUid.get(peer.uid);
    const nombre =
      peer.nombre !== peer.uid
        ? peer.nombre
        : miembro?.nombre || peer.username || peer.uid;
    return {
      uid: peer.uid,
      nombre,
      username: peer.username || miembro?.username || peer.uid,
      avatar: peer.avatar,
      esAnfitrion: Boolean(params.anfitrionId && peer.uid === params.anfitrionId),
      esLocal: false,
      audio: peer.audio,
      video: peer.video,
      stream: peer.stream,
      silenciadoPorAnfitrion: peer.locallyMutedByHost,
      camaraDesactivadaPorAnfitrion: peer.locallyVideoDisabledByHost,
    };
  });

  return {
    participanteLocal,
    participantesRemotos,
    participantes: [participanteLocal, ...participantesRemotos],
  };
}

export function seleccionarParticipanteDestacado(params: {
  pinnedUid: string | null;
  participantes: ParticipanteLlamada[];
  participantesRemotos: ParticipanteLlamada[];
  participanteLocal: ParticipanteLlamada;
}): ParticipanteLlamada {
  if (params.pinnedUid) {
    const fijado = params.participantes.find((p) => p.uid === params.pinnedUid);
    if (fijado) return fijado;
  }
  const anfitrionRemoto = params.participantesRemotos.find((p) => p.esAnfitrion);
  if (anfitrionRemoto) return anfitrionRemoto;

  const conVideoActivo =
    params.participantesRemotos.find((p) => p.video && !p.camaraDesactivadaPorAnfitrion)
    ?? (params.participanteLocal.video ? params.participanteLocal : undefined);
  if (conVideoActivo) return conVideoActivo;

  return params.participantesRemotos[0] ?? params.participanteLocal;
}

export function inicialesDeParticipante(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
  return (partes[0].charAt(0) + partes[partes.length - 1].charAt(0)).toUpperCase();
}
