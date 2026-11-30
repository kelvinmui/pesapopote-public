import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';

import {api, clearToken, loadToken, saveToken, type Profile} from '../api/client';
import {devShot} from '../dev/shot';

type AuthState =
  | {status: 'loading'}
  | {status: 'signed-out'}
  | {status: 'signed-in'; token: string; profile: Profile};

const AuthContext = createContext<{
  state: AuthState;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}>({
  state: {status: 'loading'},
  signIn: async () => {},
  signOut: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({children}: {children: React.ReactNode}) {
  const [state, setState] = useState<AuthState>({status: 'loading'});

  useEffect(() => {
    let cancelled = false;
    async function restore() {
      if (devShot && 'token' in devShot) {
        await (devShot.token ? saveToken(devShot.token) : clearToken());
      }
      const token = await loadToken();
      if (!token) {
        if (!cancelled) {
          setState({status: 'signed-out'});
        }
        return;
      }
      try {
        const profile = await api.me(token);
        if (!cancelled) {
          setState({status: 'signed-in', token, profile});
        }
      } catch {
        await clearToken();
        if (!cancelled) {
          setState({status: 'signed-out'});
        }
      }
    }
    void restore();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (token: string) => {
    await saveToken(token);
    const profile = await api.me(token);
    setState({status: 'signed-in', token, profile});
  }, []);

  const signOut = useCallback(async () => {
    await clearToken();
    setState({status: 'signed-out'});
  }, []);

  const refreshProfile = useCallback(async () => {
    setState(current => {
      if (current.status !== 'signed-in') {
        return current;
      }
      void api.me(current.token).then(profile => {
        setState({status: 'signed-in', token: current.token, profile});
      });
      return current;
    });
  }, []);

  return (
    <AuthContext.Provider value={{state, signIn, signOut, refreshProfile}}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
