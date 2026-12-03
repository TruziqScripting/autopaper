import { useEffect, useRef, useState, type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import type { Store } from '../types';
import { diffIsEmpty, diffStore, fetchRemote, isNetworkError, mergeWithRemote, pushDiff, type SyncPhase } from './cloud';
import { activateOwner } from './storage';
import { supabase } from './supabase';

interface CloudSync {
  email: string | null;
  phase: SyncPhase;
  ready: boolean;
}

export function useCloudSync(
  store: Store,
  setStore: Dispatch<SetStateAction<Store>>,
  notify: (message: string, tone?: 'ok' | 'err') => void,
  persistHold: MutableRefObject<boolean>,
  pushHold: MutableRefObject<boolean>,
): CloudSync {
  const [email, setEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [phase, setPhase] = useState<SyncPhase>('idle');
  const [ready, setReady] = useState(false);
  const storeRef = useRef(store);
  const snapshot = useRef(store);
  const userRef = useRef<string | null>(null);
  const adopted = useRef<string | null>(null);
  const generation = useRef(0);
  const blockPush = useRef(true);
  const pushing = useRef(false);
  const pending = useRef(false);
  const warned = useRef(false);
  const notifyRef = useRef(notify);
  storeRef.current = store;
  notifyRef.current = notify;

  async function flush(uid: string): Promise<void> {
    if (blockPush.current || pushHold.current) return;
    if (pushing.current) {
      pending.current = true;
      return;
    }
    const next = storeRef.current;
    const base = snapshot.current;
    const diff = diffStore(base, next);
    if (diffIsEmpty(diff)) {
      setPhase(navigator.onLine ? 'synced' : 'offline');
      return;
    }
    if (!navigator.onLine) {
      setPhase('offline');
      return;
    }
    pushing.current = true;
    setPhase('saving');
    try {
      await pushDiff(uid, diff, next);
      if (storeRef.current === next) snapshot.current = next;
      else snapshot.current = next;
      if (storeRef.current !== next) pending.current = true;
      setPhase('synced');
      warned.current = false;
    } catch (error) {
      setPhase('offline');
      if (!isNetworkError(error) && !warned.current) {
        warned.current = true;
        notifyRef.current('Synchroniseren is niet gelukt. De gegevens blijven op dit apparaat.', 'err');
      }
    } finally {
      pushing.current = false;
      if (pending.current && userRef.current === uid) {
        pending.current = false;
        await flush(uid);
      }
    }
  }

  useEffect(() => {
    let alive = true;

    const adopt = async (uid: string, gen: number) => {
      persistHold.current = true;
      blockPush.current = true;
      setPhase('saving');
      const { store: local, switched } = activateOwner(uid);
      try {
        const remote = await fetchRemote();
        if (!alive || gen !== generation.current) return;
        const base = switched ? local : storeRef.current;
        const plan = mergeWithRemote(base, remote);
        storeRef.current = plan.store;
        setStore(plan.store);
        const diff = diffStore(plan.baseline, plan.store);
        diff.deleteDocIds = [...new Set([...diff.deleteDocIds, ...plan.removedDocIds])];
        diff.deleteCustomerIds = [...new Set([...diff.deleteCustomerIds, ...plan.removedCustomerIds])];
        try {
          if (!diffIsEmpty(diff)) await pushDiff(uid, diff, plan.store);
          snapshot.current = plan.store;
          if (alive && gen === generation.current) setPhase('synced');
        } catch (error) {
          snapshot.current = plan.baseline;
          if (alive && gen === generation.current) {
            setPhase('offline');
            if (!isNetworkError(error)) notifyRef.current('Synchroniseren is niet gelukt. De gegevens blijven op dit apparaat.', 'err');
          }
        }
      } catch (error) {
        if (!alive || gen !== generation.current) return;
        if (switched) setStore(local);
        snapshot.current = switched ? local : storeRef.current;
        setPhase('offline');
        if (!isNetworkError(error)) notifyRef.current('De cloudgegevens konden niet worden opgehaald.', 'err');
      } finally {
        if (alive && gen === generation.current) {
          adopted.current = uid;
          userRef.current = uid;
          persistHold.current = false;
          blockPush.current = false;
          setUserId(uid);
          setReady(true);
        }
      }
    };

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        window.setTimeout(() => {
          if (alive) setEmail(session?.user.email ?? null);
        }, 0);
        return;
      }
      const gen = ++generation.current;
      window.setTimeout(() => {
        if (!alive || gen !== generation.current) return;
        const nextId = session?.user.id ?? null;
        if (!nextId) {
          userRef.current = null;
          adopted.current = null;
          if (!pushHold.current) persistHold.current = false;
          blockPush.current = true;
          setEmail(null);
          setUserId(null);
          setPhase('idle');
          setReady(true);
          return;
        }
        setEmail(session?.user.email ?? null);
        if (adopted.current === nextId && userRef.current === nextId) return;
        void adopt(nextId, gen);
      }, 0);
    });

    return () => {
      alive = false;
      generation.current += 1;
      data.subscription.unsubscribe();
    };
  }, [persistHold, setStore]);

  useEffect(() => {
    if (!ready || !userId || blockPush.current || pushHold.current) return;
    if (diffIsEmpty(diffStore(snapshot.current, store))) {
      if (snapshot.current !== store) snapshot.current = store;
      return;
    }
    if (!navigator.onLine) {
      setPhase('offline');
      return;
    }
    setPhase('saving');
    const timer = window.setTimeout(() => { void flush(userId); }, 700);
    return () => window.clearTimeout(timer);
  }, [store, userId, ready]);

  useEffect(() => {
    if (!userId) return;
    const onOnline = () => { void flush(userId); };
    const onOffline = () => setPhase('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [userId]);

  return { email, phase, ready };
}
