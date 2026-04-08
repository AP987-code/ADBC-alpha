import { io, type Socket } from 'socket.io-client';
import { getAuthState } from './auth-store.ts';

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    const { accessToken } = getAuthState();
    socket = io(window.location.origin, {
      path: '/socket.io',
      auth: { token: accessToken },
      transports: ['websocket'],
      autoConnect: false,
    });
  }
  return socket;
}

export function connectSocket(token: string) {
  const s = getSocket();
  s.auth = { token };
  s.connect();
  return s;
}

export function disconnectSocket() {
  socket?.disconnect();
  socket = null;
}
