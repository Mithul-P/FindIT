import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());
  const [unread, setUnread] = useState(0);

  const refreshUnread = useCallback(async () => {
    if (!getToken()) return setUnread(0);
    try {
      const r = await api.unread();
      setUnread(r.unread);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api
      .me()
      .then(setUser)
      .catch(() => setToken(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!user) return;
    refreshUnread();
    const t = setInterval(refreshUnread, 20000); // poll the bell every 20s
    return () => clearInterval(t);
  }, [user, refreshUnread]);

  // Login, sign-up, email verification and password reset all answer with either
  // a token (signed in) or { verification_required, email } (enter the emailed code).
  const accept = (r) => {
    if (r.access_token) {
      setToken(r.access_token);
      setUser(r.user);
    }
    return r;
  };
  const login = async (creds) => accept(await api.login(creds));
  const register = async (data) => accept(await api.register(data));
  const verifyEmail = async (email, code) => accept(await api.verifyEmail(email, code));
  const resetPassword = async (token, password) => accept(await api.resetPassword(token, password));
  const logout = () => {
    setToken(null);
    setUser(null);
    setUnread(0);
  };

  return (
    <AuthCtx.Provider value={{ user, loading, login, register, verifyEmail, resetPassword, logout, unread, refreshUnread }}>
      {children}
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);
