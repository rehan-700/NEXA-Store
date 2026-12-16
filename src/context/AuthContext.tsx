import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  claimOwnerAdminDoc,
  fetchMyAdminInvite,
  upsertUserProfile,
} from '../lib/storeService';
import type { AdminUser, UserProfile } from '../types/store';

export const DESIGNATED_OWNER_EMAILS = [
  'khanrehanmd.123@gmail.com',
  'khanrehanmd.780@gmail.com',
] as const;

export function isDesignatedOwnerEmail(email?: string | null): boolean {
  if (!email) return false;
  return DESIGNATED_OWNER_EMAILS.includes(email.trim().toLowerCase() as (typeof DESIGNATED_OWNER_EMAILS)[number]);
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  adminRecord: AdminUser | null;
  isAdmin: boolean;
  isOwner: boolean;
  authReady: boolean;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  sendVerification: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  changeUserPassword: (currentPassword: string, newPassword: string) => Promise<void>;
  refreshUserSession: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [, setSessionTick] = useState(0);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminRecord, setAdminRecord] = useState<AdminUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const signingUpRef = useRef(false);
  const inFlightSyncRef = useRef<Map<string, Promise<void>>>(new Map());

  const loadUserRecords = useCallback(async (firebaseUser: User) => {
    const existingSync = inFlightSyncRef.current.get(firebaseUser.uid);
    if (existingSync) {
      await existingSync;
      return;
    }

    const syncPromise = (async () => {
      const userPath = `users/${firebaseUser.uid}`;
      try {
        const snap = await getDoc(doc(db, 'users', firebaseUser.uid));
        if (snap.exists()) {
          const existingData = snap.data() as UserProfile;
          const resolvedName = firebaseUser.displayName?.trim();
          const needsNameSync = Boolean(resolvedName && existingData.fullName === 'Customer');
          const needsVerifiedSync = Boolean(existingData.emailVerified) !== firebaseUser.emailVerified;

          if (needsNameSync || needsVerifiedSync) {
            await upsertUserProfile(
              {
                uid: firebaseUser.uid,
                fullName: needsNameSync ? (resolvedName as string) : existingData.fullName,
                email: existingData.email,
                phone: existingData.phone,
                emailVerified: firebaseUser.emailVerified,
              },
              false,
            );
            const updatedSnap = await getDoc(doc(db, 'users', firebaseUser.uid));
            setProfile(updatedSnap.exists() ? (updatedSnap.data() as UserProfile) : existingData);
          } else {
            setProfile(existingData);
          }
        } else {
          const newProfile = {
            uid: firebaseUser.uid,
            fullName: firebaseUser.displayName?.trim() || 'Customer',
            email: (firebaseUser.email || '').trim().toLowerCase(),
            phone: '',
            emailVerified: firebaseUser.emailVerified,
          };
          await upsertUserProfile(newProfile, true);
          const createdSnap = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (createdSnap.exists()) {
            setProfile(createdSnap.data() as UserProfile);
          }
        }
      } catch (error) {
        if (error instanceof Error && error.message.startsWith('{"error":')) {
          throw error;
        }
        handleFirestoreError(error, OperationType.GET, userPath);
      }

      if (firebaseUser.emailVerified) {
        const normalizedEmail = (firebaseUser.email || '').trim().toLowerCase();
        try {
          const tokenResult = await firebaseUser.getIdTokenResult();
          if (!tokenResult.claims.email_verified) {
            await firebaseUser.getIdToken(true);
            await new Promise((resolve) => setTimeout(resolve, 350));
          }

          const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
          if (adminSnap.exists()) {
            setAdminRecord(adminSnap.data() as AdminUser);
          } else if (isDesignatedOwnerEmail(normalizedEmail)) {
            const claimed = await claimOwnerAdminDoc(
              firebaseUser.uid,
              normalizedEmail,
              firebaseUser.displayName?.trim() || 'Store Owner',
              'owner',
            );
            setAdminRecord(claimed);
          } else {
            const invite = await fetchMyAdminInvite(normalizedEmail);
            if (invite) {
              const claimed = await claimOwnerAdminDoc(
                firebaseUser.uid,
                normalizedEmail,
                firebaseUser.displayName?.trim() || 'Store Admin',
                invite.role,
              );
              setAdminRecord(claimed);
            } else {
              setAdminRecord(null);
            }
          }
        } catch {
          // Non-admin customers do not have an admins/{uid} doc; fallback for designated owners
          if (isDesignatedOwnerEmail(normalizedEmail)) {
            setAdminRecord({
              uid: firebaseUser.uid,
              email: normalizedEmail,
              fullName: firebaseUser.displayName?.trim() || 'Store Owner',
              role: 'owner',
            });
          } else {
            setAdminRecord(null);
          }
        }
      } else {
        setAdminRecord(null);
      }
    })();

    inFlightSyncRef.current.set(firebaseUser.uid, syncPromise);
    try {
      await syncPromise;
    } finally {
      inFlightSyncRef.current.delete(firebaseUser.uid);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        if (!signingUpRef.current) {
          try {
            await loadUserRecords(firebaseUser);
          } catch (err) {
            console.error(err);
          }
        }
      } else {
        setProfile(null);
        setAdminRecord(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadUserRecords]);

  const signUpWithEmail = async (fullName: string, email: string, password: string) => {
    signingUpRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: fullName.trim() });
      await sendEmailVerification(cred.user);
      await upsertUserProfile(
        {
          uid: cred.user.uid,
          fullName: fullName.trim(),
          email: email.trim().toLowerCase(),
          phone: '',
          emailVerified: cred.user.emailVerified,
        },
        true,
      );
      await loadUserRecords(cred.user);
    } finally {
      signingUpRef.current = false;
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  };

  const signInWithGoogle = async () => {
    const cred = await signInWithPopup(auth, googleProvider);
    await loadUserRecords(cred.user);
  };

  const sendVerification = async () => {
    if (!auth.currentUser) throw new Error('No active session.');
    await sendEmailVerification(auth.currentUser);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const changeUserPassword = async (currentPassword: string, newPassword: string) => {
    const current = auth.currentUser;
    if (!current || !current.email) {
      throw new Error('Password updates require an active email sign-in session.');
    }
    const credential = EmailAuthProvider.credential(current.email, currentPassword);
    await reauthenticateWithCredential(current, credential);
    await updatePassword(current, newPassword);
  };

  const refreshUserSession = async () => {
    const current = auth.currentUser;
    if (!current) return;
    await current.reload();
    await current.getIdToken(true);
    await new Promise((resolve) => setTimeout(resolve, 350));
    setUser(auth.currentUser);
    setSessionTick((t) => t + 1);
    await loadUserRecords(current);
  };

  const refreshProfile = async () => {
    if (!auth.currentUser) return;
    await loadUserRecords(auth.currentUser);
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setAdminRecord(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        adminRecord,
        isAdmin: Boolean(user?.emailVerified && (adminRecord || isDesignatedOwnerEmail(user?.email))),
        isOwner: Boolean(
          user?.emailVerified &&
            (adminRecord?.role === 'owner' || isDesignatedOwnerEmail(user?.email)),
        ),
        authReady,
        signUpWithEmail,
        signInWithEmail,
        signInWithGoogle,
        sendVerification,
        resetPassword,
        changeUserPassword,
        refreshUserSession,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
