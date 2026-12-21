import { HoverableRow } from "@/components/HoverableRow";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useCallback, useMemo, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { Alert } from "@/lib/alert";
import { AppText as Text } from "@/components/AppText";
import { useFocusEffect, router } from "expo-router";
import { Card, Header, Pill, Screen } from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage } from "@/lib/errorMessages";
import {
  deleteDailyReport,
  fetchAllReports,
  ReportListItem,
} from "@/lib/reports";
import { fetchJobSites } from "@/lib/data";
import { JobSite } from "@/types";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { kindLabel } from "@/lib/workEntries";
import { formatDate } from "@/lib/date";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { SwipeDeleteRow } from "@/components/SwipeDeleteRow";
import { GlassLayer } from "@/components/Glass";

function statusTone(status: ReportListItem["status"]) {
  if (status === "approved") return "green" as const;
  if (status === "rejected") return "red" as const;
  if (status === "submitted") return "orange" as const;
  return "blue" as const;
}

function siteStatusTone(status: JobSite["status"]) {
  if (status === "active") return "green" as const;
  if (status === "completed") return "blue" as const;
  return "orange" as const;
}

type JobSiteReportGroup = {
  site: JobSite;
  reports: ReportListItem[];
};

export default function AdminReportsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();

  const { t, language } = useLanguage();
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [jobSites, setJobSites] = useState<JobSite[]>([]);
  const [expandedSites, setExpandedSites] = useState<Set<string>>(
    () => new Set(),
  );
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const it = language === "it";
  const [tab, setTab] = useState<"sites" | "calls" | "leave">("sites");
  const [reviewOpen, setReviewOpen] = useState(false);
  const pending = reports.filter(r => r.materialReviewPending);
  const filtered = reports.filter(r => tab === "calls" ? r.workKind === "intervento" :
    ["ferie", "permesso", "malattia"].includes(r.workKind || ""));

  const labels =
    language === "it"
      ? {
          title: "Report",
          empty: "Non ci sono ancora cantieri.",
          materials: "materiali",
          open: "Tocca per aprire",
          report: "report",
          reports: "report",
          noReports: "Nessun report per questo cantiere.",
          expand: "Mostra report",
          collapse: "Nascondi report",
          planned: "DA INIZIARE",
          active: "IN CORSO",
          completed: "COMPLETATO",
          deleteTitle: "Elimina report?",
          deleteBody:
            "Il report verrà rimosso dalle viste normali. Se era già approvato, i materiali verranno restituiti automaticamente al magazzino. L’operazione resterà nel registro attività.",
          deleteConfirm: "Elimina report",
          cancel: "Annulla",
          deleteError: "Impossibile eliminare il report.",
        }
      : {
          title: "Reports",
          empty: "There are no job sites yet.",
          materials: "materials",
          open: "Tap to open",
          report: "report",
          reports: "reports",
          noReports: "No reports for this job site yet.",
          expand: "Show reports",
          collapse: "Hide reports",
          planned: "PLANNED",
          active: "IN PROGRESS",
          completed: "COMPLETED",
          deleteTitle: "Delete report?",
          deleteBody:
            "The report will disappear from normal views. If it was already approved, its materials will automatically be restored to inventory. The action will remain in the activity log.",
          deleteConfirm: "Delete report",
          cancel: "Cancel",
          deleteError: "Could not delete the report.",
        };

  const load = useCallback(async () => {
    try {
      setError(null);

      const [nextReports, nextJobSites] = await Promise.all([
        fetchAllReports(),
        fetchJobSites(),
      ]);

      setReports(nextReports);
      setJobSites(nextJobSites);
    } catch (e) {
      setError(errorMessage(e, t, t("live.loadError")));
    }
  }, [t]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useRealtimeRefresh(
    "admin-reports-by-jobsite",
    ["daily_reports", "job_sites"],
    load,
  );

  const groups = useMemo<JobSiteReportGroup[]>(() => {
    const reportsBySite = new Map<string, ReportListItem[]>();

    for (const report of reports) {
      const current = reportsBySite.get(report.siteId) || [];
      current.push(report);
      reportsBySite.set(report.siteId, current);
    }

    return [...jobSites]
      .sort((a, b) => {
        if (a.status === "active" && b.status !== "active") return -1;
        if (a.status !== "active" && b.status === "active") return 1;
        return a.name.localeCompare(b.name);
      })
      .map((site) => ({
        site,
        reports: reportsBySite.get(site.id) || [],
      }));
  }, [jobSites, reports, language]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function toggleSite(siteId: string) {
    setExpandedSites((current) => {
      const next = new Set(current);

      if (next.has(siteId)) {
        next.delete(siteId);
      } else {
        next.add(siteId);
      }

      return next;
    });
  }

  function openReport(reportId: string) {
    router.push({
      pathname: "/(admin)/report/[id]",
      params: { id: reportId },
    });
  }

  function requestDelete(report: ReportListItem) {
    const reportIdentity =
      language === "it"
        ? `${report.workerName} · ${report.siteName} · ${formatDate(report.workDate)}`
        : `${report.workerName} · ${report.siteName} · ${formatDate(report.workDate)}`;

    Alert.alert(
      labels.deleteTitle,
      `${reportIdentity}\n\n${labels.deleteBody}`,
      [
        {
          text: labels.cancel,
          style: "cancel",
        },
        {
          text: labels.deleteConfirm,
          style: "destructive",
          onPress: async () => {
            try {
              await deleteDailyReport(report.id);
              await load();
            } catch (e) {
              Alert.alert(
                labels.deleteError,
                errorMessage(e, t, labels.deleteError),
              );
            }
          },
        },
      ],
      {
        cancelable: true,
      },
    );
  }

  function siteStatusLabel(status: JobSite["status"]) {
    if (status === "active") return labels.active;
    if (status === "completed") return labels.completed;
    return labels.planned;
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <ScrollView
        rowRoom
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        <Header title={labels.title} />
        <HoverableRow accessibilityRole="button" compact bleed style={styles.action} onPress={() => router.push("/(admin)/monthly-hours")}>
          <Text style={styles.link}>{it ? "Ore lavorate" : "Monthly hours"} ›</Text>
        </HoverableRow>
        {pending.length > 0 && <Card>
          <HoverableRow accessibilityRole="button" accessibilityState={{ expanded: reviewOpen }} onPress={() => setReviewOpen(!reviewOpen)} compact bleed style={styles.action}>
            <Text style={styles.link}>{it ? "Materiali da verificare" : "Materials awaiting review"} ({pending.length}) {reviewOpen ? "⌄" : "›"}</Text>
          </HoverableRow>
          {reviewOpen && pending.map(r => <HoverableRow key={r.id} accessibilityRole="button" compact bleed style={styles.action} onPress={() => openReport(r.id)}>
            <Text>{formatDate(r.workDate)} · {r.workerName} · {r.siteName} ›</Text>
          </HoverableRow>)}
        </Card>}
        <Card style={{padding:5}}><View style={styles.tabs}>
          {(["sites", "calls", "leave"] as const).map((key, index) =>
            <HoverableRow accessibilityRole="tab" accessibilityState={{selected: tab === key}} key={key} onPress={() => setTab(key)} style={[styles.tab, tab === key && {backgroundColor: colors.primary}]}>
              <Text style={[styles.tabText, tab === key && {color:colors.primaryText}]}>{(it ? ["Cantieri","Interventi","Assenze"] : ["Job sites","Service calls","Leave"])[index]}</Text>
            </HoverableRow>)}
        </View></Card>
        {/* No fade here: switching category is a frequent action, so the new list appears at once. */}
        <View key={tab} style={{gap: 12}}>
        {tab !== "sites" && filtered.map(r => <SwipeDeleteRow key={r.id} onDelete={() => requestDelete(r)}>
          <HoverableRow accessibilityRole="button" onPress={() => openReport(r.id)}>
            <Card style={styles.reportCard}>
              <Text style={styles.worker}>{tab === "calls" ? r.siteName : kindLabel(r.workKind || "", it)}</Text>
              <Text style={styles.meta}>{formatDate(r.workDate)} · {r.workerName}</Text>
              <Text>{r.startTime}–{r.endTime} · {t(`common.${r.status}`)}</Text>
            </Card>
          </HoverableRow>
        </SwipeDeleteRow>)}
        {tab !== "sites" && !filtered.length && !error && <Text style={styles.empty}>{it ? "Nessun report in questa categoria." : "No reports in this category."}</Text>}

        {error ? (
          <Card style={styles.errorCard}>
            <Text style={styles.errorTitle}>{t("live.loadError")}</Text>
            <Text style={styles.errorText}>{error}</Text>
          </Card>
        ) : null}

        {tab === "sites" && !error && groups.length === 0 ? (
          <Card>
            <Text style={styles.empty}>{labels.empty}</Text>
          </Card>
        ) : null}

        {tab === "sites" && groups.map(({ site, reports: siteReports }) => {
          const expanded = expandedSites.has(site.id);
          const reportWord =
            siteReports.length === 1 ? labels.report : labels.reports;

          return (
            <View key={site.id} style={styles.siteGroup}>
              <HoverableRow
                surface
                accessibilityRole="button"
                accessibilityLabel={`${site.name}, ${
                  expanded ? labels.collapse : labels.expand
                }`}
                onPress={() => toggleSite(site.id)}
                style={({ pressed }) => [
                  styles.siteHeader,
                  pressed && styles.pressed,
                ]}
              >
                <GlassLayer radius={16}/>
                <View
                  style={[
                    styles.arrowCircle,
                    expanded && styles.arrowCircleExpanded,
                  ]}
                >
                  <Text
                    style={[styles.arrow, expanded && styles.arrowExpanded]}
                  >
                    ›
                  </Text>
                </View>

                <View style={styles.siteHeaderText}>
                  <Text style={styles.siteName}>{site.name}</Text>
                  <Text style={styles.siteMeta}>
                    {site.city}
                    {site.clientName ? ` · ${site.clientName}` : ""}
                  </Text>
                  <Text style={styles.reportCount}>
                    {siteReports.length} {reportWord}
                  </Text>
                </View>

                <Pill
                  label={siteStatusLabel(site.status)}
                  tone={siteStatusTone(site.status)}
                />
              </HoverableRow>

              {expanded ? (
                <View style={styles.reportList}>
                  {siteReports.length ? (
                    siteReports.map((report) => (
                      <SwipeDeleteRow
                        key={report.id}
                        onDelete={() => requestDelete(report)}
                      >
                        <HoverableRow
                          accessibilityRole="button"
                          accessibilityLabel={`${report.workerName}, ${formatDate(report.workDate)}`}
                          onPress={() => openReport(report.id)}
                          style={({ pressed }) => pressed && styles.pressed}
                        >
                          <Card style={styles.reportCard}>
                            <View style={styles.rowBetween}>
                              <View style={styles.flex}>
                                <Text style={styles.worker}>
                                  {report.workerName}
                                </Text>
                                <Text style={styles.date}>
                                  {formatDate(report.workDate)}
                                </Text>
                              </View>

                              <Pill
                                label={t(`common.${report.status}`)}
                                tone={statusTone(report.status)}
                              />
                            </View>

                            <Text>{report.siteName}</Text>
                            <View style={styles.metaRow}>
                              <Text style={styles.meta}>
                                {report.startTime}–{report.endTime}
                              </Text>
                              <Text style={styles.meta}>
                                {report.hours.toFixed(1)} h
                              </Text>
                            </View>

                            <Text style={styles.description} numberOfLines={2}>
                              {report.description}
                            </Text>

                            <View style={styles.footer}>
                              <Text style={styles.footerText}>
                                {report.materialCount} {labels.materials}
                              </Text>
                              <Text style={styles.openText}>
                                {labels.open} ›
                              </Text>
                            </View>
                          </Card>
                        </HoverableRow>
                      </SwipeDeleteRow>
                    ))
                  ) : (
                    <Card style={styles.noReportsBox}>
                      <Text style={styles.noReportsText}>
                        {labels.noReports}
                      </Text>
                    </Card>
                  )}
                </View>
              ) : null}
            </View>
          );
        })}
        </View>
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  tabs: { flexDirection: "row", gap: 4 },
  tabText: {fontSize:12,fontWeight:"800",color:colors.muted,textAlign:"center",flexShrink:1},
  tab: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 10, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", borderRadius: 10 },
  action: { minHeight: 48, justifyContent: "center" },
  link: { color: colors.blue, fontWeight: "800", flexShrink: 1 },
  content: {
    gap: 12,
    paddingBottom: 28,
  },

  siteGroup: {
    gap: 8,
  },

  siteHeader: {
    minHeight: 88,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },

  arrowCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.blueSoft,
  },

  arrowCircleExpanded: {
    backgroundColor: colors.blueSoft,
  },

  arrow: {
    color: colors.blue,
    fontSize: 29,
    lineHeight: 29,
    fontWeight: "700",
    transform: [{ rotate: "0deg" }],
  },

  arrowExpanded: {
    transform: [{ rotate: "90deg" }],
  },

  siteHeaderText: {
    flex: 1,
    minWidth: 0,
  },

  siteName: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 18,
  },

  siteMeta: {
    color: colors.muted,
    marginTop: 3,
  },

  reportCount: {
    color: colors.blue,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 5,
  },

  reportList: {
    gap: 9,
    paddingLeft: 12,
  },

  reportCard: {
    gap: 10,
  },

  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 10,
  },

  flex: {
    flex: 1,
  },

  worker: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 16,
  },

  date: {
    color: colors.muted,
    marginTop: 3,
    fontSize: 13,
  },

  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },

  meta: {
    color: colors.muted,
    fontWeight: "600",
  },

  description: {
    color: colors.text,
    lineHeight: 20,
  },

  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },

  footerText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "700",
  },

  openText: {
    color: colors.blue,
    fontWeight: "800",
    fontSize: 12,
  },

  noReportsBox: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
    borderRadius: 14,
    padding: 16,
    backgroundColor: colors.card,
  },

  noReportsText: {
    color: colors.muted,
    textAlign: "center",
  },

  pressed: {
    opacity: 0.65,
  },

  empty: {
    color: colors.muted,
    textAlign: "center",
    paddingVertical: 14,
  },

  errorCard: {
    backgroundColor: colors.redSoft,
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
