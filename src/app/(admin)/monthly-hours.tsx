import { HoverableRow } from "@/components/HoverableRow";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { router, useFocusEffect } from "expo-router";
import { Card, Header, Screen } from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage } from "@/lib/errorMessages";
import { fetchWorkers } from "@/lib/data";
import { fetchAllReports } from "@/lib/reports";
import { businessDateISO, formatDate } from "@/lib/date";
import { kindLabel } from "@/lib/workEntries";
import { duration, monthBoundary, monthlyRows } from "@/lib/monthlyHours";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";

export default function MonthlyHours() {
  const {colors}=useTheme();
  const s=useStyles();
  const { language, t } = useLanguage();
  const it = language === "it";
  const [month, setMonth] = useState(() => businessDateISO().slice(0, 7));
  const [rows, setRows] = useState<ReturnType<typeof monthlyRows>>([]);
  const [expanded, setExpanded] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([fetchWorkers(), fetchAllReports({
      start: monthBoundary(month, 0), end: monthBoundary(month, 1)
    })]).then(([workers, entries]) => {
      if (active) setRows(monthlyRows(workers, entries));
    }).catch(e => {
      if (active) setError(errorMessage(e, t, t("live.loadError")));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [month, reload, t]));

  function shift(step: number) {
    setExpanded("");
    setMonth(monthBoundary(month, step).slice(0, 7));
  }
  const monthName = new Date(month + "-01T12:00:00Z").toLocaleDateString(it ? "it-IT" : "en-GB",
    { month: "long", year: "numeric", timeZone: "UTC" });
  return <Screen onRefresh={() => setReload(n => n + 1)} refreshing={loading}>
    <ScrollView rowRoom contentContainerStyle={s.content}>
      <HoverableRow bleed accessibilityRole="button" style={s.back} onPress={() => router.replace("/(admin)/(tabs)/dashboard")}><Text style={s.link}>‹ {t("common.home")}</Text></HoverableRow>
      <Header title={it ? "Ore lavorate" : "Monthly hours"} />
      <View style={s.line}>
        <HoverableRow surface accessibilityRole="button" accessibilityLabel={it ? "Mese precedente" : "Previous month"} style={s.arrow} onPress={() => shift(-1)}><Text style={s.link}>‹</Text></HoverableRow>
        <Text style={[s.name, {flex: 1, minWidth: 0, textAlign: "center"}]}>{monthName}</Text>
        <HoverableRow surface accessibilityRole="button" accessibilityLabel={it ? "Mese successivo" : "Next month"} style={s.arrow} onPress={() => shift(1)}><Text style={s.link}>›</Text></HoverableRow>
      </View>
      {loading ? <Text>{it ? "Caricamento…" : "Loading…"}</Text> : error ?
        <HoverableRow bleed accessibilityRole="button" onPress={() => setReload(n => n + 1)}><Text>{error}</Text><Text style={s.link}>{it ? "Riprova" : "Retry"}</Text></HoverableRow> : <>
        <Text style={s.meta}>{it ? "Totale ore di lavoro approvate" : "Total approved working hours"}</Text>
        {!rows.length && <Text>{it ? "Nessun lavoratore." : "No workers."}</Text>}
        {rows.map(w => <Card key={w.id}>
          <HoverableRow bleed accessibilityRole="button" accessibilityState={{expanded: expanded === w.id}} onPress={() => setExpanded(expanded === w.id ? "" : w.id)}>
            <View style={s.line}><Text style={[s.name, {flex:1}]}>{w.name}</Text><Text style={s.link}>{duration(w.approved)} {expanded === w.id ? "⌄" : "›"}</Text></View>
            {w.pending > 0 && <Text style={s.meta}>{it ? "Lavoro da approvare" : "Work awaiting approval"} · {duration(w.pending)}</Text>}
            {w.leave > 0 && <Text style={s.meta}>{it ? "Assenze approvate" : "Approved leave"} · {duration(w.leave)}</Text>}
            {w.pendingLeave > 0 && <Text style={s.meta}>{it ? "Assenze da approvare" : "Leave awaiting approval"} · {duration(w.pendingLeave)}</Text>}
          </HoverableRow>
          {expanded === w.id && (!w.entries.length ? <Text style={s.meta}>{it ? "Nessun report inviato per questo mese." : "No submitted reports this month."}</Text> :
            w.entries.map(r => <HoverableRow bleed key={r.id} accessibilityRole="button" style={s.entry} onPress={() => router.push({pathname:"/(admin)/report/[id]", params:{id:r.id}})}>
              <Text style={s.name}>{formatDate(r.workDate)} · {["cantiere","intervento"].includes(r.workKind || "cantiere") ? r.siteName : kindLabel(r.workKind || "", it)}</Text>
              <Text>{r.startTime}–{r.endTime} · {it ? "Pausa" : "Break"} {r.breakMinutes} min · {duration(Math.round(r.hours * 60))}</Text>
              {!!r.description && <Text>{r.description}</Text>}
              <Text style={s.link}>{t(`common.${r.status}`)} ›</Text>
            </HoverableRow>))}
        </Card>)}
      </>}
    </ScrollView>
  </Screen>;
}
const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content:{gap:12,paddingBottom:28}, back:{minHeight:48,justifyContent:"center", paddingVertical: 13 }, line:{flexDirection:"row", alignItems:"center",justifyContent:"space-between",gap:8,minHeight:48},
  link:{color:colors.blue,fontWeight:"800"}, name:{fontSize:16,fontWeight:"800",color:colors.text},
  arrow:{width:48,height:48,alignItems:"center",justifyContent:"center",backgroundColor:colors.blueSoft,borderRadius:10},
  meta:{color:colors.muted,paddingVertical:3}, entry:{borderTopWidth:1,borderColor:colors.border,paddingVertical:12,gap:5}
}));
