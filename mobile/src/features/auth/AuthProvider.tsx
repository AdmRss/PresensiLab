import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { unregisterDevice } from '@/features/push/registration';
import { apiCommand, type CommandOptions } from '@/lib/api';
import { getFirebase } from '@/lib/firebase';

export type Profile = {
  uid: string;
  nim: string;
  name: string;
  email: string | null;
};

// loading: waiting for Firebase; signedOut; registering: account created, profile being
// initialized; needsProfile: signed in without a profile (init failed earlier); ready;
// profileError: the profile could not be read.
export type AuthStatus =
  'loading' | 'signedOut' | 'registering' | 'needsProfile' | 'ready' | 'profileError';

type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
  profile: Profile | null;
  signIn: (options: CommandOptions, email: string, password: string) => Promise<void>;
  register: (
    options: CommandOptions,
    input: { email: string; password: string; nim: string; name: string },
  ) => Promise<void>;
  initializeProfile: (
    options: CommandOptions,
    input: { nim: string; name: string },
  ) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { auth, db } = getFirebase();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  // Profile state is tagged with its uid so a user switch never shows the previous profile.
  const [profileState, setProfileState] = useState<{
    uid: string;
    profile: Profile | null;
    error: boolean;
  } | null>(null);
  const [registering, setRegistering] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (next) => setUser(next)), [auth]);

  // Own profile listener (rules allow users/{uid} for its owner only).
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        const d = snap.data();
        setProfileState({
          uid,
          profile: d ? { uid, nim: d.nim, name: d.name, email: d.email ?? null } : null,
          error: false,
        });
      },
      () => setProfileState({ uid, profile: null, error: true }),
    );
  }, [db, uid]);

  const currentProfile = profileState && profileState.uid === uid ? profileState : null;
  const profile = currentProfile ? currentProfile.profile : undefined;
  const profileError = currentProfile?.error ?? false;

  const initializeProfile = useCallback(
    async (options: CommandOptions, input: { nim: string; name: string }) => {
      await apiCommand<Profile>('POST', '/profiles/initialize', input, options);
    },
    [],
  );

  const register = useCallback(
    async (
      options: CommandOptions,
      input: { email: string; password: string; nim: string; name: string },
    ) => {
      setRegistering(true);
      try {
        await createUserWithEmailAndPassword(auth, input.email.trim(), input.password);
        // If this fails the account exists without a profile; the app then shows "Lengkapi profil".
        await initializeProfile(options, { nim: input.nim, name: input.name });
      } finally {
        setRegistering(false);
      }
    },
    [auth, initializeProfile],
  );

  const signIn = useCallback(
    async (_options: CommandOptions, email: string, password: string) => {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    },
    [auth],
  );

  // NOT-003-AC02: detach this device's push token while the ID token is still valid (bounded,
  // never blocks), then sign out.
  const signOut = useCallback(async () => {
    await unregisterDevice();
    await firebaseSignOut(auth);
  }, [auth]);

  const status: AuthStatus = useMemo(() => {
    if (user === undefined) return 'loading';
    if (user === null) return 'signedOut';
    if (registering) return 'registering';
    if (profileError) return 'profileError';
    if (profile === undefined) return 'loading';
    return profile ? 'ready' : 'needsProfile';
  }, [user, registering, profileError, profile]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user: user ?? null,
      profile: profile ?? null,
      signIn,
      register,
      initializeProfile,
      signOut,
    }),
    [status, user, profile, signIn, register, initializeProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
