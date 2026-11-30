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

  const login = async (creds) => {
    const r = await api.login(creds);
    setToken(r.access_token);
    setUser(r.user);
    return r.user;
  };
  const register = async (data) => {
    const r = await api.register(data);
    setToken(r.access_token);
    setUser(r.user);
    return r.user;
  };
  const logout = () => {
    setToken(null);
    setUser(null);
    setUnread(0);
  };

  return (
    <AuthCtx.Provider value={{ user, loading, login, register, logout, unread, refreshUnread }}>
      {children}
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);
