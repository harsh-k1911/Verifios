import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import type { Profile } from './types';

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  institutionName: string | null; // for INOs
  loading: boolean; // true until the stored session (and its profile) has been checked
  profileError: string | null; // set when we're signed in but the profile couldn't be loaded
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [institutionName, setInstitutionName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);

  const loadProfile = useCallback(async (s: Session | null) => {
    setProfileError(null);
    if (!s) {
      setProfile(null);
      setInstitutionName(null);
      return;
    }
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', s.user.id).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Your profile was not found. Contact the Veridex administrator.');
      setProfile(data as Profile);

      if (data.role === 'ino') {
        const { data: a, error: e2 } = await supabase
          .from('ino_assignments')
          .select('institutions(name)')
          .eq('user_id', s.user.id)
          .maybeSingle();
        if (e2) throw e2;
        const inst = (a as unknown as { institutions: { name: string } | null } | null)?.institutions;
        setInstitutionName(inst?.name ?? null);
      } else {
        setInstitutionName(null);
      }
    } catch (e) {
      setProfile(null);
      setProfileError((e as { message?: string })?.message ?? 'Could not load your profile.');
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // Token refreshes don't change who the user is — skip the extra profile fetch
      if (event === 'TOKEN_REFRESHED') return;
      // Defer DB calls out of the auth callback (avoids a known supabase-js deadlock)
      setTimeout(() => loadProfile(s), 0);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const value: AuthState = {
    session,
    profile,
    institutionName,
    loading,
    profileError,
    refreshProfile: () => loadProfile(session),
    signOut: async () => {
      await supabase.auth.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

// ---- Hooks used by the navigator's `if` conditions (static API auth flow) ----
export const useIsSignedOut = () => !useAuth().session;
export const useIsStudent = () => useAuth().profile?.role === 'student';
export const useIsIno = () => useAuth().profile?.role === 'ino';
export const useIsOfficer = () => useAuth().profile?.role === 'officer';
export const useIsAdmin = () => useAuth().profile?.role === 'admin';
