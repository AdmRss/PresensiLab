import AsyncStorage from '@react-native-async-storage/async-storage';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { getFirebase } from '@/lib/firebase';

// Role/course scope (A-004). Roles come only from scope documents written by the backend or the
// operator seed; choosing a role in the UI is not a grant. Every signed-in user with a profile
// can act as Praktikan (possibly without a lab yet).

export type Role = 'aslab' | 'asprak' | 'praktikan';
export type ScopeDoc = { id: string; courseId: string; labId?: string };

type ScopeContextValue = {
  loaded: boolean;
  roles: Role[];
  activeRole: Role;
  setActiveRole: (role: Role) => void;
  managedCourseIds: string[];
  activeCourseId: string | null; // Aslab's active course
  setActiveCourseId: (courseId: string) => void;
  assignments: ScopeDoc[]; // Asprak
  memberships: ScopeDoc[]; // Praktikan
};

const ScopeContext = createContext<ScopeContextValue | null>(null);

type StoredScope = { role?: Role; courseId?: string };
const storageKeyFor = (uid: string) => `presensilab:${uid}:scope`;
const NO_DOCS: Partial<
  Record<'course_managers' | 'assistant_assignments' | 'student_memberships', ScopeDoc[]>
> = {};

const SCOPE_COLLECTIONS = [
  'course_managers',
  'assistant_assignments',
  'student_memberships',
] as const;
type ScopeCollection = (typeof SCOPE_COLLECTIONS)[number];

export function ScopeProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();
  const uid = status === 'ready' ? (user?.uid ?? null) : null;
  // Both states are tagged with the uid they belong to, so a user switch never mixes scopes.
  const [docsState, setDocsState] = useState<{
    uid: string;
    docs: Partial<Record<ScopeCollection, ScopeDoc[]>>;
  } | null>(null);
  const [storedState, setStoredState] = useState<{
    uid: string;
    value: StoredScope;
  } | null>(null);

  // "My scopes" queries (DATA_MODEL §3): uid == me and active == true.
  useEffect(() => {
    if (!uid) return;
    const { db } = getFirebase();
    const update = (name: ScopeCollection, list: ScopeDoc[]) =>
      setDocsState((prev) => ({
        uid,
        docs: { ...(prev?.uid === uid ? prev.docs : {}), [name]: list },
      }));
    const unsubscribers = SCOPE_COLLECTIONS.map((name) =>
      onSnapshot(
        query(collection(db, name), where('uid', '==', uid), where('active', '==', true)),
        (snap) =>
          update(
            name,
            snap.docs.map((d) => ({
              id: d.id,
              courseId: d.get('courseId'),
              labId: d.get('labId'),
            })),
          ),
        () => update(name, []),
      ),
    );
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [uid]);

  // Last chosen role and course, per user.
  useEffect(() => {
    if (!uid) return;
    AsyncStorage.getItem(storageKeyFor(uid))
      .then((raw) =>
        setStoredState({
          uid,
          value: raw ? (JSON.parse(raw) as StoredScope) : {},
        }),
      )
      .catch(() => setStoredState({ uid, value: {} }));
  }, [uid]);

  const persist = useCallback(
    (next: StoredScope) => {
      if (!uid) return;
      setStoredState((prev) => {
        const merged = { ...(prev?.uid === uid ? prev.value : {}), ...next };
        AsyncStorage.setItem(storageKeyFor(uid), JSON.stringify(merged)).catch(() => undefined);
        return { uid, value: merged };
      });
    },
    [uid],
  );

  const docs = docsState && docsState.uid === uid ? docsState.docs : NO_DOCS;
  const stored = storedState && storedState.uid === uid ? storedState.value : null;

  const value = useMemo<ScopeContextValue>(() => {
    const managers = docs.course_managers ?? [];
    const assignments = docs.assistant_assignments ?? [];
    const memberships = docs.student_memberships ?? [];
    const loaded = stored !== null && SCOPE_COLLECTIONS.every((name) => docs[name] !== undefined);
    const roles: Role[] = [
      ...(managers.length ? ['aslab' as const] : []),
      ...(assignments.length ? ['asprak' as const] : []),
      'praktikan',
    ];
    const activeRole = stored?.role && roles.includes(stored.role) ? stored.role : roles[0]!;
    const managedCourseIds = [...new Set(managers.map((m) => m.courseId))].sort();
    const activeCourseId =
      stored?.courseId && managedCourseIds.includes(stored.courseId)
        ? stored.courseId
        : (managedCourseIds[0] ?? null);
    return {
      loaded,
      roles,
      activeRole,
      setActiveRole: (role) => persist({ role }),
      managedCourseIds,
      activeCourseId,
      setActiveCourseId: (courseId) => persist({ courseId }),
      assignments,
      memberships,
    };
  }, [docs, stored, persist]);

  return <ScopeContext.Provider value={value}>{children}</ScopeContext.Provider>;
}

export function useScope() {
  const ctx = useContext(ScopeContext);
  if (!ctx) throw new Error('useScope must be used inside ScopeProvider');
  return ctx;
}
