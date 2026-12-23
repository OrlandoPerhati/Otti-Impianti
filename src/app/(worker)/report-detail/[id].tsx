import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import { ReportPhoto } from "@/components/ReportPhoto";
import React, { useCallback, useEffect, useState } from "react";
import { Image, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { router, useLocalSearchParams } from "expo-router";
import { goBack } from "@/lib/navigation";
import { Card, Pill, Screen, SecondaryButton } from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage } from "@/lib/errorMessages";
import { fetchReportDetail, ReportDetail } from "@/lib/reports";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { formatDate } from "@/lib/date";
import { photoPhaseLabel } from "@/i18n";
import { kindLabel } from "@/lib/workEntries";

export default function WorkerReportDetail() {
  const styles = useStyles();

  const { id } = useLocalSearchParams<{ id: string }>();
  const { language, t } = useLanguage();
  const [report, setReport] = useState<ReportDetail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const labels =
    language === "it"
      ? {
          back: "Home",
          work: "Lavoro eseguito",
          materials: "Materiali",
          photos: "Foto",
          problems: "Problemi / note",
          hours: "Ore",
          empty: "Nessuno",
          rejection: "Motivo del rifiuto",
        }
      : {
          back: "Home",
          work: "Work completed",
          materials: "Materials",
          photos: "Photos",
          problems: "Problems / notes",
          hours: "Hours",
          empty: "None",
          rejection: "Rejection reason",
        };
  const load = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      setReport(await fetchReportDetail(id));
    } catch (e) {
      setError(errorMessage(e, t, t("live.loadError")));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }
  if (!report)
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <Pressable accessibilityRole="button" onPress={() => goBack("/(worker)/(tabs)/home")}>
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>
        <Text style={styles.muted}>{error || t("live.loading")}</Text>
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
        <Pressable accessibilityRole="button" onPress={() => goBack("/(worker)/(tabs)/home")}>
          <Text style={styles.back}>‹ {labels.back}</Text>
        </Pressable>
        <View style={styles.head}>
          <View style={styles.flex}>
            <Text style={styles.title}>{kindLabel(report.siteName, language === "it")}</Text>
            <Text style={styles.muted}>
              {formatDate(report.workDate)} · {report.startTime}–
              {report.endTime} · {report.hours.toFixed(1)}h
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
        {report.status === "rejected" || report.status === "draft" ? (
          <SecondaryButton
            label={language === "it" ? "Modifica e invia" : "Edit and submit"}
            onPress={() =>
              router.push(`/(worker)/edit-report/${report.id}` as never)
            }
          />
        ) : null}
        {report.materialNotes ? (
          <Card>
            <Text style={styles.section}>{labels.materials}</Text>
            <Text>{report.materialNotes}</Text>
          </Card>
        ) : null}
        <Card>
          <Text style={styles.section}>{labels.work}</Text>
          <Text style={styles.body}>{report.description}</Text>
        </Card>
        {report.problems ? (
          <Card>
            <Text style={styles.section}>{labels.problems}</Text>
            <Text style={styles.body}>{report.problems}</Text>
          </Card>
        ) : null}
        {report.rejectionNote ? (
          <Card>
            <Text style={styles.section}>{labels.rejection}</Text>
            <Text style={styles.rejection}>{report.rejectionNote}</Text>
          </Card>
        ) : null}
        <Card>
          <Text style={styles.section}>{labels.materials}</Text>
          {report.materials.length ? (
            report.materials.map((m) => (
              <View key={`${m.itemId}-${m.name}`} style={styles.row}>
                <Text style={styles.body}>{m.name}</Text>
                <Text style={styles.value}>
                  {m.quantity} {m.unit}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.muted}>{labels.empty}</Text>
          )}
        </Card>
        <Card>
          <Text style={styles.section}>{labels.photos}</Text>
          {report.photos.length ? (
            <View style={styles.grid}>
              {report.photos.map((p) => (
                <View key={p.id} style={styles.photoWrap}>
                  <ReportPhoto
                    uri={p.url}
                    storagePath={p.path}
                    style={styles.photo}
                  />
                  <Text style={styles.phase}>{photoPhaseLabel(p.phase, language).toUpperCase()}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={styles.muted}>{labels.empty}</Text>
          )}
        </Card>
      </ScrollView>
    </Screen>
  );
}
const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content: { gap: 14, paddingBottom: 30 },
  back: { color: colors.blue, fontWeight: "800", fontSize: 16, paddingVertical: 13 },
  head: { flexDirection: "row", gap: 12 },
  flex: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontWeight: "900", fontSize: 27 },
  muted: { color: colors.muted, marginTop: 4 },
  section: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 16,
    marginBottom: 8,
  },
  body: { color: colors.text, lineHeight: 20 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
    marginVertical: 4,
  },
  value: { color: colors.text, fontWeight: "900", flexShrink: 1, textAlign: "right" },
  rejection: { color: colors.red, fontWeight: "800", marginTop: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  photoWrap: { flexGrow: 1, flexBasis: 140, minWidth: 0, maxWidth: 420 },
  photo: {
    width: "100%",
    aspectRatio: 1.25,
    borderRadius: 12,
    backgroundColor: colors.border,
  },
  phase: { color: colors.muted, fontSize: 10, fontWeight: "800", marginTop: 4 },
}));
