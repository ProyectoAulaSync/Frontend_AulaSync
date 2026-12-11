import { createContext } from "react";
import type { Socket } from "socket.io-client";
import type { CallPeer, Presenter } from "../hooks/useWebRTCCall";

export type RoomMemberSummary = {
  uid: string;
  nombre: string;
  username: string;
};

export type JoinRoomCallParams = {
  roomId: string;
  roomName: string;
  anfitrionId: string | null;
  socket: Socket;
  isRoomJoined: boolean;
  audio: boolean;
  video: boolean;
  members?: RoomMemberSummary[];
};

export type SyncRoomMetaParams = {
  roomId: string;
  roomName?: string;
  anfitrionId?: string | null;
  socket?: Socket | null;
  isRoomJoined?: boolean;
  members?: RoomMemberSummary[];
};

export type CallContextValue = {
  activeRoomId: string | null;
  activeRoomName: string;
  inCall: boolean;
  isJoining: boolean;
  audioEnabled: boolean;
  videoEnabled: boolean;
  isSharingScreen: boolean;
  screenStream: MediaStream | null;
  isStartingScreenShare: boolean;
  /** Otra persona que está presentando (null si nadie o si presentas tú). */
  presenter: Presenter | null;
  startScreenShare: () => Promise<void>;
  stopScreenShare: () => Promise<void>;
  hasAudioTrack: boolean;
  hasVideoTrack: boolean;
  localStream: MediaStream | null;
  remotePeers: CallPeer[];
  pinnedUid: string | null;
  isPip: boolean;
  callNotice: string | null;
  audioDevices: MediaDeviceInfo[];
  videoDevices: MediaDeviceInfo[];
  selectedAudioDeviceId: string;
  selectedVideoDeviceId: string;
  setIsPip: (value: boolean) => void;
  joinRoomCall: (params: JoinRoomCallParams) => Promise<void>;
  syncRoomMeta: (params: SyncRoomMetaParams) => void;
  leaveCall: () => void;
  cleanupCall: (emitLeave?: boolean) => void;
  expandCall: () => void;
  toggleAudio: () => Promise<void>;
  toggleVideo: () => Promise<void>;
  selectAudioDevice: (deviceId: string) => Promise<void>;
  selectVideoDevice: (deviceId: string) => Promise<void>;
  togglePin: (uid: string) => void;
  mutePeer: (uid: string) => void;
  unmutePeer: (uid: string) => void;
  disablePeerVideo: (uid: string) => void;
  enablePeerVideo: (uid: string) => void;
  clearNotice: () => void;
};

export const CallContext = createContext<CallContextValue | null>(null);
