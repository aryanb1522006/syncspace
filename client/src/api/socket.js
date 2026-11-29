import { baseUrl } from './http.js';

const socketUrl = import.meta.env.VITE_SOCKET_URL?.trim()
  || new URL(baseUrl, window.location.origin).origin;

let socket = null;

// socket.io-client is only needed on the team workspace, so it is loaded on
// first use instead of being part of the main bundle.
export async function getSocket() {
  if (socket) return socket;
  const { io } = await import('socket.io-client');
  socket ??= io(socketUrl, {
    autoConnect: false,
    auth: (callback) => callback({ token: localStorage.getItem('syncspace-token') })
  });
  return socket;
}
