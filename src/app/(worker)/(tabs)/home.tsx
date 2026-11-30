import { HoverableRow } from "@/components/HoverableRow";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useCallback, useEffect, useState } from "react";
import { Platform, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Card, Pill, Screen } from "@/components/ui";
import { glassStyle, useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { useBusinessDate } from "@/hooks/useBusinessDate";
import { formatDate } from "@/lib/date";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { fetchWorkerHome, WorkerHomeData } from "@/lib/data";
import { demoMode } from "@/lib/supabase";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";

export default function WorkerHome() {
  const { colors } = useTheme();
  const styles = useStyles();

  const { user } = useAuth();
  const { t, language } = useLanguage();
  const businessDate = useBusinessDate();
  const { isCompact } = useResponsiveLayout();
  const [data, setData] = useState<WorkerHomeData>({
    site: null,
    recentReports: [],
  });
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const labels =
    language === "it"
      ? {
          today: "OGGI",
          shift: "Il tuo turno",
          ready: "Report di fine giornata",
          readyBody: "Registra lavoro, materiali e foto quando hai finito.",
          open: "Compila report",
        }
      : {
          today: "TODAY",
          shift: "Your shift",
          ready: "End-of-day report",
          readyBody: "Log work, materials and photos when you are finished.",
          open: "Fill report",
        };

  const load = useCallback(async () => {
    if (!user) return;

    try {
      setError(null);
      setData(await fetchWorkerHome(user.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("live.loadError"));
    }
  }, [user, t]);

  useEffect(() => {
    load();
  }, [load, businessDate]);

  useRealtimeRefresh("worker-home", ["daily_reports", "job_assignments"], load);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} />
        }
      >
        <View style={styles.greetingRow}>
          <View style={styles.greetingText}>
            <Text
              numberOfLines={isCompact ? 2 : 1}
              style={[styles.greeting, isCompact && styles.greetingCompact]}
            >
              {t("workerHome.hello")}, {(user?.fullName || "").split(" ")[0]}
            </Text>
            <Text style={styles.pageTitle}>{t("workerHome.todayShift")}</Text>
          </View>

          <Pill
            label={demoMode ? t("live.demoData") : t("live.backendConnected")}
            tone={demoMode ? "orange" : "green"}
          />
        </View>

        {error ? (
          <Card style={styles.errorCard}>
            <Text style={styles.error}>{error}</Text>
          </Card>
        ) : null}

        {data.sites && data.sites.length > 1 ? (
          <Card>
            <Text style={{ fontWeight: "800" }}>
              {language === "it" ? "I tuoi cantieri" : "Your assigned sites"}
            </Text>
            {data.sites.map((s) => (
              <Text key={s.id} style={{ marginTop: 8 }}>
                {s.name} · {s.city}
              </Text>
            ))}
          </Card>
        ) : null}
        {data.site ? (
          <Card style={[styles.shiftShell,{padding:0}]}>
            <View style={styles.shiftTop}>
              <View style={styles.shiftTopRow}>
                <View>
                  <Text style={styles.shiftEyebrow}>{labels.today}</Text>
                  <Text style={styles.shiftLabel}>{labels.shift}</Text>
                </View>

                <View style={styles.timePill}>
                  <MaterialCommunityIcons
                    name="clock-outline"
                    size={16}
                    color={colors.text}
                  />
                  <Text style={styles.timeText}>
                    {language === "it"
                      ? "Le tue attività"
                      : "Your work entries"}
                  </Text>
                </View>
              </View>

              <Text style={styles.siteTitle}>{data.site.name}</Text>

              <View style={styles.addressRow}>
                <MaterialCommunityIcons
                  name="map-marker-outline"
                  size={18}
                  color={colors.muted}
                />
                <Text style={styles.siteAddress}>
                  {data.site.address}, {data.site.city}
                </Text>
              </View>
            </View>

            <HoverableRow
              accessibilityRole="button"
              onPress={() => router.push("/(worker)/(tabs)/report")}
              style={({ pressed }) => [
                styles.reportPrompt,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.reportPromptIcon}>
                <MaterialCommunityIcons
                  name="clipboard-text-outline"
                  size={24}
                  color={colors.blue}
                />
              </View>

              <View style={styles.flex}>
                <Text style={styles.reportPromptTitle}>{labels.ready}</Text>
                <Text style={styles.reportPromptBody}>{labels.readyBody}</Text>
              </View>

              <MaterialCommunityIcons
                name="chevron-right"
                size={26}
                color={colors.blue}
              />
            </HoverableRow>
          </Card>
        ) : (
          <Card style={styles.noAssignmentCard}>
            <View style={styles.noAssignmentIcon}>
              <MaterialCommunityIcons
                name="map-marker-off-outline"
                size={25}
                color={colors.orange}
              />
            </View>
            <Text style={styles.noAssignment}>{t("live.noAssignment")}</Text>
          </Card>
        )}

        <Text style={styles.sectionTitle}>{t("workerHome.quickTasks")}</Text>

        <Card style={styles.tasksCard}>
          <View style={styles.taskRow}>
            <View style={[styles.taskCheck, styles.taskDone]}>
              <MaterialCommunityIcons name="check" size={16} color={colors.primaryText} />
            </View>
            <Text style={styles.taskText}>{t("workerHome.task1")}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.taskRow}>
            <View style={[styles.taskCheck, styles.taskDone]}>
              <MaterialCommunityIcons name="check" size={16} color={colors.primaryText} />
            </View>
            <Text style={styles.taskText}>{t("workerHome.task2")}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.taskRow}>
            <View style={styles.taskCheck}>
              <View style={styles.taskEmptyDot} />
            </View>
            <Text style={styles.taskText}>{t("workerHome.task3")}</Text>
          </View>
        </Card>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {t("workerHome.latestReports")}
          </Text>

          <HoverableRow
            accessibilityRole="button"
            onPress={() => router.push("/(worker)/(tabs)/report")}
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Text style={styles.sectionAction}>{labels.open}</Text>
          </HoverableRow>
        </View>

        <View style={styles.reports}>
          {data.recentReports.length === 0 ? (
            <Card>
              <Text style={styles.reportLine}>{t("live.noReports")}</Text>
            </Card>
          ) : (
            data.recentReports.map((report) => (
              <HoverableRow
                key={report.id}
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: "/(worker)/report-detail/[id]",
                    params: { id: report.id },
                  })
                }
                style={({ pressed }) => pressed && styles.pressed}
              >
                <Card style={styles.reportCard}>
                  <View style={styles.reportIcon}>
                    <MaterialCommunityIcons
                      name="file-document-outline"
                      size={22}
                      color={colors.blue}
                    />
                  </View>

                  <View style={styles.flex}>
                    <View style={styles.recentHead}>
                      <Text style={styles.recentTitle}>
                        {formatDate(report.workDate)} ·{" "}
                        {report.hours.toFixed(1)}h
                      </Text>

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

                    <Text style={styles.reportLine} numberOfLines={2}>
                      {report.description || "—"}
                    </Text>
                  </View>

                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={23}
                    color={colors.blue}
                  />
                </Card>
              </HoverableRow>
            ))
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content: {
    gap: 16,
    paddingBottom: 34,
  },

  greetingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 2,
  },

  avatar: {
    width: 48,
    height: 48,
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },

  greetingText: {
    flex: 1,
    minWidth: 0,
  },

  greeting: {
    color: colors.navy,
    fontSize: Platform.OS === "web" ? 21 : 18,
    fontWeight: "700",
  },

  greetingCompact: {
    fontSize: 18,
    lineHeight: 22,
  },

  pageTitle: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 2,
    fontWeight: "600",
  },

  shiftShell: {
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOpacity: 0.07,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },

  shiftTop: {
    backgroundColor: colors.surface,
    ...glassStyle,
    padding: Platform.OS === "web" ? 24 : 20,
  },

  shiftTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },

  shiftEyebrow: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.1,
  },

  shiftLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 4,
  },

  timePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.card,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },

  timeText: {
    color: colors.text,
    fontWeight: "800",
    fontSize: 12,
  },

  siteTitle: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 24,
    marginTop: 22,
    letterSpacing: -0.4,
  },

  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 8,
  },

  siteAddress: {
    color: colors.muted,
    flex: 1,
    lineHeight: 19,
  },

  reportPrompt: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 17,
    backgroundColor: colors.card,
  },

  reportPromptIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.blueSoft,
  },

  reportPromptTitle: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 15,
  },

  reportPromptBody: {
    color: colors.muted,
    marginTop: 4,
    fontSize: 12,
    lineHeight: 17,
  },

  noAssignmentCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },

  noAssignmentIcon: {
    width: 45,
    height: 45,
    borderRadius: 14,
    backgroundColor: colors.orangeSoft,
    alignItems: "center",
    justifyContent: "center",
  },

  noAssignment: {
    color: colors.orange,
    fontWeight: "800",
    flex: 1,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 3,
  },

  sectionTitle: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 18,
    marginTop: 3,
  },

  sectionAction: {
    minHeight: 48,
    paddingVertical: 15,
    color: colors.blue,
    fontWeight: "900",
    fontSize: 13,
  },

  tasksCard: {
    paddingVertical: 8,
  },

  taskRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 9,
  },

  taskCheck: {
    width: 28,
    height: 28,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },

  taskDone: {
    backgroundColor: colors.primary,
    borderColor: colors.blue,
  },

  taskEmptyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
  },

  taskText: {
    color: colors.text,
    flex: 1,
    fontWeight: "600",
  },

  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginLeft: 40,
  },

  reports: {
    gap: 10,
  },

  reportCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 15,
  },

  reportIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.blueSoft,
  },

  recentHead: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
  },

  flex: {
    flex: 1,
    minWidth: 0,
  },

  recentTitle: {
    color: colors.text,
    fontWeight: "900",
    flex: 1,
  },

  reportLine: {
    color: colors.muted,
    marginTop: 5,
    lineHeight: 18,
  },

  errorCard: {
    backgroundColor: colors.redSoft,
  },

  error: {
    color: colors.red,
    fontWeight: "800",
  },

  pressed: {
    opacity: 0.68,
  },
}));
