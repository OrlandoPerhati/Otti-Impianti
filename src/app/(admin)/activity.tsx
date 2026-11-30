import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { router, useFocusEffect } from "expo-router";
import { Card, Screen } from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import { ActivityEntry, fetchActivityLog } from "@/lib/activity";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { formatDateTime } from "@/lib/date";

const PAGE_SIZE = 50;
export default function ActivityScreen() {
  const styles = useStyles();

  const { language } = useLanguage();
  const it = language === "it";
  const [accounts, setAccounts] = useState(false);
  const [items, setItems] = useState<ActivityEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const request = useRef(0);
  const load = useCallback(async (offset = 0) => {
    const token = ++request.current;
    setLoading(true);
    setError("");
    if (!offset) setItems([]);
    try {
      const next = await fetchActivityLog(PAGE_SIZE, accounts, offset);
      if (token !== request.current) return;
      setItems(previous => offset ? [...previous, ...next] : next);
      setMore(next.length === PAGE_SIZE);
    } catch (e) {
      if (token === request.current) setError(e instanceof Error ? e.message : (it ? "Caricamento non riuscito." : "Could not load activity."));
    } finally {
      if (token === request.current) setLoading(false);
    }
  }, [accounts, it]);
  useFocusEffect(useCallback(() => {
    void load();
    return () => { request.current++; };
  }, [load]));
  function actionLabel(action: string) {
    const names: Record<string, string> = {
      worker_deleted: it ? "Account eliminato" : "Account deleted",
      worker_deactivated: it ? "Account disattivato" : "Account deactivated",
      worker_deletion_requested: it ? "Eliminazione richiesta" : "Deletion requested",
      worker_activated: it ? "Account riattivato" : "Account reactivated",
      account_details_updated: it ? "Dati account aggiornati" : "Account details updated",
      account_email_changed: it ? "Email account aggiornata" : "Account email updated",
    };
    return names[action] || action.replaceAll("_", " ");
  }
  return <Screen onRefresh={() => load()} refreshing={loading}>
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" onPress={() => router.back()}><Text style={styles.link}>‹ {it ? "Profilo" : "Profile"}</Text></Pressable>
      <Text style={styles.title}>{it ? "Registro attività" : "Activity log"}</Text>
      <Card style={{padding:5}}><View style={styles.tabs}>
        {[false, true].map(value => <Pressable key={String(value)} accessibilityRole="tab"
          accessibilityState={{selected: accounts === value}}
          onPress={() => setAccounts(value)} style={[styles.tab, accounts === value && styles.selected]}>
          <Text style={styles.link}>{value
            ? (it ? "Account disattivati / eliminati" : "Deactivated / deleted accounts")
            : (it ? "Tutte le attività" : "All activity")}</Text>
        </Pressable>)}
      </View></Card>
      {!!error && <Card><Text style={styles.error}>{error}</Text>
        <Pressable accessibilityRole="button" onPress={() => load()}><Text style={styles.link}>{it ? "Riprova" : "Retry"}</Text></Pressable>
      </Card>}
      {loading && <Text style={styles.muted}>{it ? "Caricamento…" : "Loading…"}</Text>}
      {!items.length && !error && !loading && <Card><Text style={styles.muted}>
        {it ? "Nessuna attività registrata." : "No activity recorded yet."}
      </Text></Card>}
      {items.map(item => <Card key={item.id}>
        <View style={styles.head}><Text style={styles.action}>{actionLabel(item.action)}</Text>
          <Text style={styles.date}>{formatDateTime(item.createdAt)}</Text></View>
        {!!item.subjectName && <Text style={styles.name}>{item.subjectName}</Text>}
        {typeof item.metadata.email === "string" && <Text style={styles.muted}>{item.metadata.email}</Text>}
        <Text style={styles.actor}>{it ? "Eseguito da" : "By"} {item.actorName}</Text>
        {item.entityType === "profile" && item.entityId
          ? <Pressable accessibilityRole="button" onPress={() => router.push({pathname: "/(admin)/worker/profile/[workerId]", params: {workerId: item.entityId!}})}>
              <Text style={styles.link}>{it ? "Apri lavoratore e cronologia" : "Open worker and history"} ›</Text>
            </Pressable>
          : <Text style={styles.muted}>{item.entityType}</Text>}
      </Card>)}
      {more && !loading && !error && <Pressable accessibilityRole="button" onPress={() => load(items.length)}>
        <Text style={styles.link}>{it ? "Carica altre attività" : "Load more activity"}</Text>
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
