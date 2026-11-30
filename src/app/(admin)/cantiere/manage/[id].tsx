import { useUpdateBlocker } from "@/hooks/useUpdateBlocker";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { Alert } from "@/lib/alert";
import { AppText as Text } from "@/components/AppText";
import { router, useLocalSearchParams } from "expo-router";
import {
  Card,
  Field,
  Pill,
  PrimaryButton,
  Screen,
  SecondaryButton,
} from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import {
  assignWorkerToJobSite,
  fetchJobSiteManagement,
  JobSiteManagementData,
  ManagedJobStatus,
  removeWorkerFromJobSite,
  updateJobSite,
} from "@/lib/admin";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { displayDateToISO, formatDate } from "@/lib/date";

function isDate(value: string) {
  return !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export default function ManageJobSiteScreen() {
  // Keep this editor protected if it remains mounted underneath another page.
  useUpdateBlocker(true);
  const { colors } = useTheme();
  const styles = useStyles();

  const { id } = useLocalSearchParams<{ id: string }>();
  const { language, t } = useLanguage();

  const labels =
    language === "it"
      ? {
          back: "Cantiere",
          title: "Gestisci cantiere",
          details: "Dettagli",
          name: "Nome cantiere",
          client: "Cliente",
          address: "Indirizzo",
          city: "Città",
          start: "Data inizio (GG.MM.AAAA)",
          end: "Data fine (GG.MM.AAAA)",
          notes: "Note",
          status: "Stato",
          planned: "Da iniziare",
          active: "In corso",
          completed: "Completato",
          save: "Salva modifiche",
          assigned: "Operai assegnati",
          available: "Operai disponibili",
          assign: "Assegna",
          remove: "Rimuovi",
          noAssigned: "Nessun operaio assegnato.",
          noAvailable: "Nessun altro operaio disponibile.",
          worker: "Tecnico",
          supervisor: "Supervisore",
          badDate: "Le date devono essere nel formato GG.MM.AAAA.",
          required: "Nome, cliente, indirizzo e città sono obbligatori.",
          error: "Operazione non riuscita.",
        }
      : {
          back: "Job Site",
          title: "Manage job site",
          details: "Details",
          name: "Job site name",
          client: "Client",
          address: "Address",
          city: "City",
          start: "Start date (DD.MM.YYYY)",
          end: "End date (DD.MM.YYYY)",
          notes: "Notes",
          status: "Status",
          planned: "Planned",
          active: "In progress",
          completed: "Completed",
          save: "Save changes",
          assigned: "Assigned workers",
          available: "Available workers",
          assign: "Assign",
          remove: "Remove",
          noAssigned: "No workers assigned.",
          noAvailable: "No other workers available.",
          worker: "Technician",
          supervisor: "Supervisor",
          badDate: "Dates must use DD.MM.YYYY.",
          required: "Name, client, address, and city are required.",
          error: "Operation failed.",
        };

  const [data, setData] = useState<JobSiteManagementData | null>(null);
  const [name, setName] = useState("");
  const [clientName, setClientName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState<ManagedJobStatus>("planned");
  const [refreshing, setRefreshing] = useState(false);
  const [busyWorkerId, setBusyWorkerId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const load = useCallback(async () => {
    if (!id) return;

    try {
      const next = await fetchJobSiteManagement(id);
      setData(next);
      setName(next.site.name);
      setClientName(next.site.clientName);
      setAddress(next.site.address);
      setCity(next.site.city);
      setStartDate(next.site.startDate ? formatDate(next.site.startDate) : "");
      setEndDate(next.site.endDate ? formatDate(next.site.endDate) : "");
      setNotes(next.site.notes || "");
      setStatus(next.site.status);
    } catch (e) {
      Alert.alert(labels.error, e instanceof Error ? e.message : labels.error);
    }
  }, [id, labels.error]);

  useEffect(() => {
    load();
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function save() {
    if (!id || saving) return;
    setSaveError("");

    if (!name.trim() || !clientName.trim() || !address.trim() || !city.trim()) {
      setSaveError(labels.required);
      return;
    }

    const startDateIso = displayDateToISO(startDate);
    const endDateIso = displayDateToISO(endDate);

    if (
      (startDate.trim() && !startDateIso) ||
      (endDate.trim() && !endDateIso)
    ) {
      setSaveError(labels.badDate);
      return;
    }

    try {
      setSaving(true);

      await updateJobSite(id, {
        name,
        clientName,
        address,
        city,
        status,
        startDate: startDateIso,
        endDate: endDateIso,
        notes,
      });

      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace({ pathname: "/(admin)/cantiere/[id]", params: { id } });
      }
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : (e as { message?: string })?.message || labels.error);
    } finally {
      setSaving(false);
    }
  }

  async function assign(workerId: string) {
    if (!id) return;

    try {
      setBusyWorkerId(workerId);
      await assignWorkerToJobSite(id, workerId);
      await load();
    } catch (e) {
      Alert.alert(labels.error, e instanceof Error ? e.message : labels.error);
    } finally {
      setBusyWorkerId(null);
    }
  }

  async function remove(workerId: string) {
    if (!id) return;

    try {
      setBusyWorkerId(workerId);
      await removeWorkerFromJobSite(id, workerId);
      await load();
    } catch (e) {
      Alert.alert(labels.error, e instanceof Error ? e.message : labels.error);
    } finally {
      setBusyWorkerId(null);
    }
  }

  if (!data) {
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}>
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>
        <Text style={styles.loading}>{t("live.loading")}</Text>
      </Screen>
    );
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        <Pressable accessibilityRole="button"
          onPress={() => router.back()}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>

        <Text style={styles.title}>{labels.title}</Text>

        <Card style={styles.form}>
          <Text style={styles.sectionTitle}>{labels.details}</Text>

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
            autoCapitalize="none"
          />
          <Field
            label={labels.end}
            value={endDate}
            onChangeText={setEndDate}
            autoCapitalize="none"
          />

          <Text style={styles.fieldLabel}>{labels.status}</Text>
          <View style={styles.statusRow}>
            <StatusButton
              label={labels.planned}
              selected={status === "planned"}
              onPress={() => setStatus("planned")}
            />
            <StatusButton
              label={labels.active}
              selected={status === "active"}
              onPress={() => setStatus("active")}
            />
            <StatusButton
              label={labels.completed}
              selected={status === "completed"}
              onPress={() => setStatus("completed")}
            />
          </View>

          <Field
            label={labels.notes}
            value={notes}
            onChangeText={setNotes}
            multiline
          />

          {!!saveError && (
            <Text accessibilityRole="alert" style={{ color: colors.red, fontWeight: "700" }}>
              {saveError}
            </Text>
          )}
          <PrimaryButton
            label={saving ? (language === "it" ? "Salvataggio…" : "Saving…") : labels.save}
            onPress={save}
            disabled={saving}
          />
        </Card>

        <Text style={styles.sectionTitle}>{labels.assigned}</Text>

        <View style={styles.list}>
          {data.assignedWorkers.length ? (
            data.assignedWorkers.map((worker) => (
              <Card key={worker.id}>
                <View style={styles.workerRow}>
                  <View style={styles.flex}>
                    <Text style={styles.workerName}>{worker.fullName}</Text>
                    <Text style={styles.workerMeta}>
                      {worker.role === "supervisor"
                        ? labels.supervisor
                        : labels.worker}
                      {" · "}
                      {worker.phone}
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    disabled={busyWorkerId === worker.id}
                    onPress={() => remove(worker.id)}
                    style={({ pressed }) => [
                      styles.smallButton,
                      styles.removeButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.removeText}>{labels.remove}</Text>
                  </Pressable>
                </View>
              </Card>
            ))
          ) : (
            <Card>
              <Text style={styles.empty}>{labels.noAssigned}</Text>
            </Card>
          )}
        </View>

        <Text style={styles.sectionTitle}>{labels.available}</Text>

        <View style={styles.list}>
          {data.availableWorkers.length ? (
            data.availableWorkers.map((worker) => (
              <Card key={worker.id}>
                <View style={styles.workerRow}>
                  <View style={styles.flex}>
                    <Text style={styles.workerName}>{worker.fullName}</Text>
                    <Text style={styles.workerMeta}>
                      {worker.role === "supervisor"
                        ? labels.supervisor
                        : labels.worker}
                      {" · "}
                      {worker.phone}
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    disabled={busyWorkerId === worker.id}
                    onPress={() => assign(worker.id)}
                    style={({ pressed }) => [
                      styles.smallButton,
                      styles.assignButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.assignText}>{labels.assign}</Text>
                  </Pressable>
                </View>
              </Card>
            ))
          ) : (
            <Card>
              <Text style={styles.empty}>{labels.noAvailable}</Text>
            </Card>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

function StatusButton({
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
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.statusButton, selected && styles.statusButtonSelected]}
    >
      <Text style={[styles.statusText, selected && styles.statusTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content: {
    gap: 14,
    paddingBottom: 30,
  },

  back: {
    color: colors.blue,
    fontWeight: "800",
    fontSize: 16,
    paddingVertical: 13,
  },

  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: "900",
  },

  loading: {
    color: colors.muted,
    marginTop: 18,
  },

  form: {
    gap: 13,
  },

  sectionTitle: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 18,
  },

  fieldLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },

  statusRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },

  statusButton: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
  },

  statusButtonSelected: {
    borderColor: colors.blue,
    backgroundColor: colors.blueSoft,
  },

  statusText: {
    color: colors.muted,
    fontWeight: "800",
  },

  statusTextSelected: {
    color: colors.blue,
  },

  list: {
    gap: 10,
  },

  workerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  flex: {
    flex: 1,
  },

  workerName: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 16,
  },

  workerMeta: {
    color: colors.muted,
    marginTop: 4,
  },

  smallButton: {
    minHeight: 48,
    minWidth: 78,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },

  assignButton: {
    borderColor: colors.blue,
    backgroundColor: colors.blueSoft,
  },

  removeButton: {
    borderColor: colors.red,
    backgroundColor: colors.redSoft,
  },

  assignText: {
    color: colors.blue,
    fontWeight: "900",
  },

  removeText: {
    color: colors.red,
    fontWeight: "900",
  },

  empty: {
    color: colors.muted,
    textAlign: "center",
    paddingVertical: 8,
  },

  pressed: {
    opacity: 0.65,
  },
}));
