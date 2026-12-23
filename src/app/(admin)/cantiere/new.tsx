import { useUpdateBlocker } from "@/hooks/useUpdateBlocker";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from "react-native";
import { Alert } from "@/lib/alert";
import { AppText as Text } from "@/components/AppText";
import { router } from 'expo-router';
import { goBack } from '@/lib/navigation';
import {
  Card,
  Field,
  PrimaryButton,
  Screen
} from '@/components/ui';
import { useLanguage } from '@/context/LanguageContext';
import { errorMessage } from '@/lib/errorMessages';
import {
  createJobSite,
  ManagedJobStatus
} from '@/lib/admin';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';
import { displayDateToISO } from '@/lib/date';

function isDate(value: string) {
  return !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export default function NewJobSiteScreen() {
  const styles = useStyles();

  const { language, t } = useLanguage();

  const labels =
    language === 'it'
      ? {
          back: 'Cantieri',
          title: 'Nuovo cantiere',
          name: 'Nome cantiere',
          client: 'Cliente',
          address: 'Indirizzo',
          city: 'Città',
          start: 'Data inizio (GG.MM.AAAA)',
          notes: 'Note',
          status: 'Stato',
          planned: 'Da iniziare',
          active: 'In corso',
          save: 'Crea cantiere',
          required: 'Compila nome, cliente, indirizzo e città.',
          badDate: 'La data deve essere nel formato GG.MM.AAAA.',
          error: 'Impossibile creare il cantiere.'
        }
      : {
          back: 'Job Sites',
          title: 'New job site',
          name: 'Job site name',
          client: 'Client',
          address: 'Address',
          city: 'City',
          start: 'Start date (DD.MM.YYYY)',
          notes: 'Notes',
          status: 'Status',
          planned: 'Planned',
          active: 'In progress',
          save: 'Create job site',
          required: 'Enter a job-site name, client, address, and city.',
          badDate: 'The date must use DD.MM.YYYY.',
          error: 'Could not create the job site.'
        };

  const [name, setName] = useState('');
  const [clientName, setClientName] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [startDate, setStartDate] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<ManagedJobStatus>('planned');
  const [saving, setSaving] = useState(false);
  useUpdateBlocker(saving || !!(name || clientName || address || city || startDate || notes) || status !== 'planned');

  async function save() {
    if (
      !name.trim() ||
      !clientName.trim() ||
      !address.trim() ||
      !city.trim()
    ) {
      Alert.alert(labels.title, labels.required);
      return;
    }

    const startDateIso = displayDateToISO(startDate);

    if (startDate.trim() && !startDateIso) {
      Alert.alert(labels.title, labels.badDate);
      return;
    }

    try {
      setSaving(true);

      const id = await createJobSite({
        name,
        clientName,
        address,
        city,
        status,
        startDate: startDateIso,
        notes
      });

      router.replace({
        pathname: '/(admin)/cantiere/[id]',
        params: { id }
      });
    } catch (e) {
      Alert.alert(
        labels.error,
        errorMessage(e, t, labels.error)
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable accessibilityRole="button"
          onPress={() => goBack('/(admin)/(tabs)/cantieri')}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>

        <Text style={styles.title}>{labels.title}</Text>

        <Card style={styles.form}>
          <Field label={labels.name} value={name} onChangeText={setName} />
          <Field
            label={labels.client}
            value={clientName}
            onChangeText={setClientName}
          />
          <Field
            label={labels.address}
            value={address}
            onChangeText={setAddress}
          />
          <Field label={labels.city} value={city} onChangeText={setCity} />
          <Field
            label={labels.start}
            value={startDate}
            onChangeText={setStartDate}
            placeholder="22.09.2026"
            autoCapitalize="none"
          />

          <Text style={styles.fieldLabel}>{labels.status}</Text>
          <View style={styles.statusRow}>
            <StatusButton
              label={labels.planned}
              selected={status === 'planned'}
              onPress={() => setStatus('planned')}
            />
            <StatusButton
              label={labels.active}
              selected={status === 'active'}
              onPress={() => setStatus('active')}
            />
          </View>

          <Field
            label={labels.notes}
            value={notes}
            onChangeText={setNotes}
            multiline
          />
        </Card>

        <PrimaryButton
          label={labels.save}
          onPress={save}
          disabled={saving}
        />
      </ScrollView>
    </Screen>
  );
}

function StatusButton({
  label,
  selected,
  onPress
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.statusButton,
        selected && styles.statusButtonSelected
      ]}
    >
      <Text
        style={[
          styles.statusText,
          selected && styles.statusTextSelected
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content: {
    gap: 14,
    paddingBottom: 30
  },

  back: {
    color: colors.blue,
    fontWeight: '800',
    fontSize: 16,
    paddingVertical: 13,
  },

  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '900'
  },

  form: {
    gap: 13
  },

  fieldLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase'
  },

  statusRow: {
    flexDirection: 'row',
    gap: 10
  },

  statusButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 10
  },

  statusButtonSelected: {
    borderColor: colors.blue,
    backgroundColor: colors.blueSoft
  },

  statusText: {
    color: colors.muted,
    fontWeight: '800'
  },

  statusTextSelected: {
    color: colors.blue
  },

  pressed: {
    opacity: 0.65
  }
}));
