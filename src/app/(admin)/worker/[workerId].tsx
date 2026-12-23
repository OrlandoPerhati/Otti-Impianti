import { employmentLevelLabel } from "@/i18n";
import { HoverableRow } from "@/components/HoverableRow";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/navigation';
import { Card, Pill, Screen } from '@/components/ui';
import { useLanguage } from '@/context/LanguageContext';
import { errorMessage } from '@/lib/errorMessages';
import {
  fetchJobSiteWorkerDetail,
  JobSiteWorkerDetail,
  JobSiteWorkerReport
} from '@/lib/workers';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';
import { formatDate } from '@/lib/date';

function statusTone(status: JobSiteWorkerReport['status']) {
  if (status === 'approved') return 'green' as const;
  if (status === 'rejected') return 'red' as const;
  if (status === 'submitted') return 'orange' as const;
  return 'blue' as const;
}

export default function WorkerJobSiteDetailScreen() {
  const styles = useStyles();

  const { workerId, jobSiteId } = useLocalSearchParams<{
    workerId: string;
    jobSiteId?: string;
  }>();

  const { t, language } = useLanguage();
  const [detail, setDetail] = useState<JobSiteWorkerDetail | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const labels =
    language === 'it'
      ? {
          back: 'Operai',
          reports: 'Report inviati',
          approvedReports: 'Report approvati',
          approvedHours: 'Ore approvate',
          reportHistory: 'Tutti i report',
          noReports: 'Questo operaio non ha ancora inviato report per questo cantiere.',
          materials: 'materiali',
          tap: 'Apri report',
          phone: 'Telefono',
          role: 'Ruolo',
          loadError: 'Impossibile caricare i dati dell’operaio.'
        }
      : {
          back: 'Workers',
          reports: 'Reports submitted',
          approvedReports: 'Approved reports',
          approvedHours: 'Approved hours',
          reportHistory: 'All reports',
          noReports: 'This worker has not submitted any reports for this job site yet.',
          materials: 'materials',
          tap: 'Open report',
          phone: 'Phone',
          role: 'Role',
          loadError: 'Could not load worker details.'
        };

  const load = useCallback(async () => {
    if (!workerId || !jobSiteId) {
      setError(labels.loadError);
      setLoading(false);
      return;
    }

    try {
      setError(null);
      setDetail(await fetchJobSiteWorkerDetail(workerId, jobSiteId));
    } catch (e) {
      setError(errorMessage(e, t, labels.loadError));
    } finally {
      setLoading(false);
    }
  }, [workerId, jobSiteId, labels.loadError]);

  useEffect(() => {
    load();
  }, [load]);

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  function openReport(reportId: string) {
    router.push({
      pathname: '/(admin)/report/[id]',
      params: { id: reportId }
    });
  }

  if (loading && !detail) {
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <HoverableRow bleed accessibilityRole="button" onPress={() => goBack('/(admin)/(tabs)/operai')}>
          <Text style={styles.back}>‹ {labels.back}</Text>
        </HoverableRow>
        <Text style={styles.loading}>{t('live.loading')}</Text>
      </Screen>
    );
  }

  if (!detail) {
    return (
      <Screen onRefresh={refresh} refreshing={refreshing}>
        <HoverableRow bleed accessibilityRole="button" onPress={() => goBack('/(admin)/(tabs)/operai')}>
          <Text style={styles.back}>‹ {labels.back}</Text>
        </HoverableRow>
        <Card style={styles.errorCard}>
          <Text style={styles.errorText}>
            {error || labels.loadError}
          </Text>
        </Card>
      </Screen>
    );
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
        <HoverableRow
          bleed
          accessibilityRole="button"
          onPress={() => goBack('/(admin)/(tabs)/operai')}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.back}>‹ {labels.back}</Text>
        </HoverableRow>

        <View>
          <Text style={styles.title}>{detail.worker.fullName}</Text>
          <Text style={styles.subtitle}>
            {detail.site.name} · {detail.site.city}
          </Text>
        </View>

        <Card style={styles.profileCard}>
          <InfoRow label={labels.role} value={employmentLevelLabel(detail.worker.role, language)} />
          <InfoRow label={labels.phone} value={detail.worker.phone} />
        </Card>

        <View style={styles.metrics}>
          <Metric
            value={String(detail.totals.reportCount)}
            label={labels.reports}
          />
          <Metric
            value={String(detail.totals.approvedReportCount)}
            label={labels.approvedReports}
          />
          <Metric
            value={`${detail.totals.approvedHours.toFixed(1)}h`}
            label={labels.approvedHours}
          />
        </View>

        <Text style={styles.sectionTitle}>{labels.reportHistory}</Text>

        <View style={styles.reportList}>
          {detail.reports.length ? (
            detail.reports.map((report) => (
              <HoverableRow
                key={report.id}
                accessibilityRole="button"
                onPress={() => openReport(report.id)}
                style={({ pressed }) => pressed && styles.pressed}
              >
                <Card style={styles.reportCard}>
                  <View style={styles.rowBetween}>
                    <View style={styles.flex}>
                      <Text style={styles.reportDate}>{formatDate(report.workDate)}</Text>
                      <Text style={styles.reportHours}>
                        {report.hours.toFixed(1)} h · {report.startTime}–{report.endTime}
                      </Text>
                    </View>

                    <Pill
                      label={t(`common.${report.status}`)}
                      tone={statusTone(report.status)}
                    />
                  </View>

                  <Text style={styles.description} numberOfLines={3}>
                    {report.description}
                  </Text>

                  <View style={styles.footer}>
                    <Text style={styles.meta}>
                      {report.materialCount} {labels.materials}
                    </Text>
                    <Text style={styles.openText}>{labels.tap} ›</Text>
                  </View>
                </Card>
              </HoverableRow>
            ))
          ) : (
            <Card>
              <Text style={styles.empty}>{labels.noReports}</Text>
            </Card>
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

function InfoRow({
  label,
  value
}: {
  label: string;
  value: string;
}) {
  const styles = useStyles();

  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

function Metric({
  value,
  label
}: {
  value: string;
  label: string;
}) {
  const styles = useStyles();

  return (
    <Card style={styles.metricCard}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </Card>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content: {
    gap: 14,
    paddingBottom: 30
  },

  back: {
    color: colors.blue,
    fontWeight: '800',
    fontSize: 16,
    paddingVertical: 13,
  },

  loading: {
    color: colors.muted,
    marginTop: 18
  },

  title: {
    color: colors.text,
    fontWeight: '900',
    fontSize: 28
  },

  subtitle: {
    color: colors.muted,
    fontSize: 15,
    marginTop: 4
  },

  profileCard: {
    gap: 10
  },

  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 14
  },

  infoLabel: {
    color: colors.muted
  },

  infoValue: {
    color: colors.text,
    fontWeight: '800',
    textAlign: 'right'
  },

  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10
  },

  metricCard: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 100
  },

  metricValue: {
    color: colors.text,
    fontSize: 23,
    fontWeight: '900'
  },

  metricLabel: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4
  },

  sectionTitle: {
    color: colors.text,
    fontWeight: '900',
    fontSize: 18
  },

  reportList: {
    gap: 10
  },

  reportCard: {
    gap: 10
  },

  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10
  },

  flex: { flex: 1, minWidth: 0 },

  reportDate: {
    color: colors.text,
    fontWeight: '900',
    fontSize: 16
  },

  reportHours: {
    color: colors.muted,
    marginTop: 3
  },

  description: {
    color: colors.text,
    lineHeight: 20
  },

  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10
  },

  meta: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700'
  },

  openText: {
    color: colors.blue,
    fontWeight: '800',
    fontSize: 12
  },

  empty: {
    color: colors.muted,
    textAlign: 'center',
    paddingVertical: 14
  },

  pressed: {
    opacity: 0.65
  },

  errorCard: {
    backgroundColor: colors.redSoft
  },

  errorText: {
    color: colors.red,
    fontWeight: '700'
  }
}));
