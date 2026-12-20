import { HoverableRow } from "@/components/HoverableRow";
import { AppScrollView as ScrollView } from "@/components/AppScrollView";
import React, {
  useCallback,
  useMemo,
  useState
} from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Card, Header, Pill, Screen } from '@/components/ui';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';
import { useLanguage } from '@/context/LanguageContext';
import { errorMessage } from '@/lib/errorMessages';
import { fetchJobSites } from '@/lib/data';
import { JobSite } from '@/types';
import { router, useFocusEffect } from 'expo-router';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { useRealtimeRefresh } from '@/hooks/useRealtimeRefresh';

type SiteFilter = 'all' | 'active' | 'planned' | 'completed';

export default function CantieriScreen() {
  const { colors } = useTheme();
  const styles = useStyles();

  const { t, language } = useLanguage();
  const { isCompact } = useResponsiveLayout();
  const [sites, setSites] = useState<JobSite[]>([]);
  const [filter, setFilter] = useState<SiteFilter>('all');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const labels =
    language === 'it'
      ? {
          all: 'Tutti',
          active: 'Attivi',
          planned: 'Pianificati',
          completed: 'Completati',
          emptyAll: 'Nessun cantiere trovato.',
          emptyActive: 'Nessun cantiere attivo.',
          emptyPlanned: 'Nessun cantiere pianificato.',
          emptyCompleted: 'Nessun cantiere completato.'
        }
      : {
          all: 'All',
          active: 'Active',
          planned: 'Planned',
          completed: 'Completed',
          emptyAll: 'No job sites found.',
          emptyActive: 'No active job sites.',
          emptyPlanned: 'No planned job sites.',
          emptyCompleted: 'No completed job sites.'
        };

  const load = useCallback(async () => {
    try {
      setError(null);
      setSites(await fetchJobSites());
    } catch (e) {
      setError(errorMessage(e, t, t('live.loadError')));
    }
  }, [t]);

  useRealtimeRefresh('admin-job-sites', ['job_sites', 'job_assignments'], load);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const counts = useMemo(
    () => ({
      all: sites.length,
      active: sites.filter((site) => site.status === 'active').length,
      planned: sites.filter((site) => site.status === 'planned').length,
      completed: sites.filter((site) => site.status === 'completed').length
    }),
    [sites]
  );

  const filteredSites = useMemo(() => {
    if (filter === 'all') return sites;
    return sites.filter((site) => site.status === filter);
  }, [filter, sites]);

  const filters: Array<{
    key: SiteFilter;
    label: string;
    icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
    count: number;
  }> = [
    {
      key: 'all',
      label: labels.all,
      icon: 'view-grid-outline',
      count: counts.all
    },
    {
      key: 'active',
      label: labels.active,
      icon: 'progress-clock',
      count: counts.active
    },
    {
      key: 'planned',
      label: labels.planned,
      icon: 'calendar-clock-outline',
      count: counts.planned
    },
    {
      key: 'completed',
      label: labels.completed,
      icon: 'check-circle-outline',
      count: counts.completed
    }
  ];

  function emptyText() {
    if (filter === 'active') return labels.emptyActive;
    if (filter === 'planned') return labels.emptyPlanned;
    if (filter === 'completed') return labels.emptyCompleted;
    return labels.emptyAll;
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
        <Header
          title={t('jobSites.title')}
          right={
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(admin)/cantiere/new')}
              style={({ pressed }) => [
                styles.newButton,
                pressed && styles.pressed
              ]}
            >
              <MaterialCommunityIcons
                name="plus"
                size={18}
                color={colors.primaryText}
              />
              <Text style={styles.newButtonText}>
                {language === 'it' ? 'Nuovo' : 'New'}
              </Text>
            </Pressable>
          }
        />

        <Card style={{padding:6}}><View style={styles.filterRow}>
          {filters.map((item) => {
            const selected = filter === item.key;

            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setFilter(item.key)}
                style={({ pressed }) => [
                  styles.filterButton,
                  isCompact && styles.compactFilter,
                  selected && styles.filterButtonSelected,
                  pressed && styles.pressed
                ]}
              >
                <MaterialCommunityIcons
                  name={item.icon}
                  size={17}
                  color={selected ? colors.primaryText : colors.muted}
                />

                <Text
                  style={[
                    styles.filterText,
                    selected && styles.filterTextSelected
                  ]}
                >
                  {item.label}
                </Text>

                <View
                  style={[
                    styles.countBadge,
                    selected && styles.countBadgeSelected
                  ]}
                >
                  <Text
                    style={[
                      styles.countText,
                      selected && styles.countTextSelected
                    ]}
                  >
                    {item.count}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View></Card>

        {error ? (
          <Card>
            <Text style={styles.error}>{error}</Text>
          </Card>
        ) : null}

        {filteredSites.map((site) => (
          <HoverableRow
            key={site.id}
            accessibilityRole="button"
            accessibilityLabel={`${site.name}, ${site.city}`}
            onPress={() =>
              router.push({
                pathname: '/(admin)/cantiere/[id]',
                params: { id: site.id }
              })
            }
            style={({ pressed }) => pressed && styles.pressed}
          >
            <Card style={[styles.siteCard, isCompact && {flexWrap:"wrap"}]}>
              <View style={styles.siteIcon}>
                <MaterialCommunityIcons
                  name={
                    site.status === 'completed'
                      ? 'check-circle-outline'
                      : site.status === 'planned'
                        ? 'calendar-clock-outline'
                        : 'map-marker-radius-outline'
                  }
                  size={23}
                  color={
                    site.status === 'completed'
                      ? colors.blue
                      : site.status === 'planned'
                        ? colors.orange
                        : colors.green
                  }
                />
              </View>

              <View style={[styles.flex, isCompact && {flexBasis:"65%"}]}>
                <Text style={styles.name}>{site.name}</Text>
                <Text style={styles.client}>
                  {site.clientName} · {site.city}
                </Text>
                <Text style={styles.address}>{site.address}</Text>
              </View>

              <View style={[styles.right, isCompact && {width:"100%",flexDirection:"row",alignItems:"center",justifyContent:"space-between",paddingTop:4}]}>
                <Pill
                  label={
                    site.status === 'active'
                      ? t('common.active')
                      : site.status === 'planned'
                        ? t('common.planned')
                        : t('common.completed')
                  }
                  tone={
                    site.status === 'active'
                      ? 'green'
                      : site.status === 'planned'
                        ? 'orange'
                        : 'blue'
                  }
                />

                <MaterialCommunityIcons
                  name="chevron-right"
                  size={24}
                  color={colors.blue}
                />
              </View>
            </Card>
          </HoverableRow>
        ))}

        {filteredSites.length === 0 && !error ? (
          <Card style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <MaterialCommunityIcons
                name={
                  filter === 'completed'
                    ? 'check-circle-outline'
                    : 'map-marker-outline'
                }
                size={25}
                color={colors.blue}
              />
            </View>
            <Text style={styles.empty}>{emptyText()}</Text>
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  content: {
    gap: 12,
    paddingBottom: 30
  },

  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 2
  },

  filterButton: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 10,
    maxWidth: '100%',
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border
  },

  filterButtonSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary
  },
  compactFilter: { flexBasis: '45%', flexGrow: 1, minWidth: 0, paddingHorizontal: 10 },

  filterText: {
    flexShrink: 1,
    color: colors.muted,
    fontWeight: '800',
    fontSize: 13
  },

  filterTextSelected: {
    color: colors.primaryText
  },

  countBadge: {
    minWidth: 23,
    height: 23,
    paddingHorizontal: 6,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface
  },

  countBadgeSelected: {
    backgroundColor: 'rgba(255,247,232,0.16)'
  },

  countText: {
    color: colors.muted,
    fontWeight: '900',
    fontSize: 11
  },

  countTextSelected: {
    color: colors.primaryText
  },

  siteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 15
  },

  siteIcon: {
    width: 45,
    height: 45,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface
  },

  flex: {
    flex: 1,
    minWidth: 0
  },

  name: {
    color: colors.text,
    fontWeight: '900',
    fontSize: 17
  },

  client: {
    color: colors.muted,
    marginTop: 3
  },

  address: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 5
  },

  right: {
    alignItems: 'flex-end',
    gap: 8
  },

  pressed: {
    opacity: 0.65
  },

  emptyCard: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 24
  },

  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.blueSoft
  },

  empty: {
    color: colors.muted,
    textAlign: 'center',
    fontWeight: '700'
  },

  error: {
    color: colors.red,
    fontWeight: '700'
  },

  newButton: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center'
  },

  newButtonText: {
    color: colors.primaryText,
    fontWeight: '900'
  }
}));
