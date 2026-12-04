import { io, type Socket } from "socket.io-client";
import { firebaseAuth } from "./firebase";

let socket: Socket | null = null;
let avisoUrlFaltanteMostrado = false;

export function conectar(roomId?: string): Socket | null {
  const url = import.meta.env.VITE_REALTIME_URL?.trim();
  if (!url) {
    if (import.meta.env.DEV && !avisoUrlFaltanteMostrado) {
      console.warn("[Tiempo real] VITE_REALTIME_URL no está definida; el cliente no se conectará.");
      avisoUrlFaltanteMostrado = true;
    }
    return null;
  }

  if (socket) {
    if (!socket.connected && !socket.active) socket.connect();
    return socket;
  }

  socket = io(url, {
    auth: async (callback) => {
      try {
        const token = await firebaseAuth.currentUser?.getIdToken();
        callback({ token: token ?? "", ...(roomId ? { roomId } : {}) });
      } catch (error) {
        console.error("[Tiempo real] No se pudo obtener el token de sesión.", error);
        callback({ token: "", ...(roomId ? { roomId } : {}) });
      }
    },
    reconnectionAttempts: 3,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });
  return socket;
}

export function desconectar(): void {
  socket?.disconnect();
  socket = null;
}
