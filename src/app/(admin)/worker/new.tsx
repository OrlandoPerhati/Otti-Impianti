import { useUpdateBlocker } from "@/hooks/useUpdateBlocker";
import { AppDialog } from "@/components/AppDialog";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import { LevelChoices } from "@/components/EmploymentLevel";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { Redirect, router } from "expo-router";
import { goBack } from "@/lib/navigation";
import { Card, Field, PasswordField, PrimaryButton, Screen } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage as describeError } from "@/lib/errorMessages";
import { fetchJobSites } from "@/lib/data";
import { inviteWorker } from "@/lib/adminWorkers";
import { JobSite } from "@/types";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";

export default function NewWorkerScreen() {
  const styles = useStyles();

  const { user } = useAuth();
  const { language, t } = useLanguage();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [employmentLevel, setEmploymentLevel] = useState("operaio_1");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [sites, setSites] = useState<JobSite[]>([]);
  const [jobSiteId, setJobSiteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useUpdateBlocker(saving || !!(fullName || email || phone || temporaryPassword || jobSiteId) || employmentLevel !== "operaio_1");
  const requestInFlight = useRef(false);
  const [createdWorker, setCreatedWorker] = useState<{
    id: string;
    fullName: string;
    email: string;
  } | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const labels =
    language === "it"
      ? {
          back: "Operai",
          creating: "Creazione in corso…",
          viewWorker: "Apri operaio",
          close: "Chiudi",
          invalidFields:
            "Inserisci nome e cognome e un indirizzo email valido.",
          title: "Nuovo operaio",
          name: "Nome e cognome",
          email: "Email",
          phone: "Telefono",
          password: "Password temporanea",
          passwordHelp: "Minimo 8 caratteri. Al primo accesso dovrà cambiarla.",
          site: "Cantiere iniziale (opzionale)",
          none: "Nessuno",
          save: "Crea account",
          created: "Account creato",
          createdBody: "L’operaio può ora accedere con la password temporanea.",
          error: "Impossibile creare l’account.",
        }
      : {
          back: "Workers",
          creating: "Creating account…",
          viewWorker: "View worker",
          close: "Close",
          invalidFields: "Enter a full name and a valid email address.",
          title: "New worker",
          name: "Full name",
          email: "Email",
          phone: "Phone",
          password: "Temporary password",
          passwordHelp:
            "At least 8 characters. They will be forced to change it on first login.",
          site: "Initial job site (optional)",
          none: "None",
          save: "Create account",
          created: "Account created",
          createdBody:
            "The worker can now sign in with the temporary password.",
          error: "Could not create the account.",
        };

  const loadSites = useCallback(async () => {
    try {
      setSites((await fetchJobSites()).filter((s) => s.status !== "completed"));
    } catch {}
  }, []);
  useEffect(() => {
    loadSites();
  }, [loadSites]);

  function openCreatedWorker() {
    if (!createdWorker) return;
    setShowSuccess(false);
    router.replace({
      pathname: "/(admin)/worker/profile/[workerId]",
      params: { workerId: createdWorker.id },
    });
  }

  async function save() {
    if (requestInFlight.current || createdWorker) return;
    setErrorMessage(null);
    if (fullName.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErrorMessage(labels.invalidFields);
      return;
    }
    if (temporaryPassword.length < 8) {
      setErrorMessage(labels.passwordHelp);
      return;
    }
    requestInFlight.current = true;
    setSaving(true);
    try {
      const result = await inviteWorker({
        fullName,
        email,
        phone,
        role: "worker",
        employmentLevel,
        temporaryPassword,
        jobSiteId,
      });
      if (!result?.id) throw new Error(labels.error);
      setCreatedWorker({
        id: result.id,
        fullName: fullName.trim(),
        email: result.email || email.trim(),
      });
      setTemporaryPassword("");
      setShowSuccess(true);
    } catch (e) {
      setErrorMessage(describeError(e, t, labels.error));
    } finally {
      requestInFlight.current = false;
      setSaving(false);
    }
  }

  if (user?.role !== "admin") return <Redirect href="/" />;
  return (
    <Screen>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable accessibilityRole="button" onPress={() => goBack("/(admin)/(tabs)/operai")}>
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>
        <Text style={styles.title}>{labels.title}</Text>
        {createdWorker ? (
          <Card style={styles.successCard}>
            <Text accessibilityRole="header" style={styles.successTitle}>
              {labels.created}
            </Text>
            <Text style={styles.successName}>{createdWorker.fullName}</Text>
            <Text style={styles.help}>{createdWorker.email}</Text>
            <Text style={styles.help}>{labels.createdBody}</Text>
            <PrimaryButton
              label={labels.viewWorker}
              onPress={openCreatedWorker}
            />
          </Card>
        ) : (
          <>
            <Card style={styles.form}>
              <Field
                label={labels.name}
                value={fullName}
                onChangeText={setFullName}
              />
              <Field
                label={labels.email}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <Field
                label={labels.phone}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
              />
              <Text style={styles.fieldLabel}>
                {language === "it"
                  ? "Qualifica professionale"
                  : "Employment level"}
              </Text>
              <LevelChoices
                value={employmentLevel}
                onChange={setEmploymentLevel}
              />
              {/* The owner sets this for someone else, so the browser should not
                  save it or suggest a random one. */}
              <PasswordField
                label={labels.password}
                value={temporaryPassword}
                onChangeText={setTemporaryPassword}
                autoComplete="off"
                textContentType="none"
              />
              <Text style={styles.help}>{labels.passwordHelp}</Text>
              <Text style={styles.fieldLabel}>{labels.site}</Text>
              <View style={styles.siteList}>
                <Choice
                  label={labels.none}
                  selected={jobSiteId === null}
                  onPress={() => setJobSiteId(null)}
                />
                {sites.map((site) => (
                  <Choice
                    key={site.id}
                    label={`${site.name} · ${site.city}`}
                    selected={jobSiteId === site.id}
                    onPress={() => setJobSiteId(site.id)}
                  />
                ))}
              </View>
            </Card>
            {errorMessage ? (
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="assertive"
                style={styles.error}
              >
                {errorMessage}
              </Text>
            ) : null}
            <PrimaryButton
              label={saving ? labels.creating : labels.save}
              onPress={save}
              disabled={saving}
            />
          </>
        )}
      </ScrollView>
      <AppDialog visible={showSuccess} onClose={() => setShowSuccess(false)}>
          <View accessibilityViewIsModal style={styles.modalCard}>
            <Text accessibilityRole="header" style={styles.successTitle}>
              {labels.created}
            </Text>
            <Text style={styles.successName}>{createdWorker?.fullName}</Text>
            <Text style={styles.help}>{labels.createdBody}</Text>
            <PrimaryButton
              label={labels.viewWorker}
              onPress={openCreatedWorker}
            />
            <Pressable
              accessibilityRole="button"
              onPress={() => setShowSuccess(false)}
              style={styles.closeButton}
            >
              <Text style={styles.back}>{labels.close}</Text>
            </Pressable>
          </View>
      </AppDialog>
    </Screen>
  );
}

function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();

  return (
    <Pressable accessibilityRole="button"
      onPress={onPress}
      style={[styles.choice, selected && styles.choiceSelected]}
    >
      <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  successCard: { gap: 12, borderColor: colors.green },
  successTitle: { color: colors.green, fontSize: 22, fontWeight: "900" },
  successName: { color: colors.text, fontSize: 18, fontWeight: "700" },
  error: { color: colors.red, fontWeight: "700", lineHeight: 22 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: {
    width: "100%",
    maxWidth: 440,
    backgroundColor: colors.card,
    borderRadius: 20,
    padding: 24,
    gap: 16,
  },
  closeButton: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { gap: 14, paddingBottom: 30 },
  back: { color: colors.blue, fontWeight: "800", fontSize: 16, paddingVertical: 13 },
  title: { color: colors.text, fontWeight: "900", fontSize: 28 },
  form: { gap: 13 },
  fieldLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  siteList: { gap: 8 },
  choice: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    justifyContent: "center",
    paddingHorizontal: 12,
    flex: 1,
    backgroundColor: colors.card,
  },
  choiceSelected: {
    borderColor: colors.blue,
    backgroundColor: colors.blueSoft,
  },
  choiceText: { color: colors.muted, fontWeight: "700" },
  choiceTextSelected: { color: colors.blue },
  help: { color: colors.muted, lineHeight: 18 },
}));
