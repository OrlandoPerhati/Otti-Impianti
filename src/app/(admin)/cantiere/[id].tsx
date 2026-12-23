import { employmentLevelLabel, photoPhaseLabel } from "@/i18n";
import { HoverableRow } from "@/components/HoverableRow";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import { ReportPhoto } from '@/components/ReportPhoto';
import React, { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/navigation';
import { Card, MetricCard, Pill, Screen } from '@/components/ui';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';
import { formatDate } from '@/lib/date';
import { useLanguage } from '@/context/LanguageContext';
import { errorMessage } from '@/lib/errorMessages';
import { fetchJobSiteDetail, JobSiteDetail } from '@/lib/data';

type TabKey = 'overview' | 'workers' | 'hours' | 'materials' | 'reports' | 'photos' | 'costs';

function money(value: number) {
  return new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(value);
}

export default function JobSiteDetailScreen() {
  const { colors } = useTheme();
  const styles = useStyles();

  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, language } = useLanguage();
  const [detail, setDetail] = useState<JobSiteDetail | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const tabs = useMemo<Array<{ key: TabKey; label: string }>>(
    () => [
      { key: 'overview', label: t('jobDetail.overview') },
      { key: 'workers', label: t('jobDetail.workers') },
      { key: 'hours', label: t('jobDetail.hours') },
      { key: 'materials', label: t('jobDetail.materials') },
      { key: 'reports', label: t('jobDetail.reports') },
      { key: 'photos', label: t('jobDetail.photos') },
      { key: 'costs', label: t('jobDetail.costs') }
    ],
    [t]
  );

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      setDetail(await fetchJobSiteDetail(id));
    } catch (e) {
      setError(errorMessage(e, t, t('live.loadError')));
    } finally {
      setLoading(false);
    }
  }, [id, t]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function statusPill() {
    if (!detail) return null;
    const status = detail.site.status;
    return (
      <Pill
        label={
          status === 'active'
            ? t('common.active')
            : status === 'planned'
              ? t('common.planned')
              : t('common.completed')
        }
        tone={status === 'active' ? 'green' : status === 'planned' ? 'orange' : 'blue'}
      />
    );
  }

  if (loading && !detail) {
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <Text style={styles.loading}>{t('live.loading')}</Text>
      </Screen>
    );
  }

  if (!detail) {
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <HoverableRow bleed accessibilityRole="button" onPress={() => goBack('/(admin)/(tabs)/cantieri')} style={styles.backButton}>
          <Text style={styles.backText}>‹ {t('jobDetail.back')}</Text>
        </HoverableRow>
        <Card><Text style={styles.error}>{error || t('live.loadError')}</Text></Card>
      </Screen>
    );
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <ScrollView
        rowRoom
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      >
        <HoverableRow bleed accessibilityRole="button" onPress={() => goBack('/(admin)/(tabs)/cantieri')} style={styles.backButton}>
          <Text style={styles.backText}>‹ {t('jobDetail.back')}</Text>
        </HoverableRow>

        <View style={styles.headingRow}>
          <View style={styles.flex}>
            <Text style={styles.title}>{detail.site.name}</Text>
            <Text style={styles.subtitle}>{detail.site.clientName} · {detail.site.city}</Text>
            <Text style={styles.address}>{detail.site.address}</Text>
          </View>

          <View style={styles.headingActions}>
            {statusPill()}
            <HoverableRow
              surface
              accessibilityRole="button"
              onPress={() =>
                router.push({
                  pathname: '/(admin)/cantiere/manage/[id]',
                  params: { id: detail.site.id }
                })
              }
              style={({ pressed }) => [
                styles.manageButton,
                pressed && { opacity: 0.65 }
              ]}
            >
              <Text style={styles.manageButtonText}>{language === 'it' ? 'Gestisci' : 'Manage'}</Text>
            </HoverableRow>
          </View>
        </View>

        {error ? <Card><Text style={styles.error}>{error}</Text></Card> : null}

        <View style={styles.metrics}>
          <MetricCard value={String(detail.totals.workerCount)} label={t('jobDetail.assignedWorkers')} />
          <MetricCard value={`${detail.totals.approvedHours.toFixed(1)}h`} label={t('jobDetail.approvedHours')} />
          <MetricCard value={money(detail.totals.materialCost)} label={t('jobDetail.materialCost')} />
          <MetricCard value={String(detail.totals.reportCount)} label={t('jobDetail.reportCount')} />
          <MetricCard value={String(detail.totals.photoCount)} label={t('jobDetail.photos')} />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {tabs.map((tab) => {
            const selected = tab.key === activeTab;
            return (
              <HoverableRow surface accessibilityRole="button"
                accessibilityState={{selected}}
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                style={[styles.tab, selected && styles.tabActive]}
              >
                <Text style={[styles.tabText, selected && styles.tabTextActive]}>{tab.label}</Text>
              </HoverableRow>
            );
          })}
        </ScrollView>

        {activeTab === 'overview' ? (
          <View style={styles.sectionGap}>
            <Card>
              <Text style={styles.sectionTitle}>{t('jobDetail.projectInfo')}</Text>
              <InfoRow label={t('jobDetail.client')} value={detail.site.clientName} />
              <InfoRow label={t('jobDetail.address')} value={`${detail.site.address}, ${detail.site.city}`} />
              <InfoRow label={t('jobDetail.startDate')} value={formatDate(detail.site.startDate)} />
              <InfoRow label={t('jobDetail.endDate')} value={formatDate(detail.site.endDate)} />
            </Card>
            <Card>
              <Text style={styles.sectionTitle}>{t('jobDetail.notes')}</Text>
              <Text style={styles.body}>{detail.site.notes || t('jobDetail.noNotes')}</Text>
            </Card>
          </View>
        ) : null}

        {activeTab === 'workers' ? (
          <View style={styles.sectionGap}>
            {detail.workers.length ? detail.workers.map((worker) => (
              <HoverableRow
                key={worker.id}
                accessibilityRole="button"
                accessibilityLabel={worker.fullName}
                onPress={() =>
                  router.push({
                    pathname: '/(admin)/worker/[workerId]',
                    params: {
                      workerId: worker.id,
                      jobSiteId: detail.site.id
                    }
                  })
                }
                style={({ pressed }) => pressed && { opacity: 0.65 }}
              >
                <Card>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={styles.itemTitle}>{worker.fullName}</Text>
                      <Text style={styles.itemMeta}>{employmentLevelLabel(worker.role, language)} · {worker.phone}</Text>
                    </View>
                    <Text style={{ color: colors.blue, fontSize: 28, lineHeight: 28 }}>›</Text>
                  </View>
                </Card>
              </HoverableRow>
            )) : <Empty text={t('jobDetail.noWorkers')} />}
          </View>
        ) : null}

        {activeTab === 'hours' ? (
          <View style={styles.sectionGap}>
            <Card>
              <Text style={styles.bigValue}>{detail.totals.approvedHours.toFixed(1)} h</Text>
              <Text style={styles.itemMeta}>{t('jobDetail.approvedHours')}</Text>
            </Card>
            {detail.reports.filter((report) => report.status === 'approved').map((report) => (
              <Card key={report.id}>
                <View style={styles.rowBetween}>
                  <Text style={styles.itemTitle}>{report.workerName}</Text>
                  <Text style={styles.hours}>{report.hours.toFixed(1)}h</Text>
                </View>
                <Text style={styles.itemMeta}>{formatDate(report.workDate)}</Text>
              </Card>
            ))}
          </View>
        ) : null}

        {activeTab === 'materials' ? (
          <View style={styles.sectionGap}>
            {detail.materials.length ? detail.materials.map((material) => (
              <Card key={material.itemId}>
                <View style={styles.rowBetween}>
                  <View style={styles.flex}>
                    <Text style={styles.itemTitle}>{material.name}</Text>
                    <Text style={styles.itemMeta}>{material.quantity.toFixed(2)} {material.unit}</Text>
                  </View>
                  <Text style={styles.cost}>{money(material.cost)}</Text>
                </View>
              </Card>
            )) : <Empty text={t('jobDetail.noMaterials')} />}
          </View>
        ) : null}

        {activeTab === 'reports' ? (
          <View style={styles.sectionGap}>
            {detail.reports.length ? detail.reports.map((report) => (
              <HoverableRow
                key={report.id}
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: '/(admin)/report/[id]',
                    params: { id: report.id }
                  })
                }
                style={({ pressed }) => pressed && { opacity: 0.65 }}
              >
                <Card>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={styles.itemTitle}>{report.workerName} · {report.hours.toFixed(1)}h</Text>
                      <Text style={styles.itemMeta}>{formatDate(report.workDate)}</Text>
                    </View>
                    <Pill
                      label={t(`common.${report.status}`)}
                      tone={report.status === 'approved' ? 'green' : report.status === 'rejected' ? 'red' : 'orange'}
                    />
                  </View>
                  <Text style={styles.body}>{report.description}</Text>
                  <Text style={{ color: colors.blue, fontWeight: '800', marginTop: 8 }}>
                    {t('common.reports')} ›
                  </Text>
                </Card>
              </HoverableRow>
            )) : <Empty text={t('jobDetail.noReports')} />}
          </View>
        ) : null}

        {activeTab === 'photos' ? (
          <View style={styles.sectionGap}>
            {detail.photos.length ? (
              <View style={styles.photoGrid}>
                {detail.photos.map((photo) => (
                  <View key={photo.id} style={styles.photoWrap}>
                    <ReportPhoto storagePath={photo.path} style={styles.photo} />
                    <HoverableRow
                      compact
                      accessibilityRole="button"
                      onPress={() => router.push({ pathname: '/(admin)/report/[id]', params: { id: photo.reportId } })}
                      style={styles.photoCaption}
                    >
                      <Text style={styles.photoMeta}>{formatDate(photo.workDate)} · {photo.workerName}</Text>
                      <Text style={styles.photoPhase}>{photoPhaseLabel(photo.phase, language).toUpperCase()}</Text>
                    </HoverableRow>
                  </View>
                ))}
              </View>
            ) : <Empty text={language === 'it' ? 'Nessuna foto per questo cantiere.' : 'No photos for this job site yet.'} />}
          </View>
        ) : null}

        {activeTab === 'costs' ? (
          <View style={styles.sectionGap}>
            <Card>
              <Text style={styles.sectionTitle}>{t('jobDetail.currentCosts')}</Text>
              <InfoRow label={t('jobDetail.materialCost')} value={money(detail.totals.materialCost)} />
              <InfoRow label={t('jobDetail.approvedHours')} value={`${detail.totals.approvedHours.toFixed(1)} h`} />
              <View style={styles.divider} />
              <Text style={styles.body}>{t('jobDetail.laborCostComing')}</Text>
            </Card>
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  const styles = useStyles();

  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

function Empty({ text }: { text: string }) {
  const styles = useStyles();

  return <Card><Text style={styles.empty}>{text}</Text></Card>;
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content: { gap: 14, paddingBottom: 30 },
  backButton: { alignSelf: 'flex-start', minHeight: 48, justifyContent: 'center' },
  backText: { color: colors.blue, fontWeight: '800', fontSize: 16 },
  headingRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  headingActions: { alignItems: 'flex-end', gap: 8 },
  manageButton: {
    minHeight: 48,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.blue,
    backgroundColor: colors.blueSoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  manageButtonText: { color: colors.blue, fontWeight: '900', fontSize: 12 },
  flex: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontSize: 25, fontWeight: '900' },
  subtitle: { color: colors.muted, marginTop: 4, fontWeight: '700' },
  address: { color: colors.muted, marginTop: 4 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tabs: { gap: 8, paddingVertical: 2 },
  tab: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.blue },
  tabText: { color: colors.text, fontWeight: '700' },
  tabTextActive: { color: colors.primaryText },
  sectionGap: { gap: 10 },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '900', marginBottom: 8 },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 14, paddingVertical: 7 },
  infoLabel: { color: colors.muted, flex: 1 },
  infoValue: { color: colors.text, fontWeight: '700', flex: 1, textAlign: 'right' },
  itemTitle: { color: colors.text, fontWeight: '900', fontSize: 15 },
  itemMeta: { color: colors.muted, marginTop: 4 },
  body: { color: colors.text, lineHeight: 20, marginTop: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' },
  hours: { color: colors.blue, fontWeight: '900' },
  cost: { color: colors.text, fontWeight: '900' },
  bigValue: { color: colors.text, fontWeight: '900', fontSize: 28 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 12 },
  empty: { color: colors.muted, textAlign: 'center' },
  error: { color: colors.red, fontWeight: '700' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoWrap: { flexGrow: 1, flexBasis: 140, minWidth: 0, maxWidth: 420 },
  photo: { width: '100%', aspectRatio: 1.3, borderRadius: 12, backgroundColor: colors.border },
  // The padding keeps the words clear of the row's highlight and its rounded corners.
  photoCaption: { marginTop: 4, paddingHorizontal: 10, paddingVertical: 8 },
  photoMeta: { color: colors.text, fontSize: 12, fontWeight: '700' },
  photoPhase: { color: colors.muted, fontSize: 10, fontWeight: '800', marginTop: 2 },
  loading: { color: colors.muted, textAlign: 'center', marginTop: 40 }
}));
