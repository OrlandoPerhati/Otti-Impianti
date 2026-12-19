import React, { useState } from "react";
import { StyleSheet } from "react-native";
import { AppDialog } from "./AppDialog";
import { AppText as Text } from "./AppText";
import { Card, Field, PrimaryButton, SecondaryButton } from "./ui";
import { useLanguage } from "@/context/LanguageContext";
import { setTemporaryPassword, TemporaryPasswordError } from "@/lib/adminWorkers";
import { demoMode } from "@/lib/supabase";
import { makeThemedStyles, useTheme } from "@/theme";

/** Owner only: gives a worker who forgot their password a temporary one, replaced at the next login. */
export function TemporaryPasswordButton({ workerId, workerName }: { workerId: string; workerName: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  function start() {
    setPassword("");
    setError("");
    setDone(false);
    setOpen(true);
  }
  function close() {
    if (busy) return;
    setOpen(false);
    setPassword("");
  }
  async function save() {
    if (busy) return;
    if (password.length < 8) {
      setError(t("temporaryPassword.errors.invalid_password"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      // Demo mode has no real accounts: the dialog says that nothing changed.
      if (!demoMode) await setTemporaryPassword(workerId, password);
      setPassword("");
      setDone(true);
    } catch (e) {
      setError(t(`temporaryPassword.errors.${e instanceof TemporaryPasswordError ? e.problem : "failed"}`));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SecondaryButton label={t("temporaryPassword.button")} onPress={start} />
      <AppDialog visible={open} onClose={close}>
        <Card style={styles.card}>
          <Text style={styles.title}>{t("temporaryPassword.title")}</Text>
          <Text style={styles.name}>{workerName}</Text>
          {done ? (
            <>
              <Text accessibilityLiveRegion="polite" style={[styles.body, { color: colors.green }]}>
                {t(demoMode ? "temporaryPassword.preview" : "temporaryPassword.done")}
              </Text>
              <PrimaryButton label={t("temporaryPassword.close")} onPress={close} />
            </>
          ) : (
            <>
              <Text style={styles.body}>{t("temporaryPassword.help")}</Text>
              {/* Shown in clear: the owner reads it out to the worker, and password managers
                  must not offer to save it as the owner's own login. */}
              <Field
                label={t("temporaryPassword.label")}
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                autoComplete="off"
                textContentType="none"
                editable={!busy}
                returnKeyType="done"
                onSubmitEditing={save}
              />
              {!!error && <Text accessibilityRole="alert" style={[styles.body, { color: colors.red }]}>{error}</Text>}
              <PrimaryButton
                label={busy ? t("temporaryPassword.saving") : t("temporaryPassword.save")}
                disabled={busy}
                onPress={save}
              />
              <SecondaryButton label={t("temporaryPassword.cancel")} disabled={busy} onPress={close} />
            </>
          )}
        </Card>
      </AppDialog>
    </>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  card: { gap: 16, padding: 22 },
  title: { color: colors.text, fontSize: 22, fontWeight: "800" },
  name: { color: colors.text, fontWeight: "800" },
  body: { color: colors.muted, lineHeight: 21 },
}));
