import { createContext, useContext, useEffect, useState } from "react";
import { api, getToken, setToken } from "./api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!getToken());

  useEffect(() => {
    if (!getToken()) return;
    api
      .me()
      .then(setUser)
      .catch(() => {}) // an expired login signs itself out below; anything else keeps the token for next time
      .finally(() => setLoading(false));
  }, []);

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
  };

  useEffect(() => {
    window.addEventListener("findit:signed-out", logout);
    return () => window.removeEventListener("findit:signed-out", logout);
  }, []);

  return (
    <AuthCtx.Provider value={{ user, loading, login, register, verifyEmail, resetPassword, logout }}>
      {children}
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);
