import { io } from "socket.io-client";

const SOCKET_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://localhost:5000/api"
).replace(/\/api\/?$/, "");

export const connectSocket = (token) => {
  return io(SOCKET_URL, {
    auth: {
      token
    }
  });
};
