import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGoogle, signOutAccount } from '../lib/firebase';
import { syncUserProfile } from '../lib/championshipService';
import { soundEngine } from '../lib/soundEngine';
import type { ConnectionStatus } from '../types/arena';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  connectionStatus: ConnectionStatus;
  setConnectionStatus: (status: ConnectionStatus) => void;
  muted: boolean;
  toggleMute: () => void;
  loginWithGoogle: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>(
    typeof navigator !== 'undefined' && !navigator.onLine ? 'reconnecting' : 'online'
  );
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  useEffect(() => {
    const handleOnline = () => setConnectionStatus('online');
    const handleOffline = () => setConnectionStatus('reconnecting');
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          setConnectionStatus('syncing');
          await syncUserProfile(firebaseUser);
          setConnectionStatus('online');
        } catch (err) {
          console.error('Failed to sync user profile:', err);
          setConnectionStatus('online');
        }
      }
    });
    return unsubscribe;
  }, []);

  const loginWithGoogle = async (): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    soundEngine.playClick();
    try {
      await signInWithGoogle();
      soundEngine.playVictoryChord();
      return true;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setAuthError('Janela de login fechada antes da conclusão.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError('O navegador bloqueou o pop-up do Google. Permita pop-ups para entrar.');
      } else {
        setAuthError('Não foi possível autenticar com o Google. Tente novamente.');
      }
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = async () => {
    soundEngine.playClick();
    await signOutAccount();
  };

  const toggleMute = () => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        authLoading,
        authError,
        connectionStatus,
        setConnectionStatus,
        muted,
        toggleMute,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
}

export function useFirebase() {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used within a FirebaseProvider');
  }
  return ctx;
}
