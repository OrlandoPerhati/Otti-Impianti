import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { Redirect, router, useFocusEffect } from "expo-router";
import { goBack } from "@/lib/navigation";
import { Card, Screen } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage } from "@/lib/errorMessages";
import { activityActionLabel, activityEntityLabel } from "@/i18n";
import { ActivityEntry, fetchActivityLog } from "@/lib/activity";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { formatDateTime } from "@/lib/date";

const PAGE_SIZE = 50;
export default function ActivityScreen() {
  const styles = useStyles();

  // Every text comes from src/i18n.ts, so the language switch changes the whole screen at once.
  const { language, t } = useLanguage();
  const { user } = useAuth();
  const [accounts, setAccounts] = useState(false);
  const [items, setItems] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  // null: no error. Otherwise the server's own message ("" when it gave none).
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const load = useCallback(async (offset = 0) => {
    const token = ++request.current;
    setLoading(true);
    setError(null);
    if (!offset) setItems([]);
    try {
      const next = await fetchActivityLog(PAGE_SIZE, accounts, offset);
      if (token !== request.current) return;
      setItems(previous => offset ? [...previous, ...next] : next);
      setMore(next.length === PAGE_SIZE);
    } catch (e) {
      if (token === request.current) setError(errorMessage(e, t, ""));
    } finally {
      if (token === request.current) setLoading(false);
    }
  }, [accounts]);
  useFocusEffect(useCallback(() => {
    void load();
    return () => { request.current++; };
  }, [load]));
  if (user?.role !== "admin") return <Redirect href="/" />;
  return <Screen onRefresh={() => load()} refreshing={loading}>
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" onPress={() => goBack("/(admin)/(tabs)/profile")}><Text style={styles.link}>‹ {t("common.profile")}</Text></Pressable>
      <Text style={styles.title}>{t("common.activityLog")}</Text>
      <Card style={{padding:5}}><View style={styles.tabs}>
        {[false, true].map(value => <Pressable key={String(value)} accessibilityRole="tab"
          accessibilityState={{selected: accounts === value}}
          onPress={() => setAccounts(value)} style={[styles.tab, accounts === value && styles.selected]}>
          <Text style={styles.link}>{value ? t("activity.accountsTab") : t("activity.allTab")}</Text>
        </Pressable>)}
      </View></Card>
      {error !== null && <Card><Text style={styles.error}>{t("activity.loadError")}</Text>
        {!!error && <Text style={styles.muted}>{error}</Text>}
        <Pressable accessibilityRole="button" onPress={() => load()}><Text style={styles.link}>{t("live.retry")}</Text></Pressable>
      </Card>}
      {loading && <Text style={styles.muted}>{t("live.loading")}</Text>}
      {!items.length && error === null && !loading && <Card><Text style={styles.muted}>
        {t("activity.empty")}
      </Text></Card>}
      {items.map(item => <Card key={item.id}>
        <View style={styles.head}><Text style={styles.action}>{activityActionLabel(item.action, language)}</Text>
          <Text style={styles.date}>{formatDateTime(item.createdAt)}</Text></View>
        {!!item.subjectName && <Text style={styles.name}>{item.subjectName}</Text>}
        {typeof item.metadata.email === "string" && <Text style={styles.muted}>{item.metadata.email}</Text>}
        <Text style={styles.actor}>{t("activity.by")} {item.actorName ?? t("activity.system")}</Text>
        {item.entityType === "profile" && item.entityId
          ? <Pressable accessibilityRole="button" onPress={() => router.push({pathname: "/(admin)/worker/profile/[workerId]", params: {workerId: item.entityId!}})}>
              <Text style={styles.link}>{t("activity.openWorker")} ›</Text>
            </Pressable>
          : <Text style={styles.muted}>{activityEntityLabel(item.entityType, language)}</Text>}
      </Card>)}
      {more && !loading && error === null && <Pressable accessibilityRole="button" onPress={() => load(items.length)}>
        <Text style={styles.link}>{t("activity.loadMore")}</Text>
      </Pressable>}
    </ScrollView>
  </Screen>;
}
const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content: {gap: 12, paddingBottom: 30},
  link: {color: colors.blue, fontWeight: "800", paddingVertical: 14},
  title: {color: colors.text, fontWeight: "900", fontSize: 28},
  tabs: {flexDirection: "row", flexWrap: "wrap", gap: 8},
  tab: {minHeight:48,maxWidth:"100%",justifyContent:"center",paddingHorizontal:12,paddingVertical:4,borderWidth:1,borderColor:colors.border,borderRadius:12},
  selected: {backgroundColor: colors.blueSoft, borderColor: colors.blue},
  head: {flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 8},
  action: {color: colors.text, fontWeight: "900"},
  date: {color: colors.muted, fontSize: 11},
  name: {color: colors.text, fontWeight: "800", marginTop: 8},
  actor: {color: colors.muted, marginTop: 7},
  muted: {color: colors.muted, fontSize: 12},
  error: {color: colors.red, fontWeight: "700"},
}));
