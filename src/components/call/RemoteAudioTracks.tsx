import { useEffect, useRef } from "react";
import type { CallPeer } from "../../hooks/useWebRTCCall";

function RemoteAudioItem({ peer }: { peer: CallPeer }) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    const audioEl = audioRef.current;
    if (!audioEl) return;
    if (audioEl.srcObject !== peer.stream) {
      audioEl.srcObject = peer.stream;
    }
    audioEl.muted = peer.locallyMutedByHost;
  }, [peer.stream, peer.locallyMutedByHost]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

export default function RemoteAudioTracks({ peers }: { peers: CallPeer[] }) {
  return (
    <div aria-hidden="true" className="hidden">
      {peers
        .filter((peer) => peer.stream !== null)
        .map((peer) => (
          <RemoteAudioItem key={peer.uid} peer={peer} />
        ))}
    </div>
  );
}
