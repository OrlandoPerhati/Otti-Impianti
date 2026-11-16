import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import { MaterialReview } from "@/components/MaterialReview";
import { ReportPhoto } from "@/components/ReportPhoto";
import React, { useCallback, useEffect, useState } from "react";
import { Alert, Pressable, RefreshControl, Image, StyleSheet, View } from "react-native";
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
import { approveDailyReport, rejectDailyReport } from "@/lib/data";
import {
  deleteDailyReport,
  fetchReportDetail,
  ReportDetail,
  ReportStatus,
} from "@/lib/reports";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { formatDate } from "@/lib/date";

function statusTone(status: ReportStatus) {
  if (status === "approved") return "green" as const;
  if (status === "rejected") return "red" as const;
  if (status === "submitted") return "orange" as const;
  return "blue" as const;
}

export default function ReportDetailScreen() {
  const styles = useStyles();

  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, language } = useLanguage();
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [actionFeedback, setActionFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);

  const labels =
    language === "it"
      ? {
          back: "Report",
          title: "Dettaglio report",
          worker: "Tecnico",
          jobSite: "Cantiere",
          date: "Data",
          hours: "Ore lavorate",
          schedule: "Orario",
          break: "Pausa",
          minutes: "min",
          work: "Lavoro eseguito",
          problems: "Problemi / note",
          materials: "Materiali utilizzati",
          photos: "Foto",
          noPhotos: "Nessuna foto allegata.",
          noMaterials: "Nessun materiale registrato.",
          status: "Stato",
          approvedBy: "Approvato da",
          rejection: "Motivazione modifica",
          approve: "Approva report",
          reject: "Richiedi modifica",
          approvedTitle: "Report approvato",
          approvedBody: "Report approvato. Verifica separatamente i materiali.",
          rejectedTitle: "Modifica richiesta",
          rejectedBody: "Il report è stato restituito al tecnico.",
          loadError: "Impossibile caricare il report.",
          delete: "Elimina report",
          deleteTitle: "Elimina report?",
          deleteBody:
            "Se il report è approvato, i materiali verranno restituiti al magazzino. L’eliminazione resterà registrata nel registro attività.",
          deleteConfirm: "Elimina",
          cancel: "Annulla",
          deleteError: "Impossibile eliminare il report.",
        }
      : {
          back: "Reports",
          title: "Report details",
          worker: "Worker",
          jobSite: "Job site",
          date: "Date",
          hours: "Hours worked",
          schedule: "Schedule",
          break: "Break",
          minutes: "min",
          work: "Work completed",
          problems: "Problems / notes",
          materials: "Materials used",
          photos: "Photos",
          noPhotos: "No photos attached.",
          noMaterials: "No materials recorded.",
          status: "Status",
          approvedBy: "Approved by",
          rejection: "Requested change reason",
          approve: "Approve report",
          reject: "Request changes",
          approvedTitle: "Report approved",
          approvedBody: "Report approved. Review materials separately.",
          rejectedTitle: "Changes requested",
          rejectedBody: "The report was returned to the worker.",
          loadError: "Could not load the report.",
          delete: "Delete report",
          deleteTitle: "Delete report?",
          deleteBody:
            "If this report is approved, its materials will be restored to inventory. The deletion will remain recorded in the activity log.",
          deleteConfirm: "Delete",
          cancel: "Cancel",
          deleteError: "Could not delete the report.",
        };

  const load = useCallback(async () => {
    if (!id) return;

    try {
      setError(null);
      setReport(await fetchReportDetail(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : labels.loadError);
    } finally {
      setLoading(false);
    }
  }, [id, labels.loadError]);

  useEffect(() => {
    load();
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function approve() {
    if (!report) return;

    try {
      setBusy(true);
      await approveDailyReport(report.id);
      await load();
      setActionFeedback(labels.approvedTitle);
    } catch (e) {
      setActionFeedback(
        e instanceof Error
          ? e.message
          : String((e as any)?.message || t("live.loadError")),
      );
    } finally {
      setBusy(false);
    }
  }

  async function reject() {
    if (!report) return;

    try {
      setBusy(true);
      await rejectDailyReport(report.id, reason);
      await load();
      setActionFeedback(labels.rejectedBody);
    } catch (e) {
      setActionFeedback(
        e instanceof Error
          ? e.message
          : String((e as any)?.message || t("live.loadError")),
      );
    } finally {
      setBusy(false);
    }
  }

  function requestDelete() {
    if (!report) return;

    Alert.alert(labels.deleteTitle, labels.deleteBody, [
      {
        text: labels.cancel,
        style: "cancel",
      },
      {
        text: labels.deleteConfirm,
        style: "destructive",
        onPress: async () => {
          try {
            setBusy(true);
            await deleteDailyReport(report.id);
            router.back();
          } catch (e) {
            Alert.alert(
              labels.deleteError,
              e instanceof Error ? e.message : labels.deleteError,
            );
            setBusy(false);
          }
        },
      },
    ]);
  }

  if (loading && !report) {
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}>
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>
        <Text style={styles.loading}>Loading…</Text>
      </Screen>
    );
  }

  if (error || !report) {
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <Pressable accessibilityRole="button" onPress={() => router.back()}>
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>
        <Card style={styles.errorCard}>
          <Text style={styles.errorTitle}>{labels.loadError}</Text>
          <Text style={styles.errorText}>{error || labels.loadError}</Text>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>

        <View style={styles.titleRow}>
          <View style={styles.flex}>
            <Text style={styles.title}>{labels.title}</Text>
            <Text style={styles.subtitle}>
              {report.workerName} · {report.siteName}
            </Text>
          </View>

          <Pill
            label={t(`common.${report.status}`)}
            tone={statusTone(report.status)}
          />
        </View>

        {actionFeedback ? (
          <Card>
            <Text accessibilityLiveRegion="polite">{actionFeedback}</Text>
          </Card>
        ) : null}
        <SecondaryButton
          label={language === "it" ? "Modifica report" : "Edit report"}
          onPress={() =>
            router.push(`/(admin)/edit-report/${report.id}` as never)
          }
        />
        {report.materialNotes ? (
          <Card>
            <Text style={{ fontWeight: "800" }}>{labels.materials}</Text>
            <Text>{report.materialNotes}</Text>
          </Card>
        ) : null}
        {report.status === "submitted" ? (
          <Field
            label={
              language === "it"
                ? "Motivo della restituzione al tecnico"
                : "Reason for returning to the worker"
            }
            multiline
            value={reason}
            onChangeText={setReason}
          />
        ) : null}
        {report.status === "approved" &&
        (!report.workKind ||
          ["cantiere", "intervento"].includes(report.workKind)) ? (
          <MaterialReview id={report.id} onSaved={load} />
        ) : null}
        <Card style={styles.section}>
          <InfoRow label={labels.worker} value={report.workerName} />
          <InfoRow
            label={labels.jobSite}
            value={`${report.siteName}${report.city ? ` · ${report.city}` : ""}`}
          />
          {report.address ? (
            <Text style={styles.address}>{report.address}</Text>
          ) : null}
          <View style={styles.divider} />
          <InfoRow label={labels.date} value={formatDate(report.workDate)} />
          <InfoRow
            label={labels.schedule}
            value={`${report.startTime}–${report.endTime}`}
          />
          <InfoRow
            label={labels.break}
            value={`${report.breakMinutes} ${labels.minutes}`}
          />
          <InfoRow
            label={labels.hours}
            value={`${report.hours.toFixed(1)} h`}
          />
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>{labels.work}</Text>
          <Text style={styles.body}>{report.description}</Text>
        </Card>

        {report.problems || report.notes ? (
          <Card style={styles.section}>
            <Text style={styles.sectionTitle}>{labels.problems}</Text>
            {report.problems ? (
              <Text style={styles.body}>{report.problems}</Text>
            ) : null}
            {report.notes ? (
              <Text style={styles.body}>{report.notes}</Text>
            ) : null}
          </Card>
        ) : null}

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>{labels.materials}</Text>

          {report.materials.length ? (
            report.materials.map((material) => (
              <View
                key={`${material.itemId}-${material.name}`}
                style={styles.materialRow}
              >
                <Text style={styles.materialName}>{material.name}</Text>
                <Text style={styles.materialQty}>
                  {material.quantity} {material.unit}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.muted}>{labels.noMaterials}</Text>
          )}
        </Card>

        <Card style={styles.section}>
          <Text style={styles.sectionTitle}>{labels.photos}</Text>
          {report.photos.length ? (
            <View style={styles.photoGrid}>
              {report.photos.map((photo) => (
                <View key={photo.id} style={styles.photoWrap}>
                  <ReportPhoto
                    uri={photo.url}
                    storagePath={photo.path}
                    style={styles.photo}
                  />
                  <Text style={styles.photoPhase}>
                    {photo.phase.toUpperCase()}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.muted}>{labels.noPhotos}</Text>
          )}
        </Card>

        <Card style={styles.section}>
          <InfoRow label={labels.status} value={t(`common.${report.status}`)} />

          {report.approverName ? (
            <InfoRow label={labels.approvedBy} value={report.approverName} />
          ) : null}

          {report.rejectionNote ? (
            <>
              <View style={styles.divider} />
              <Text style={styles.sectionTitle}>{labels.rejection}</Text>
              <Text style={styles.body}>{report.rejectionNote}</Text>
            </>
          ) : null}
        </Card>

        {report.status === "submitted" ? (
          <View style={styles.actions}>
            <View style={styles.flex}>
              <SecondaryButton label={labels.reject} onPress={reject} />
            </View>
            <View style={styles.flex}>
              <PrimaryButton
                label={labels.approve}
                onPress={approve}
                disabled={busy}
              />
            </View>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={requestDelete}
          style={({ pressed }) => [
            styles.deleteButton,
            pressed && styles.deleteButtonPressed,
            busy && styles.deleteButtonDisabled,
          ]}
        >
          <View style={styles.deleteMiniIcon}>
            <View style={styles.deleteMiniLid} />
            <View style={styles.deleteMiniBin} />
          </View>
          <Text style={styles.deleteButtonText}>{labels.delete}</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const styles = useStyles();

  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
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

  loading: {
    color: colors.muted,
    marginTop: 20,
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },

  flex: {
    flex: 1,
  },

  title: {
    color: colors.text,
    fontSize: 27,
    fontWeight: "900",
  },

  subtitle: {
    color: colors.muted,
    marginTop: 5,
    fontSize: 15,
  },

  section: {
    gap: 11,
  },

  sectionTitle: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 16,
  },

  body: {
    color: colors.text,
    lineHeight: 21,
  },

  muted: {
    color: colors.muted,
  },

  address: {
    color: colors.muted,
    marginTop: -3,
  },

  divider: {
    height: 1,
    backgroundColor: colors.border,
  },

  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 14,
  },

  infoLabel: {
    color: colors.muted,
    flex: 1,
  },

  infoValue: {
    color: colors.text,
    fontWeight: "800",
    textAlign: "right",
    flex: 1,
  },

  materialRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 14,
    paddingVertical: 3,
  },

  materialName: {
    color: colors.text,
    fontWeight: "700",
    flex: 1,
  },

  materialQty: {
    color: colors.text,
    fontWeight: "900",
  },

  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photoWrap: { flexGrow: 1, flexBasis: 140, minWidth: 0, maxWidth: 420 },
  photo: {
    width: "100%",
    aspectRatio: 1.25,
    borderRadius: 12,
    backgroundColor: colors.border,
  },
  photoPhase: {
    color: colors.muted,
    fontSize: 10,
    fontWeight: "800",
    marginTop: 5,
  },

  actions: {
    flexDirection: "row",
    gap: 10,
  },

  pressed: {
    opacity: 0.65,
  },

  deleteButton: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.red,
    backgroundColor: colors.redSoft,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    paddingHorizontal: 16,
  },

  deleteButtonPressed: {
    opacity: 0.72,
  },

  deleteButtonDisabled: {
    opacity: 0.45,
  },

  deleteButtonText: {
    color: colors.red,
    fontWeight: "900",
    fontSize: 15,
  },

  deleteMiniIcon: {
    width: 16,
    height: 18,
    alignItems: "center",
  },

  deleteMiniLid: {
    width: 15,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.red,
    marginBottom: 2,
  },

  deleteMiniBin: {
    width: 11,
    height: 12,
    borderWidth: 2,
    borderTopWidth: 0,
    borderColor: colors.red,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },

  errorCard: {
    backgroundColor: colors.redSoft,
    marginTop: 16,
  },

  errorTitle: {
    color: colors.red,
    fontWeight: "900",
  },

  errorText: {
    color: colors.text,
    marginTop: 5,
  },
}));
