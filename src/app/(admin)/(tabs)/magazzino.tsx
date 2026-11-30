import { HoverableRow } from "@/components/HoverableRow";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { router } from 'expo-router';
import { Card, Header, Pill, Screen } from '@/components/ui';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';
import { useLanguage } from '@/context/LanguageContext';
import { fetchInventory } from '@/lib/data';
import { InventoryItem } from '@/types';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';

export default function InventoryScreen() {
  const styles = useStyles();

  const { t, language } = useLanguage(); const [items,setItems]=useState<InventoryItem[]>([]); const [refreshing,setRefreshing]=useState(false); const [error,setError]=useState<string|null>(null);
  const load=useCallback(async()=>{try{setError(null);setItems(await fetchInventory());}catch(e){setError(e instanceof Error?e.message:t('live.loadError'));}},[t]); useEffect(()=>{load();},[load]); useRealtimeRefresh('admin-inventory',['stock_movements', 'inventory_items'],load); async function refresh(){setRefreshing(true);await load();setRefreshing(false);} const addLabel=language==='it'?'+ Materiale':'+ Material';
  return <Screen onRefresh={refresh} refreshing={refreshing}><ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh}/> }><Header title={t('inventory.title')} right={<Pressable accessibilityRole="button" onPress={()=>router.push('/(admin)/inventory/new')} style={({pressed})=>[styles.add,pressed&&{opacity:0.75}]}><Text style={styles.addText}>{addLabel}</Text></Pressable>}/>{error?<Card><Text style={styles.error}>{error}</Text></Card>:null}{items.map(item=>{const low=item.quantity<item.minStock;const value=item.quantity*item.purchasePrice;return <HoverableRow accessibilityRole="button" key={item.id} onPress={()=>router.push({pathname:'/(admin)/inventory/[id]',params:{id:item.id}})} style={({pressed})=>pressed&&{opacity:0.65}}><Card><View style={styles.rowBetween}><View style={styles.flex}><Text style={styles.name}>{item.name}</Text><Text style={styles.meta}>{item.quantity} {item.unit} · {t('inventory.min')} {item.minStock} {item.unit} · €{value.toFixed(2)}</Text></View><View style={styles.right}><Pill label={low?t('common.low'):t('common.ok')} tone={low?'orange':'green'}/><Text style={styles.chevron}>›</Text></View></View><Text style={styles.sku}>{item.sku} · {item.category}</Text></Card></HoverableRow>})}<Text style={styles.help}>{t('inventory.help')}</Text></ScrollView></Screen>;
}
const useStyles=makeThemedStyles((colors) => StyleSheet.create({content:{gap:12,paddingBottom:24},rowBetween:{flexDirection:'row',justifyContent:'space-between',gap:10},flex: { flex: 1, minWidth: 0 },right:{alignItems:'flex-end',gap:8},name:{color:colors.text,fontWeight:'900',fontSize:16},meta:{color:colors.muted,marginTop:4},sku:{color:colors.muted,fontSize:12,marginTop:10},chevron:{color:colors.blue,fontSize:28,lineHeight:28},help:{color:colors.muted,lineHeight:19},error:{color:colors.red,fontWeight:'700'},add:{minHeight: 48,paddingHorizontal:13,borderRadius:12,backgroundColor:colors.primary,alignItems:'center',justifyContent:'center'},addText:{color:colors.primaryText,fontWeight:'900'}}));
