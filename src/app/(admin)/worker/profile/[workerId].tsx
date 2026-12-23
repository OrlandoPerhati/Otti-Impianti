import { HoverableRow } from "@/components/HoverableRow";
import { AppDialog } from "@/components/AppDialog";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import { EmploymentLevel } from "@/components/EmploymentLevel";
import { TemporaryPasswordButton } from "@/components/TemporaryPassword";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { Alert } from "@/lib/alert";
import { AppText as Text } from "@/components/AppText";
import { router, useLocalSearchParams } from "expo-router";
import { goBack } from "@/lib/navigation";
import { Card, DangerButton, Pill, Screen, SecondaryButton } from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage } from "@/lib/errorMessages";
import { useAuth } from "@/context/AuthContext";
import {
  AdminWorkerSummary,
  fetchAdminWorkerSummary,
  deleteWorker,
  setWorkerRole,
} from "@/lib/adminWorkers";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { formatDate } from "@/lib/date";
import { kindLabel } from "@/lib/workEntries";

export default function GlobalWorkerProfileScreen() {
  const { colors } = useTheme();
  const styles = useStyles();

  const { workerId } = useLocalSearchParams<{ workerId: string }>();
  const { language, t } = useLanguage();
  const { user } = useAuth();
  const [worker, setWorker] = useState<AdminWorkerSummary | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const it = language === "it";
  const labels =
    language === "it"
      ? {
          back: "Operai",
          currentSite: "Cantiere attuale",
          reports: "Report",
          approved: "Approvati",
          hours: "Ore approvate",
          history: "Cronologia report",
          role: "Ruolo",
          phone: "Telefono",
          makeSupervisor: "Imposta supervisore",
          makeWorker: "Imposta tecnico",
          askSupervisor: "Impostare come supervisore?",
          askSupervisorBody:
            "Potrà vedere e approvare i report di tutti e modificare il magazzino. Non avrà più la pagina per registrare le proprie ore.",
          askWorker: "Impostare come tecnico?",
          askWorkerBody:
            "Non potrà più approvare i report né modificare il magazzino.",
          cancel: "Annulla",
          inactive: "DISATTIVATO",
          noReports: "Nessun report.",
          error: "Operazione non riuscita.",
        }
      : {
          back: "Workers",
          currentSite: "Current job site",
          reports: "Reports",
          approved: "Approved",
          hours: "Approved hours",
          history: "Report history",
          role: "Role",
          phone: "Phone",
          makeSupervisor: "Make supervisor",
          makeWorker: "Make technician",
          askSupervisor: "Make this person a supervisor?",
          askSupervisorBody:
            "They will be able to see and approve everyone's reports and change the inventory. They will no longer have the page to log their own hours.",
          askWorker: "Make this person a technician?",
          askWorkerBody:
            "They will no longer be able to approve reports or change the inventory.",
          cancel: "Cancel",
          inactive: "INACTIVE",
          noReports: "No reports.",
          error: "Operation failed.",
        };

  const load = useCallback(async () => {
    if (!workerId) return;
    try {
      setWorker(await fetchAdminWorkerSummary(workerId));
    } catch (e) {
      Alert.alert(labels.error, errorMessage(e, t, labels.error));
    }
  }, [workerId, labels.error]);
  useEffect(() => {
    load();
  }, [load]);
  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }
  async function removeAccount() {
    if (!worker || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteWorker(worker.id);
      setConfirmDelete(false);
      await load();
    } catch (e) {
      setDeleteError(errorMessage(e, t, labels.error));
      await load();
    } finally {
      setDeleting(false);
    }
  }
  async function changeRole(role: "worker" | "supervisor") {
    if (!worker) return;
    try {
      await setWorkerRole(worker.id, role);
      await load();
    } catch (e) {
      Alert.alert(labels.error, errorMessage(e, t, labels.error));
    }
  }
  /** Being a supervisor gives real powers, so one tap must not be enough. */
  function askRole() {
    if (!worker) return;
    const next = worker.role === "supervisor" ? "worker" : "supervisor";
    Alert.alert(
      next === "supervisor" ? labels.askSupervisor : labels.askWorker,
      `${worker.fullName}\n\n${next === "supervisor" ? labels.askSupervisorBody : labels.askWorkerBody}`,
      [
        { text: labels.cancel, style: "cancel" },
        {
          text: next === "supervisor" ? labels.makeSupervisor : labels.makeWorker,
          onPress: () => void changeRole(next),
        },
      ],
    );
  }

  if (!worker)
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <Pressable accessibilityRole="button" onPress={() => goBack("/(admin)/(tabs)/operai")}>
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>
        <Text style={styles.loading}>{t("live.loading")}</Text>
      </Screen>
    );

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        <Pressable accessibilityRole="button" onPress={() => goBack("/(admin)/(tabs)/operai")}>
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>
        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <Text style={styles.title}>{worker.fullName}</Text>
            <Text style={styles.subtitle}>{worker.currentSite || "—"}</Text>
          </View>
          {!worker.active ? <Pill label={worker.deletedAt ? (it ? "ELIMINATO" : "DELETED") : labels.inactive} tone="red" /> : null}
        </View>
        <Card style={styles.info}>
          <Row
            label={labels.role}
            value={
              t(`common.${worker.role}`)
            }
          />
          <Row label={labels.phone} value={worker.phone} />
          <Row label={labels.currentSite} value={worker.currentSite || "—"} />
        </Card>
        {!worker.deletionRequestedAt && user?.role === "admin" && <SecondaryButton label={it ? "Modifica dati" : "Edit details"}
          onPress={() => router.push({pathname:"/(admin)/edit-account",params:{userId:worker.id}})}/>}
        {worker.active && !worker.deletionRequestedAt && !worker.deletedAt && worker.role !== "admin" && user?.role === "admin" &&
          <TemporaryPasswordButton workerId={worker.id} workerName={worker.fullName} />}
        {!worker.deletionRequestedAt && worker.role !== "admin" && <EmploymentLevel workerId={worker.id} />}
        <View style={styles.metrics}>
          <Metric value={String(worker.reportCount)} label={labels.reports} />
          <Metric
            value={String(worker.approvedReports)}
            label={labels.approved}
          />
          <Metric
            value={`${worker.approvedHours.toFixed(1)}h`}
            label={labels.hours}
          />
        </View>
        {!worker.deletedAt && worker.role !== "admin" && user?.role === "admin" && <View style={styles.actions}>
          {!worker.deletionRequestedAt && <View style={styles.flex}>
            <SecondaryButton
              label={
                worker.role === "supervisor"
                  ? labels.makeWorker
                  : labels.makeSupervisor
              }
              onPress={askRole}
            />
          </View>}
          <View style={styles.flex}>
            <DangerButton subtle
              label={worker.deletionRequestedAt
                ? (it ? "Riprova eliminazione" : "Retry deletion")
                : (it ? "Elimina account" : "Delete account")}
              onPress={() => { setDeleteError(""); setConfirmDelete(true); }}
            />
          </View>
        </View>}
        {worker.deletionRequestedAt && !worker.deletedAt && <Text>
          {it ? "Eliminazione da completare. Riprova per terminare." : "Deletion needs to be completed. Retry to finish."}
        </Text>}
        <AppDialog visible={confirmDelete} onClose={() => { if (!deleting) setConfirmDelete(false); }}>
            <Card>
              <Text style={styles.section}>{it ? "Eliminare l’account?" : "Delete this account?"}</Text>
              <Text style={{marginVertical: 12}}>{worker.fullName}</Text>
              <Text>{it
                ? "L’accesso verrà eliminato definitivamente. Potrai creare un nuovo account con la stessa email. I rapportini, le ore e le foto resteranno nella cronologia di questo lavoratore."
                : "Login access will be permanently deleted. You can create a new account with the same email. Reports, hours and photos will stay in this worker’s history."}</Text>
              {!!deleteError && <Text style={{color: colors.red, marginVertical: 12}}>{deleteError}</Text>}
              <View style={{marginTop:16,marginBottom:8}}><DangerButton disabled={deleting} onPress={removeAccount}
                label={deleting ? (it ? "Eliminazione…" : "Deleting…") : (it ? "Elimina account" : "Delete account")}/></View>
              <Pressable disabled={deleting} accessibilityRole="button" onPress={() => setConfirmDelete(false)}>
                <Text style={styles.back}>{it ? "Annulla" : "Cancel"}</Text>
              </Pressable>
            </Card>
        </AppDialog>
        <Text style={styles.section}>{labels.history}</Text>
        {worker.reports.length ? (
          worker.reports.map((report) => (
            <HoverableRow accessibilityRole="button"
              key={report.id}
              onPress={() =>
                router.push({
                  pathname: "/(admin)/report/[id]",
                  params: { id: report.id },
                })
              }
              style={({ pressed }) => pressed && { opacity: 0.65 }}
            >
              <Card>
                <View style={styles.reportHead}>
                  <View style={styles.flex}>
                    <Text style={styles.reportTitle}>
                      {formatDate(report.workDate)} · {report.hours.toFixed(1)}h
                    </Text>
                    <Text style={styles.reportMeta}>
                      {kindLabel(report.siteName, it)}
                      {report.city ? ` · ${report.city}` : ""}
                    </Text>
                  </View>
                  <Pill
                    label={t(`common.${report.status}`)}
                    tone={
                      report.status === "approved"
                        ? "green"
                        : report.status === "submitted"
                          ? "orange"
                          : report.status === "rejected"
                            ? "red"
                            : "blue"
                    }
                  />
                </View>
                <Text style={styles.description} numberOfLines={2}>
                  {report.description}
                </Text>
              </Card>
            </HoverableRow>
          ))
        ) : (
          <Card>
            <Text style={styles.muted}>{labels.noReports}</Text>
          </Card>
        )}
      </ScrollView>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const styles = useStyles();

  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}
