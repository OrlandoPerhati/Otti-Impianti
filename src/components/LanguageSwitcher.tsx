import React from 'react';
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text, TextTone } from "@/components/AppText";
import { useLanguage } from '@/context/LanguageContext';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const styles = useStyles();

  const { language, setLanguage, t } = useLanguage();

  return (
    <View style={[styles.wrap, compact && styles.compactWrap]}>
      {!compact ? <Text style={styles.label}>{t('common.language')}</Text> : null}
      <TextTone tone="surface"><View style={styles.options}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setLanguage('en')}
          style={[styles.option, language === 'en' && styles.selected]}
        >
          <Text style={[styles.optionText, language === 'en' && styles.selectedText]}>
            🇬🇧 {compact ? 'EN' : t('common.english')}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setLanguage('it')}
          style={[styles.option, language === 'it' && styles.selected]}
        >
          <Text style={[styles.optionText, language === 'it' && styles.selectedText]}>
            🇮🇹 {compact ? 'IT' : t('common.italian')}
          </Text>
        </Pressable>
      </View></TextTone>
    </View>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  wrap: { gap: 8 },
  compactWrap: { alignItems: 'flex-end' },
  label: { color: colors.muted, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    flexShrink: 1,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    backgroundColor: colors.card
  },
  selected: { borderColor: colors.blue, backgroundColor: colors.blueSoft },
  optionText: { color: colors.muted, fontWeight: '700' },
  selectedText: { color: colors.blue }
}));
