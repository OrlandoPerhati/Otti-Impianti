import 'react-native-url-polyfill/auto';
import { authStorage } from './authStorage';
import { AppState, Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(url && publishableKey);

export const supabase = createClient(
  url || 'https://example.supabase.co',
  publishableKey || 'demo-public-key',
  {
    auth: {
      ...(authStorage ? { storage: authStorage } : {}),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: "pkce"
    }
  }
);

export const demoMode =
  process.env.EXPO_PUBLIC_DEMO_MODE === 'true';

// Keep real Supabase sessions refreshed while the native app is active.
// Expo Go full bundle reloads can still reset demo-only state; real auth persists.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
