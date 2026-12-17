import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  claimOwnerAdminDoc,
  fetchMyAdminInvite,
  hashEmailToInviteId,
  upsertUserProfile,
} from '../lib/storeService';
import type { AdminInvite, AdminUser, UserProfile } from '../types/store';
import { isValidRealEmail } from '../utils/security';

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
  authRedirectError: string | null;
  clearAuthRedirectError: () => void;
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

export function formatGoogleAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/unauthorized-domain') {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Domain "${host}" is not authorized in Firebase Authentication. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains.`;
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Google Sign-In is not enabled in Firebase Console → Authentication → Sign-in method.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using a different sign-in method. Sign in with Email & Password instead.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Browser blocked the Google pop-up window. Redirecting to Google Sign-In...';
  }
  return 'Google sign-in could not be completed. Please try again.';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [sessionTick, setSessionTick] = useState(0);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [adminRecord, setAdminRecord] = useState<AdminUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authRedirectError, setAuthRedirectError] = useState<string | null>(null);
  const signingUpRef = useRef(false);
  const inFlightSyncRef = useRef<Map<string, Promise<void>>>(new Map());

  const loadUserRecords = useCallback(async (firebaseUser: User) => {
    const existingSync = inFlightSyncRef.current.get(firebaseUser.uid);
    if (existingSync) {
      await existingSync;
      return;
    }

    const syncPromise = (async () => {
      const normalizedAuthEmail = (firebaseUser.email || '').trim().toLowerCase();
      if (!isValidRealEmail(normalizedAuthEmail)) {
        await signOut(auth);
        setProfile(null);
        setAdminRecord(null);
        setAuthRedirectError('Temporary, disposable, or fake email addresses are not permitted on NEXA Store.');
        return;
      }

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

  // Process any pending Google redirect result and subscribe to auth state
  useEffect(() => {
    let mounted = true;
    getRedirectResult(auth)
      .then((res) => {
        if (mounted && res?.user) {
          void loadUserRecords(res.user).catch((err) => console.error(err));
        }
      })
      .catch((err) => {
        if (mounted) {
          const code = (err as { code?: string })?.code || '';
          if (code && code !== 'auth/no-current-user') {
            setAuthRedirectError(formatGoogleAuthError(err));
          }
        }
      });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!mounted) return;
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
      if (mounted) setAuthReady(true);
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [loadUserRecords]);

  // Real-time admin status synchronization: when an admin promotes a signed-in customer,
  // their session switches to admin automatically without requiring sign-out or page reload.
  useEffect(() => {
    if (!user || !user.emailVerified) {
      return;
    }

    const normalizedEmail = (user.email || '').trim().toLowerCase();
    const unsubAdmin = onSnapshot(
      doc(db, 'admins', user.uid),
      (snap) => {
        if (snap.exists()) {
          setAdminRecord(snap.data() as AdminUser);
        } else if (!isDesignatedOwnerEmail(normalizedEmail)) {
          setAdminRecord(null);
        }
      },
      () => {
        // Ignore transient permission checks before token refresh
      },
    );

    let cancelled = false;
    let unsubInvite: (() => void) | undefined;
    if (normalizedEmail) {
      void hashEmailToInviteId(normalizedEmail).then((inviteId) => {
        if (cancelled) return;
        unsubInvite = onSnapshot(
          doc(db, 'adminInvites', inviteId),
          (snap) => {
            if (snap.exists()) {
              const invite = snap.data() as AdminInvite;
              void claimOwnerAdminDoc(
                user.uid,
                normalizedEmail,
                user.displayName?.trim() || 'Store Admin',
                invite.role,
              )
                .then((claimed) => {
                  if (!cancelled) setAdminRecord(claimed);
                })
                .catch(() => {
                  // Ignore if already claimed concurrently
                });
            }
          },
          () => {
            // Ignore transient permission checks
          },
        );
      });
    }

    return () => {
      cancelled = true;
      unsubAdmin();
      if (unsubInvite) unsubInvite();
    };
  }, [user, user?.uid, user?.emailVerified, sessionTick]);

  const signUpWithEmail = async (fullName: string, email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidRealEmail(cleanEmail)) {
      throw new Error('Temporary, disposable, or fake email addresses are not permitted.');
    }
    signingUpRef.current = true;
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: fullName.trim() });
      await sendEmailVerification(cred.user);
      await upsertUserProfile(
        {
          uid: cred.user.uid,
          fullName: fullName.trim(),
          email: cleanEmail,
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
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidRealEmail(cleanEmail)) {
      throw new Error('Temporary, disposable, or fake email addresses are not permitted.');
    }
    await signInWithEmailAndPassword(auth, cleanEmail, password);
  };

  const signInWithGoogle = async () => {
    setAuthRedirectError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await loadUserRecords(cred.user);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/cancelled-popup-request'
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw err;
    }
  };

  const sendVerification = async () => {
    if (!auth.currentUser) throw new Error('No active session.');
    await sendEmailVerification(auth.currentUser);
  };

  const resetPassword = async (email: string) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!isValidRealEmail(cleanEmail)) {
      throw new Error('Temporary, disposable, or fake email addresses are not permitted.');
    }
    await sendPasswordResetEmail(auth, cleanEmail);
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
        authRedirectError,
        clearAuthRedirectError: () => setAuthRedirectError(null),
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
