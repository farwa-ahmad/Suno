/** Firebase anonymous sign-in. Every person gets their own account; the backend keys all their data by its uid. */
import { getApps, initializeApp, type FirebaseOptions } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';

export async function firebaseSignIn(options: FirebaseOptions): Promise<User> {
  const app = getApps()[0] ?? initializeApp(options);
  const auth = getAuth(app);
  // Reuse the account this browser already has (Firebase keeps it in IndexedDB).
  const existing = await new Promise<User | null>((resolve) => {
    const stop = onAuthStateChanged(auth, (user) => {
      stop();
      resolve(user);
    });
  });
  if (existing) return existing;
  return (await signInAnonymously(auth)).user;
}
