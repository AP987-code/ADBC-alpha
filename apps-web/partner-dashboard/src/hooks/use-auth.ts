import { useState, useEffect } from 'react';
import { getAuthState, setAuth, clearAuth, subscribeAuth } from '../lib/auth-store.ts';
import { api } from '../lib/api.ts';
import { connectSocket, disconnectSocket } from '../lib/socket.ts';

export function useAuth() {
  const [state, setState] = useState(getAuthState);

  useEffect(() => {
    const unsub = subscribeAuth(() => setState(getAuthState()));
    return () => { unsub(); };
  }, []);

  async function login(email: string, password: string) {
    const res = await api.post<{
      access_token: string;
      refresh_token: string;
      expires_in: number;
      user: { id: string; name: string; email: string | null; role: string };
    }>('/auth/login', { email, password });

    setAuth(res, res.user);
    connectSocket(res.access_token);
    return res;
  }

  async function logout() {
    const { refreshToken } = getAuthState();
    if (refreshToken) {
      await api.post('/auth/logout', { refresh_token: refreshToken }).catch(() => {});
    }
    disconnectSocket();
    clearAuth();
  }

  return { ...state, login, logout, isAuthenticated: !!state.accessToken };
}
