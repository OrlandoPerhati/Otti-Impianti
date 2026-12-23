import { HoverableRow } from "@/components/HoverableRow";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { router } from 'expo-router';
import { Card, Header, Screen } from '@/components/ui';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';
import { useAuth } from '@/context/AuthContext';
import { useLanguage } from '@/context/LanguageContext';
import { errorMessage } from '@/lib/errorMessages';
import { fetchWorkers } from '@/lib/data';
import { Worker } from '@/types';
import { employmentLevelLabel } from '@/i18n';

export default function WorkersScreen() {
  const styles = useStyles();

  const { user } = useAuth();
  const { t, language } = useLanguage();
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addLabel = language === 'it' ? '+ Operaio' : '+ Worker';

  const load = useCallback(async () => {
    try { setError(null); setWorkers(await fetchWorkers()); }
    catch (e) { setError(errorMessage(e, t, t('live.loadError'))); }
  }, [t]);

  useEffect(() => { load(); }, [load]);
  async function refresh() { setRefreshing(true); await load(); setRefreshing(false); }

  return <Screen onRefresh={refresh} refreshing={refreshing}><ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
    <Header title={t('workers.title')} right={user?.role !== 'admin' ? undefined : <Pressable accessibilityRole="button" onPress={() => router.push('/(admin)/worker/new')} style={({pressed}) => [styles.add, pressed && {opacity:0.75}]}><Text style={styles.addText}>{addLabel}</Text></Pressable>} />
    {error ? <Card><Text style={styles.error}>{error}</Text></Card> : null}
    {workers.map((worker) => <HoverableRow accessibilityRole="button" key={worker.id} onPress={() => router.push({pathname:'/(admin)/worker/profile/[workerId]',params:{workerId:worker.id}})} style={({pressed}) => pressed && {opacity:0.65}}><Card>
      <View style={styles.head}><View style={styles.flex}><Text style={styles.name}>{worker.fullName}</Text><Text style={styles.role}>{employmentLevelLabel(worker.roleLabel, language)} · {worker.phone}</Text></View><Text style={styles.chevron}>›</Text></View>
      <View style={styles.stats}><View style={styles.stat}><Text style={styles.statValue}>{worker.siteName}</Text><Text style={styles.statLabel}>{t('workers.jobSite')}</Text></View><View style={styles.stat}><Text style={styles.statValue}>{worker.hoursThisMonth.toFixed(1)}h</Text><Text style={styles.statLabel}>{t('workers.monthHours')}</Text></View><View style={styles.stat}><Text style={styles.statValue}>{worker.reportsThisMonth}</Text><Text style={styles.statLabel}>{t('workers.reports')}</Text></View></View>
    </Card></HoverableRow>)}
  </ScrollView></Screen>;
}

const useStyles=makeThemedStyles((colors) => StyleSheet.create({content:{gap:12,paddingBottom:24},head:{flexDirection:'row',alignItems:'center',gap:10},flex: { flex: 1, minWidth: 0 },name:{color:colors.text,fontWeight:'900',fontSize:17},role:{color:colors.muted,marginTop:3},chevron:{color:colors.blue,fontSize:30,lineHeight:30},stats:{flexDirection:'row',gap:8,marginTop:14},stat:{flex:1,backgroundColor:colors.blueSoft,padding:9,borderRadius:10},statValue:{color:colors.text,fontWeight:'800',fontSize:12},statLabel:{color:colors.muted,fontSize:10,marginTop:3},error:{color:colors.red,fontWeight:'700'},add:{minHeight: 48,paddingHorizontal:13,borderRadius:12,backgroundColor:colors.primary,alignItems:'center',justifyContent:'center'},addText:{color:colors.primaryText,fontWeight:'900'}}));
