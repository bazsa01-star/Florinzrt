import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { User, Session } from '@supabase/supabase-js';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  userRoles: string[];
  hasRole: (role: string) => boolean;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let generation = 0;
    let lastUserId: string | null = null;
    let pending: ReturnType<typeof setTimeout> | undefined;

    const applySession = (next: Session | null) => {
      const current = ++generation;
      if (pending !== undefined) clearTimeout(pending);
      setSession(next);
      setUser(next?.user ?? null);
      const nextId = next?.user?.id ?? null;
      const changed = nextId !== lastUserId;
      lastUserId = nextId;
      if (changed || !nextId) {
        setUserRoles([]);
        setLoading(Boolean(nextId));
      }
      if (!next?.user) return;

      // Avoid async Supabase calls inside the auth-state callback.
      pending = setTimeout(async () => {
        try {
          const { data: roles, error } = await supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', next.user.id);
          if (active && current === generation) {
            setUserRoles(error ? [] : roles?.map(r => r.role) ?? []);
          }
        } catch {
          // Fail closed: no roles are granted when the request fails.
          if (active && current === generation) setUserRoles([]);
        } finally {
          if (active && current === generation) setLoading(false);
        }
      }, 0);
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, next) => { if (active) applySession(next); }
    );

    const initialGeneration = generation;
    supabase.auth.getSession().then(({ data: { session: initial } }) => {
      if (active && generation === initialGeneration) applySession(initial);
    }).catch(() => {
      if (active && generation === initialGeneration) applySession(null);
    });

    return () => {
      active = false;
      generation++;
      if (pending !== undefined) clearTimeout(pending);
      subscription.unsubscribe();
    };
  }, []);

  const hasRole = (role: string) => userRoles.includes(role);

  return (
    <AuthContext.Provider value={{ user, session, userRoles, hasRole, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
