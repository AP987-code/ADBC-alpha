type AuthState = {
  accessToken: string | null;
  refreshToken: string | null;
  user: { id: string; name: string; email: string | null; role: string } | null;
};

const listeners = new Set<() => void>();

let state: AuthState = {
  accessToken: localStorage.getItem('access_token'),
  refreshToken: localStorage.getItem('refresh_token'),
  user: JSON.parse(localStorage.getItem('user') ?? 'null') as AuthState['user'],
};

export function getAuthState(): AuthState {
  return state;
}

export function setAuth(
  tokens: { access_token: string; refresh_token: string; expires_in: number },
  user: AuthState['user'],
) {
  localStorage.setItem('access_token', tokens.access_token);
  localStorage.setItem('refresh_token', tokens.refresh_token);
  localStorage.setItem('user', JSON.stringify(user));
  state = { accessToken: tokens.access_token, refreshToken: tokens.refresh_token, user };
  listeners.forEach((l) => l());
}

export function clearAuth() {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('user');
  state = { accessToken: null, refreshToken: null, user: null };
  listeners.forEach((l) => l());
}

export function subscribeAuth(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function isAuthenticated(): boolean {
  return !!state.accessToken;
}
