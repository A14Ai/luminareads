import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";

const AuthCtx = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMe = useCallback(async () => {
    const tok = localStorage.getItem("lr_token");
    if (!tok) { setLoading(false); return; }
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
    } catch {
      localStorage.removeItem("lr_token");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchMe(); }, [fetchMe]);

  const login = async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("lr_token", data.token);
    setUser(data.user);
    return data.user;
  };

  const signup = async (email, name, password) => {
    const { data } = await api.post("/auth/signup", { email, name, password });
    localStorage.setItem("lr_token", data.token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem("lr_token");
    setUser(null);
  };

  const refreshUser = fetchMe;

  return (
    <AuthCtx.Provider value={{ user, setUser, login, signup, logout, loading, refreshUser }}>
      {children}
    </AuthCtx.Provider>
  );
};

export const useAuth = () => useContext(AuthCtx);
