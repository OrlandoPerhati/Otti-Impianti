import { HoverableRow } from "@/components/HoverableRow";
import { AppDialog } from "@/components/AppDialog";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { Card, DangerButton, Pill, Screen, SecondaryButton } from "@/components/ui";
import { glassHoverStyle, useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useBusinessDate } from "@/hooks/useBusinessDate";
import { formatDate } from "@/lib/date";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage } from "@/lib/errorMessages";
import { DashboardMetrics, fetchDashboardMetrics, fetchJobSites } from "@/lib/data";
import { demoMode } from "@/lib/supabase";
import { JobSite } from "@/types";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";
import { SwipeDeleteRow } from "@/components/SwipeDeleteRow";
import { deleteDailyReport, fetchAllReports, ReportListItem } from "@/lib/reports";
import { kindLabel } from "@/lib/workEntries";

const initial: DashboardMetrics = {activeSites: 0, techniciansToday: 0, hoursToday: 0, materialsToday: 0, lowStockCount: 0};
type Icon = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

function Stat({label, value, icon, onPress}: {label: string; value: string; icon: Icon; onPress: () => void}) {
  const { colors } = useTheme();
  const styles = useStyles();

  const reduced = useReducedMotion();
  const { isCompact } = useResponsiveLayout();
  return <HoverableRow accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({hovered, pressed}: {hovered?: boolean; pressed: boolean}) => [styles.statPress, isCompact && styles.statCompact, glassHoverStyle, hovered && !reduced && styles.hover, pressed && styles.pressed]}>
    <Card style={[styles.stat, isCompact && { padding: 14 }]}>
      <View style={styles.statTop}><MaterialCommunityIcons name={icon} size={19} color={colors.blue} />
        <MaterialCommunityIcons name="arrow-top-right" size={16} color={colors.muted} /></View>
      <Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text>
    </Card>
  </HoverableRow>;
}
export default function AdminDashboard() {
  const { colors } = useTheme();
  const styles = useStyles();

  const { user } = useAuth();
  const { t, language } = useLanguage();
  const it = language === "it";
  const reduced = useReducedMotion();
  const businessDate = useBusinessDate();
  const { isDesktopWeb, isCompact } = useResponsiveLayout();
  const [metrics, setMetrics] = useState(initial);
  const [sites, setSites] = useState<JobSite[]>([]);
  const [reports, setReports] = useState<ReportListItem[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<ReportListItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const load = useCallback(async () => {
    try {
      const [nextMetrics, nextSites, nextReports] = await Promise.all([
        fetchDashboardMetrics(), fetchJobSites(), fetchAllReports(),
      ]);
      setMetrics(nextMetrics); setSites(nextSites); setReports(nextReports);
      setLoaded(true); setError("");
    } catch (e) {
      setError(errorMessage(e, t, t("live.loadError")));
    }
  }, [t]);
  useEffect(() => { void load(); }, [load, businessDate]);
  useRealtimeRefresh("admin-dashboard", ["daily_reports", "stock_movements", "job_assignments", "job_sites"], load);
  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }
  async function confirmDelete() {
    if (!pendingDelete || deleting) return;
    setDeleting(true); setDeleteError("");
    try {
      await deleteDailyReport(pendingDelete.id);
      setPendingDelete(null);
      await load();
    } catch (e) {
      setDeleteError(errorMessage(e, t, (it ? "Eliminazione non riuscita." : "Could not delete report.")));
    } finally { setDeleting(false); }
  }
  const activeSites = sites.filter(site => site.status === "active");
  const submitted = reports.filter(report => report.status === "submitted").length;
  const reviewed = reports.filter(report => report.status === "approved").length;
  const pendingMaterials = reports.filter(report => report.materialReviewPending).length;
  const weekly = useMemo(() => Array.from({length: 7}, (_, index) => {
    const date = new Date(businessDate + "T12:00:00Z");
    date.setUTCDate(date.getUTCDate() - 6 + index);
    const iso = date.toISOString().slice(0, 10);
    return {
      date: iso,
      label: date.toLocaleDateString(it ? "it-IT" : "en-GB", {weekday: "short", timeZone: "UTC"}),
      hours: reports.filter(report => report.workDate === iso && report.status === "approved"
        && ["cantiere", "intervento"].includes(report.workKind || "cantiere")).reduce((total, report) => total + report.hours, 0),
    };
  }), [businessDate, reports, it]);
  const maxHours = Math.max(8, ...weekly.map(day => day.hours));
  const totalHours = weekly.reduce((sum, day) => sum + day.hours, 0);
  const reportTotal = reports.length;
  const approvedPercent = reportTotal ? Math.round(reviewed / reportTotal * 100) : 0;
  const number = (value: number) => value.toLocaleString(it ? "it-IT" : "en-GB", {maximumFractionDigits: 1});
  const goReports = () => router.navigate("/(admin)/(tabs)/reports");
  return <Screen onRefresh={refresh} refreshing={refreshing}>
    <ScrollView rowRoom contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <View style={[styles.heading, isCompact && styles.headingCompact]}>
        <View style={{flex: 1}}>
          <Text style={[styles.title, isCompact && {fontSize: 25}]}>{t("adminDashboard.greeting")}, {user?.fullName.split(" ")[0]}</Text>
        </View>
        <HoverableRow surface accessibilityRole="button" onPress={() => router.navigate("/(admin)/monthly-hours")} style={styles.hoursButton}>
          <MaterialCommunityIcons name="clock-outline" size={17} color={colors.navy} />
          <Text style={styles.buttonText}>{it ? "Ore lavorate" : "Monthly hours"}</Text>
        </HoverableRow>
      </View>
      {(error || !loaded || demoMode) && <Text accessibilityRole={error ? "alert" : "text"} style={[styles.subtitle, error && {color: colors.red}]}>
        {error || (demoMode ? (it ? "Anteprima con dati dimostrativi" : "Preview with sample data") : t("live.loading"))}
      </Text>}
      <View style={styles.stats}>
        <Stat icon="office-building-outline" label={it ? "Cantieri attivi" : "Active job sites"} value={loaded ? String(metrics.activeSites) : "—"} onPress={() => router.navigate("/(admin)/(tabs)/cantieri")} />
        <Stat icon="account-hard-hat-outline" label={it ? "Operai oggi" : "Workers today"} value={loaded ? String(metrics.techniciansToday) : "—"} onPress={() => router.navigate("/(admin)/(tabs)/operai")} />
        <Stat icon="clock-outline" label={it ? "Ore di oggi" : "Hours today"} value={loaded ? number(metrics.hoursToday) + " h" : "—"} onPress={() => router.navigate("/(admin)/monthly-hours")} />
        <Stat icon="package-variant-closed" label={it ? "Materiali di oggi" : "Materials today"} value={loaded ? "€ " + number(metrics.materialsToday) : "—"} onPress={() => router.navigate("/(admin)/(tabs)/magazzino")} />
      </View>
      <View style={[styles.columns, !isDesktopWeb && styles.stacked]}>
        <Card style={[styles.chartCard, isDesktopWeb && {flex: 1.55}]}>
          <View style={styles.sectionHead}><View style={{flex: 1}}>
            <Text style={styles.sectionTitle}>{it ? "Ore approvate" : "Approved hours"}</Text>
            <Text style={styles.subtitle}>{it ? "Ultimi 7 giorni" : "Last 7 days"}</Text>
          </View><Text style={styles.chartTotal}>{number(totalHours)} <Text style={styles.unit}>h</Text></Text></View>
          <View style={styles.chart} accessibilityLabel={weekly.map(day => day.label + " " + number(day.hours) + " h").join(", ")}>
            {weekly.map(day => <View key={day.date} style={styles.barColumn}>
              <Text style={styles.barValue}>{number(day.hours)}</Text>
              <View style={styles.barTrack}>
                <LinearGradient colors={[colors.chartLight, colors.chartDark]} style={[styles.bar, {height: Math.max(day.hours ? 8 : 2, day.hours / maxHours * 108)}]} />
              </View>
              <Text style={styles.barLabel}>{day.label}</Text>
            </View>)}
          </View>
        </Card>
        <Card style={[styles.reviewCard, isDesktopWeb && {flex: 1}]}>
          <View style={styles.sectionHead}><Text style={styles.sectionTitle}>{it ? "Rapportini" : "Reports"}</Text>
            <MaterialCommunityIcons name="clipboard-check-outline" size={20} color={colors.blue} /></View>
          <View style={styles.approvalRow}><Text style={styles.approvalValue}>{approvedPercent}%</Text>
            <Text style={styles.approvalText}>{it ? "approvati" : "approved"}</Text></View>
          <View style={styles.progressTrack}><View style={[styles.progressFill, {width: (approvedPercent + "%") as `${number}%`}]} /></View>
          <HoverableRow bleed accessibilityRole="button" onPress={goReports} style={styles.reviewLine}>
            <Text style={styles.body}>{it ? "Da approvare" : "Awaiting approval"}</Text><Text style={styles.count}>{submitted} ›</Text>
          </HoverableRow>
          <HoverableRow bleed accessibilityRole="button" onPress={goReports} style={styles.reviewLine}>
            <Text style={styles.body}>{it ? "Materiali da verificare" : "Materials to review"}</Text><Text style={styles.count}>{pendingMaterials} ›</Text>
          </HoverableRow>
          {metrics.lowStockCount > 0 && <HoverableRow bleed accessibilityRole="button" onPress={() => router.navigate("/(admin)/(tabs)/magazzino")} style={styles.stockNotice}>
            <MaterialCommunityIcons name="alert-circle-outline" size={17} color={colors.orange} />
            <Text style={[styles.body, {color: colors.orange}]}>{metrics.lowStockCount} {it ? "articoli sotto scorta" : "low-stock items"} ›</Text>
          </HoverableRow>}
        </Card>
      </View>
      <View style={[styles.columns, !isDesktopWeb && styles.stacked]}>
        <View style={styles.listPanel}>
          <View style={styles.sectionHead}><Text style={styles.sectionTitle}>{t("adminDashboard.activeSites")}</Text>
            <HoverableRow bleed accessibilityRole="button" onPress={() => router.navigate("/(admin)/(tabs)/cantieri")}><Text style={styles.link}>{t("adminDashboard.viewAll")} ›</Text></HoverableRow></View>
          {activeSites.slice(0, 3).map(site => <HoverableRow key={site.id} accessibilityRole="button"
            onPress={() => router.push({pathname: "/(admin)/cantiere/[id]", params: {id: site.id}})}
            style={({hovered, pressed}: {hovered?: boolean; pressed: boolean}) => [glassHoverStyle, hovered && !reduced && styles.hover, pressed && styles.pressed]}>
            <Card style={styles.listRow}><View style={styles.rowIcon}><MaterialCommunityIcons name="office-building-marker-outline" size={23} color={colors.blue} /></View>
              <View style={{flex: 1, minWidth: 0}}><Text numberOfLines={1} style={styles.rowTitle}>{site.name}</Text>
                <Text numberOfLines={1} style={styles.subtitle}>{site.clientName}{site.city ? " · " + site.city : ""}</Text></View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={colors.blue} />
            </Card>
          </HoverableRow>)}
          {loaded && !activeSites.length && <Card><Text style={styles.body}>{t("adminDashboard.noActiveSites")}</Text></Card>}
        </View>
        <View style={styles.listPanel}>
          <View style={styles.sectionHead}><Text style={styles.sectionTitle}>{t("adminDashboard.recentReports")}</Text>
            <HoverableRow bleed accessibilityRole="button" onPress={goReports}><Text style={styles.link}>{t("adminDashboard.viewAll")} ›</Text></HoverableRow></View>
          {reports.slice(0, 3).map(report => <SwipeDeleteRow key={report.id} onDelete={() => {setDeleteError(""); setPendingDelete(report);}}>
            <HoverableRow accessibilityRole="button" onPress={() => router.push({pathname: "/(admin)/report/[id]", params: {id: report.id}})}>
              <Card style={styles.listRow}><View style={{flex: 1, minWidth: 0}}>
                <Text style={styles.rowTitle} numberOfLines={1}>{report.workerName}</Text>
                <Text style={styles.subtitle} numberOfLines={1}>{kindLabel(report.siteName, it)} · {formatDate(report.workDate)}</Text>
              </View><Pill label={t(`common.${report.status}`)} tone={report.status === "approved" ? "green" : report.status === "rejected" ? "red" : report.status === "submitted" ? "orange" : "blue"} /></Card>
            </HoverableRow>
          </SwipeDeleteRow>)}
          {loaded && !reports.length && <Card><Text style={styles.body}>{t("adminDashboard.noRecentReports")}</Text></Card>}
        </View>
      </View>
    </ScrollView>
    <AppDialog visible={!!pendingDelete} onClose={() => {if (!deleting) setPendingDelete(null);}}>
      <Card style={styles.dialog}>
        <Text style={styles.sectionTitle}>{it ? "Eliminare il rapportino?" : "Delete this report?"}</Text>
        <Text style={styles.body}>{pendingDelete?.workerName} · {kindLabel(pendingDelete?.siteName || "", it)}</Text>
        <Text style={styles.subtitle}>{it ? "Il rapportino verrà rimosso dalle viste e i movimenti dei materiali verranno annullati." : "The report will be removed from views and its material movements will be reversed."}</Text>
        {!!deleteError && <Text accessibilityRole="alert" style={{color: colors.red}}>{deleteError}</Text>}
        <View style={styles.dialogActions}>
          <SecondaryButton disabled={deleting} onPress={() => setPendingDelete(null)} label={it ? "Annulla" : "Cancel"}/>
          <DangerButton disabled={deleting} onPress={confirmDelete} label={deleting ? "…" : (it ? "Elimina" : "Delete")}/>
        </View>
      </Card>
    </AppDialog>
  </Screen>;
}
const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content: {gap: 22, paddingBottom: 36},
  heading: {flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 14},
  headingCompact: {flexDirection: "column", alignItems: "flex-start"},
  title: {fontSize: 29, fontWeight: "700", letterSpacing: -1, color: colors.text},
  subtitle: {fontSize: 12, lineHeight: 18, color: colors.muted, marginTop: 4},
  hoursButton: {flexDirection: "row", alignItems: "center", minHeight: 48, gap: 7, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border},
  buttonText: {fontSize: 12, fontWeight: "700", color: colors.navy},
  stats: {flexDirection: "row", flexWrap: "wrap", gap: 12},
  statPress: {flex: 1, minWidth: 140, borderRadius: 22},
  statCompact: {flexBasis: "45%", minWidth: 0},
  stat: {minHeight: 132, padding: 18},
  statTop: {flexDirection: "row", alignItems: "center", justifyContent: "space-between"},
  statValue: {fontSize: 32, fontWeight: "600", letterSpacing: -1.5, color: colors.text, marginTop: 14},
  statLabel: {fontSize: 12, fontWeight: "500", color: colors.muted, marginTop: 5},
  columns: {flexDirection: "row", gap: 18, alignItems: "stretch"},
  stacked: {flexDirection: "column"},
  chartCard: {padding: 22, minWidth: 0},
  reviewCard: {padding: 22, minWidth: 0},
  sectionHead: {flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12},
  sectionTitle: {fontSize: 15, fontWeight: "700", color: colors.text, flexShrink: 1},
  chartTotal: {fontSize: 28, letterSpacing: -1, fontWeight: "600", color: colors.text},
  unit: {fontSize: 14, color: colors.muted},
  chart: {flexDirection: "row", gap: 5, paddingTop: 20, minHeight: 178},
  barColumn: {flex: 1, minWidth: 0, alignItems: "center", gap: 7},
  barTrack: {height: 108, width: "100%", maxWidth: 30, justifyContent: "flex-end", backgroundColor: "rgba(32,63,104,0.08)", borderRadius: 8, overflow: "hidden"},
  bar: {width: "100%", borderRadius: 7},
  barLabel: {fontSize: 10, color: colors.muted},
  barValue: {fontSize: 10, color: colors.muted},
  approvalRow: {flexDirection: "row", gap: 10, alignItems: "baseline", marginTop: 18},
  approvalValue: {fontSize: 36, fontWeight: "600", letterSpacing: -1.5, color: colors.text},
  approvalText: {fontSize: 12, color: colors.muted},
  progressTrack: {height: 6, borderRadius: 4, backgroundColor: colors.navySoft, overflow: "hidden", marginTop: 10, marginBottom: 15},
  progressFill: {height: "100%", borderRadius: 4, backgroundColor: colors.primary},
  reviewLine: {flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 48, gap: 10},
  body: {color: colors.text, fontSize: 12, lineHeight: 18, flexShrink: 1},
  count: {color: colors.blue, fontWeight: "700", fontSize: 13},
  stockNotice: {flexDirection: "row", alignItems: "center", minHeight: 48, gap: 8, paddingVertical: 10, marginTop: 8, borderTopWidth: 1, borderTopColor: colors.borderSubtle},
  listPanel: {flex: 1, gap: 10, minWidth: 0},
  listRow: {flexDirection: "row", gap: 12, alignItems: "center", minHeight: 88, padding: 16},
  rowIcon: {width: 42, height: 42, borderRadius: 13, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center"},
  rowTitle: {fontSize: 13, fontWeight: "700", color: colors.text},
  link: {color: colors.blue, fontSize: 12, fontWeight: "700", paddingVertical: 15},
  hover: {transform: [{translateY: -2}]},
  pressed: {opacity: 0.75},
  modalBackdrop: {flex: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: colors.overlay},
  dialog: {maxWidth: 440, width: "100%", gap: 12, backgroundColor: colors.card},
  dialogActions: {flexDirection: "row", flexWrap: "wrap", gap: 16, justifyContent: "space-between", marginTop: 10},
}));