function Metric({ value, label }: { value: string; label: string }) {
  const styles = useStyles();

  return (
    <Card style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </Card>
  );
}
const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content: { gap: 14, paddingBottom: 30 },
  back: { color: colors.blue, fontWeight: "800", fontSize: 16, paddingVertical: 13 },
  loading: { color: colors.muted, marginTop: 18 },
  titleRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  flex: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontWeight: "900", fontSize: 28 },
  subtitle: { color: colors.muted, marginTop: 4 },
  info: { gap: 10 },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  value: { color: colors.text, fontWeight: "800", flex: 1, minWidth: 0, textAlign: "right" },
  muted: { color: colors.muted },
  metrics: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  metric: { flexGrow: 1, flexBasis: "30%", minWidth: 100 },
  metricValue: { color: colors.text, fontWeight: "900", fontSize: 23 },
  metricLabel: { color: colors.muted, fontSize: 12, marginTop: 4 },
  actions: { flexDirection: "row", gap: 8 },
  section: { color: colors.text, fontWeight: "900", fontSize: 18 },
  reportHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },
  reportTitle: { color: colors.text, fontWeight: "900" },
  reportMeta: { color: colors.muted, marginTop: 3 },
  description: { color: colors.text, lineHeight: 20, marginTop: 10 },
}));
