import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card, DangerButton, PasswordField, PrimaryButton } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { authErrorMessage } from '@/lib/authErrors';
import { supabase } from '@/lib/supabase';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ChangePasswordScreen() {
  const { colors } = useTheme();
  const styles = useStyles();

  const { user, refreshProfile, signOut } = useAuth();
  const { language, t } = useLanguage();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const labels = language === 'it'
    ? {
        title: 'Cambia password',
        body: 'Per sicurezza devi scegliere una nuova password prima di continuare.',
        password: 'Nuova password',
        confirm: 'Conferma password',
        save: 'Salva password',
        mismatch: 'Le password non corrispondono.',
        weak: 'Usa almeno 8 caratteri ed evita password troppo comuni.',
        error: 'Impossibile aggiornare la password.',
        logout: 'Esci'
      }
    : {
        title: 'Change password',
        body: 'For security, choose a new password before continuing.',
        password: 'New password',
        confirm: 'Confirm password',
        save: 'Save password',
        mismatch: 'The passwords do not match.',
        weak: 'Use at least 8 characters and avoid common passwords.',
        error: 'Could not update the password.',
        logout: 'Log out'
      };

  async function save() {
    if (saving) return;
    setError('');
    if (password.length < 8) {
      setError(labels.weak);
      return;
    }
    if (password !== confirm) {
      setError(labels.mismatch);
      return;
    }

    try {
      setSaving(true);
      const { error: passwordError } = await supabase.auth.updateUser({ password });
      if (passwordError) throw passwordError;
      const { error: rpcError } = await supabase.rpc('complete_password_change');
      if (rpcError) throw rpcError;
      await refreshProfile();
      router.replace('/');
    } catch (e) {
      // Supabase words its errors in English; show known ones in the app's language.
      setError(authErrorMessage(e, t, labels.error));
    } finally {
      setSaving(false);
    }
  }

  async function logout() {
    await signOut();
    router.replace('/login');
  }

  if (!user) {
    router.replace('/login');
    return null;
  }

  return (
    <SafeAreaView style={styles.flex}>
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'web' ? undefined : 'padding'}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card style={styles.card}>
        <Text style={styles.brand}>Otti Impianti</Text>
        <Text style={styles.title}>{labels.title}</Text>
        <Text style={styles.body}>{labels.body}</Text>
        {!!error && <Text accessibilityRole="alert" style={{color: colors.red}}>{error}</Text>}
        <PasswordField label={labels.password} value={password} onChangeText={setPassword} autoComplete="new-password" textContentType="newPassword" maxLength={128} editable={!saving} />
        <PasswordField label={labels.confirm} value={confirm} onChangeText={setConfirm} autoComplete="new-password" textContentType="newPassword" maxLength={128} editable={!saving} onSubmitEditing={save} />
        <PrimaryButton label={labels.save} onPress={save} disabled={saving} />
        <DangerButton subtle icon="logout" label={labels.logout} onPress={logout}/>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: 'transparent' },
  content: { flexGrow: 1, maxWidth: 520, width: '100%', alignSelf: 'center', padding: 20, justifyContent: 'center' },
  card: { gap: 14, padding: 20 },
  brand: { color: colors.blue, fontWeight: '900', fontSize: 17 },
  title: { color: colors.text, fontWeight: '900', fontSize: 30 },
  body: { color: colors.muted, lineHeight: 21, marginBottom: 4 },
  logout: { color: colors.blue, textAlign: 'center', fontWeight: '800', paddingVertical: 12 }
}));
