'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { authReturnPath } from '@/lib/authReturn';
import { supabase } from '@/lib/supabase';
import { API_URL, SUPABASE_URL, TEST_MODE } from '@/lib/env';
import type { User, Session, AuthError, AuthChangeEvent } from '@supabase/supabase-js';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signUp: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  signIn: (email: string, password: string) => Promise<{ error: AuthError | null }>;
  sendMagicLink: (email: string, returnTo?: string) => Promise<{ error: AuthError | null }>;
  signInWithGoogle: () => Promise<{ error: AuthError | null }>;
  resetPassword: (email: string) => Promise<{ error: AuthError | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Clear the custom localStorage keys that ApiClient uses as a fast-path auth
 * header. These are written manually (not managed by @supabase/ssr, which uses
 * cookies), so supabase.auth.signOut() does not remove them. Left behind, a
 * still-unexpired token from a previous user would keep being sent — a
 * cross-account exposure risk on shared browsers. Clear them on every auth
 * transition so the next request re-derives the token from the live session.
 */
function clearFastPathAuthTokens() {
  if (typeof window === 'undefined') return;
  try {
    const ref = SUPABASE_URL.match(/\/\/([^.]+)\./)?.[1] || '';
    if (ref) localStorage.removeItem(`sb-${ref}-auth-token`);
    localStorage.removeItem('supabase.auth.token');
  } catch {
    /* ignore */
  }
}

function callbackUrl(returnTo?: string) {
  const { origin, pathname } = window.location;
  const url = new URL('/auth/callback', origin);
  const template = new URLSearchParams(window.location.search).get('template');
  const destination = pathname.endsWith('/report') && template === 'ford_global_8d'
    ? pathname + '?template=ford_global_8d' : pathname;
  const next = authReturnPath(returnTo ?? destination);
  if (next !== '/dashboard') url.searchParams.set('next', next);
  return url.toString();
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // E2E test bypass: if a test session is injected via addInitScript,
    // use it directly instead of going through Supabase auth.
    if (TEST_MODE && typeof window !== 'undefined' && (window as any).__GRAVIX_TEST_SESSION__) {
      const testSession = (window as any).__GRAVIX_TEST_SESSION__ as Session;
      setSession(testSession);
      setUser(testSession.user);
      setLoading(false);
      return;
    }

    if (!supabase) {
      setSession(null);
      setUser(null);
      setLoading(false);
      return;
    }

    supabase.auth.getSession().then(({ data }: { data: { session: Session | null } }) => {
      const session = data.session;
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);

      // On any sign-in/sign-out transition, drop stale fast-path tokens so a
      // previous user's token can't be reused. The next API call re-derives the
      // current user's token via the slow path and backfills it.
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        clearFastPathAuthTokens();
      }

      // Redirect to dashboard on sign in (handles both password and OAuth)
      if (event === 'SIGNED_IN' && session) {
        // Use setTimeout to let Supabase finish URL cleanup first
        setTimeout(() => {
          const path = window.location.pathname;
          if (path === '/' || path === '') {
            window.location.href = '/dashboard';
          }
        }, 100);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const maybeHoldoutTestAuth = async (email: string): Promise<{ error: AuthError | null } | null> => {
    const normalized = email.trim().toLowerCase();
    const isAllowed = normalized.startsWith('test-') && normalized.endsWith('@gravix.com');
    if (!TEST_MODE || !isAllowed) return null;

    try {
      const res = await fetch(`${API_URL}/api/auth/test/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalized, mode: 'signin' }),
      });
      if (!res.ok) {
        return { error: { message: 'Test auth unavailable' } as AuthError };
      }

      const json = await res.json();
      const accessToken = json.access_token as string;
      const userId = json.user?.id as string;
      const plan = (json.plan || 'free') as string;

      const fakeSession = {
        access_token: accessToken,
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: 'holdout-refresh-token',
        user: {
          id: userId,
          email: normalized,
          app_metadata: { provider: 'holdout-test' },
          user_metadata: { plan, holdout_test: true },
          aud: 'authenticated',
          role: 'authenticated',
          created_at: new Date().toISOString(),
        },
      } as Session;

      // Keep compatibility with existing AuthContext bypass
      (window as any).__GRAVIX_TEST_SESSION__ = fakeSession;

      // Keep compatibility with ApiClient localStorage fast-path auth header
      const ref = SUPABASE_URL.match(/\/\/([^.]+)\./)?.[1] || '';
      if (ref) {
        localStorage.setItem(
          `sb-${ref}-auth-token`,
          JSON.stringify({
            access_token: accessToken,
            expires_at: fakeSession.expires_at,
            token_type: 'bearer',
          })
        );
      }

      setSession(fakeSession);
      setUser(fakeSession.user as User);
      setLoading(false);

      return { error: null };
    } catch {
      return { error: { message: 'Test auth failed' } as AuthError };
    }
  };

  const signUp = async (email: string, password: string) => {
    const test = await maybeHoldoutTestAuth(email);
    if (test) return test;

    if (!supabase) return { error: { message: 'Authentication is unavailable. Please try again later.' } as AuthError };
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: callbackUrl(),
      },
    });
    return { error };
  };

  const signIn = async (email: string, password: string) => {
    const test = await maybeHoldoutTestAuth(email);
    if (test) return test;

    if (!supabase) return { error: { message: 'Authentication is unavailable. Please try again later.' } as AuthError };
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    return { error };
  };

  const sendMagicLink = async (email: string, returnTo?: string) => {
    if (!supabase) return { error: { message: 'Authentication is unavailable. Please try again later.' } as AuthError };
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: callbackUrl(returnTo) },
    });
    return { error };
  };

  const signInWithGoogle = async () => {
    if (!supabase) return { error: { message: 'Authentication is unavailable. Please try again later.' } as AuthError };
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callbackUrl(),
      },
    });
    return { error };
  };

  const resetPassword = async (email: string) => {
    if (!supabase) return { error: { message: 'Authentication is unavailable. Please try again later.' } as AuthError };
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      // After verifying the recovery token, route user to the password reset UI.
      redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset`,
    });
    return { error };
  };

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // noop
    }
    if (typeof window !== 'undefined') {
      delete (window as any).__GRAVIX_TEST_SESSION__;
    }
    clearFastPathAuthTokens();
    window.location.href = '/';
  };

  return (
    <AuthContext.Provider
      value={{ user, session, loading, signUp, signIn, sendMagicLink, signInWithGoogle, resetPassword, signOut }}
    >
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
