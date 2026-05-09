"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";
import { getMe } from "@/lib/api-client";
import { authClient } from "@/lib/neon-auth";
import type { UserRole } from "@/types";

type User = {
  id: string;
  tenant_id: string;
  role: UserRole;
  name?: string;
  email?: string;
  class_name?: string | null;
  section?: string | null;
};

type AuthContextValue = {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  isLoading: true,
  isAuthenticated: false,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const { data: session, isPending } = authClient.useSession();

  useEffect(() => {
    let cancelled = false;

    if (isPending) {
      setIsLoading(true);
      return;
    }

    if (!session) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    getMe()
      .then(({ data }) => {
        if (!cancelled) {
          setUser(data as User);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [session, isPending]);

  return (
    <AuthContext.Provider value={{ user, isLoading, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
