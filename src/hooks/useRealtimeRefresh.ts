import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { demoMode, supabase } from '@/lib/supabase';

export function useRealtimeRefresh(name: string, tables: string[], onChange: () => void) {
  const latest = useRef(onChange);
  latest.current = onChange;
  const tableKey = tables.join('|');
  useEffect(() => {
    if (demoMode) return;
    let alive = true, subscribed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (!alive || timer) return;
      if (Platform.OS === 'web' ? document.visibilityState !== 'visible' : AppState.currentState !== 'active') return;
      // Several rows may change in one transaction. Fetch the authorized current
      // view once instead of issuing one request per notification.
      timer = setTimeout(() => {
        timer = undefined;
        void Promise.resolve().then(() => {if (alive) return latest.current();}).catch(() => {});
      }, 250);
    };
    let channel = supabase.channel(`ottoimpianti-${name}-${Math.random().toString(36).slice(2)}`);
    for (const table of tableKey.split('|').filter(Boolean)) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh);
    }
    channel.subscribe(status => {
      if (status === 'SUBSCRIBED') {
        if (subscribed) refresh(); // Catch changes missed during reconnect.
        subscribed = true;
      }
    });
    const appState = AppState.addEventListener('change', state => {if (state === 'active') refresh();});
    if (Platform.OS === 'web') {
      document.addEventListener('visibilitychange', refresh);
      window.addEventListener('online', refresh);
    }
    return () => {
      alive = false; clearTimeout(timer); appState.remove();
      if (Platform.OS === 'web') {
        document.removeEventListener('visibilitychange', refresh);
        window.removeEventListener('online', refresh);
      }
      void supabase.removeChannel(channel).catch(() => {});
    };
  }, [name, tableKey]);
}
