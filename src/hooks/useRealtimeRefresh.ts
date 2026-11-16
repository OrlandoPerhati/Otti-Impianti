import { useEffect } from 'react';
import { demoMode, supabase } from '@/lib/supabase';

export function useRealtimeRefresh(name: string, tables: string[], onChange: () => void) {
  useEffect(() => {
    if (demoMode) return;
    let channel = supabase.channel(`ottoimpianti-${name}-${Math.random().toString(36).slice(2)}`);
    for (const table of tables) {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => onChange());
    }
    channel.subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [name, onChange, tables.join('|')]);
}
