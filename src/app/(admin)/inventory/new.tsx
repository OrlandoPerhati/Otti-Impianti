import { useUpdateBlocker } from "@/hooks/useUpdateBlocker";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useState } from 'react';
import { Pressable, StyleSheet } from "react-native";
import { Alert } from "@/lib/alert";
import { AppText as Text } from "@/components/AppText";
import { router } from 'expo-router';
import { goBack } from '@/lib/navigation';
import { Card, Field, PrimaryButton, Screen } from '@/components/ui';
import { useLanguage } from '@/context/LanguageContext';
import { amountFromText } from '@/lib/amount';
import { errorMessage } from '@/lib/errorMessages';
import { createInventoryItem } from '@/lib/inventoryAdmin';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';

export default function NewInventoryItemScreen() {
  const styles = useStyles();

  const { language, t } = useLanguage();
  const [sku, setSku] = useState(''); const [name, setName] = useState(''); const [category, setCategory] = useState(''); const [unit, setUnit] = useState('pz'); const [minStock, setMinStock] = useState('0'); const [price, setPrice] = useState('0'); const [saving, setSaving] = useState(false);
  useUpdateBlocker(saving || !!(sku || name || category) || unit !== 'pz' || minStock !== '0' || price !== '0');
  const labels = language === 'it'
    ? { back:'Magazzino', title:'Nuovo materiale', sku:'SKU / codice', name:'Nome', category:'Categoria', unit:'Unità', min:'Scorta minima', price:'Prezzo acquisto', save:'Crea materiale', error:'Impossibile creare il materiale.' }
    : { back:'Inventory', title:'New material', sku:'SKU / code', name:'Name', category:'Category', unit:'Unit', min:'Minimum stock', price:'Purchase price', save:'Create material', error:'Could not create material.' };
  async function save(){ const min=amountFromText(minStock); const p=amountFromText(price); if(!sku.trim()||!name.trim()||!category.trim()||!unit.trim()){Alert.alert(labels.title,labels.error);return;} if(min===null||p===null){Alert.alert(labels.title,t('errors.quantityFormat'));return;} try{setSaving(true); const id=await createInventoryItem({sku,name,category,unit,minStock:min,purchasePrice:p}); router.replace({pathname:'/(admin)/inventory/[id]',params:{id}});}catch(e){Alert.alert(labels.error,errorMessage(e, t, labels.error));}finally{setSaving(false);} }
  return <Screen><ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled"><Pressable accessibilityRole="button" onPress={()=>goBack('/(admin)/(tabs)/magazzino')}><Text style={styles.back}>‹ {labels.back}</Text></Pressable><Text style={styles.title}>{labels.title}</Text><Card style={styles.form}><Field label={labels.sku} value={sku} onChangeText={setSku} autoCapitalize="characters"/><Field label={labels.name} value={name} onChangeText={setName}/><Field label={labels.category} value={category} onChangeText={setCategory}/><Field label={labels.unit} value={unit} onChangeText={setUnit}/><Field label={labels.min} value={minStock} onChangeText={setMinStock} keyboardType="decimal-pad"/><Field label={labels.price} value={price} onChangeText={setPrice} keyboardType="decimal-pad"/></Card><PrimaryButton label={labels.save} onPress={save} disabled={saving}/></ScrollView></Screen>;
}
const useStyles=makeThemedStyles((colors) => StyleSheet.create({content:{gap:14,paddingBottom:30},back:{color:colors.blue,fontWeight:'800',fontSize:16, paddingVertical: 13 },title:{color:colors.text,fontWeight:'900',fontSize:28},form:{gap:13}}));
