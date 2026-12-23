import DesktopPhotoCanvas from '@/components/DesktopPhotoCanvas';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Modal, Platform, Pressable, ScrollView, StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle } from "react-native";
import { AppText as Text, TextTone } from "@/components/AppText";
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLanguage } from '@/context/LanguageContext';
import { signedReportPhotoUrl } from '@/lib/photos';
import { glassStyle, useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { useNearScreen } from '@/hooks/useNearScreen';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Shared thumbnail and accessible full-screen photo viewer, without new dependencies. */
export function ReportPhoto({ uri, storagePath, style }: {
  /** A photo on this device, or a link that works now. Without it, the saved photo is fetched when it nears the screen. */
  uri?: string;
  storagePath?: string;
  style: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const styles = useStyles();

  const { language } = useLanguage();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [source, setSource] = useState('');
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [viewport, setViewport] = useState({ width, height: height * 0.7 });
  const box = useRef<View>(null);
  const near = useNearScreen(box, !uri);
  const [link, setLink] = useState('');
  const [missing, setMissing] = useState(false);
  const thumbnail = uri || link;
  const desktopHints = Platform.OS === 'web' && width >= 900;
  const labels = language === 'it'
    ? { open: 'Apri foto', close: 'Chiudi', larger: 'Ingrandisci', smaller: 'Riduci', reset: 'Ripristina', error: 'Impossibile caricare la foto.', missing: 'Foto non disponibile', retry: 'Riprova', help: desktopHints ? 'Rotellina per zoomare · Trascina per spostare · Doppio clic per zoom/ripristino' : 'Usa + per ingrandire, poi trascina per esplorare la foto.' }
    : { open: 'Open photo', close: 'Close', larger: 'Zoom in', smaller: 'Zoom out', reset: 'Reset', error: 'Could not load the photo.', missing: 'Photo unavailable', retry: 'Retry', help: desktopHints ? 'Scroll wheel to zoom · Click and drag to move · Double-click to zoom/reset' : 'Use + to zoom in, then drag to explore the photo.' };

  useEffect(() => {
    setMissing(false);
    if (uri || !storagePath || !near) return;
    let cancelled = false;
    // One photo that is gone, or slow, must not hold up the others on the page.
    signedReportPhotoUrl(storagePath)
      .then((url) => { if (!cancelled) setLink(url); })
      .catch(() => { if (!cancelled) setMissing(true); });
    return () => { cancelled = true; };
  }, [uri, storagePath, near]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setSource('');
    // Private photo links expire: obtain a fresh one whenever the viewer opens.
    (storagePath ? signedReportPhotoUrl(storagePath) : Promise.resolve(uri || ''))
      .then((url) => { if (!cancelled) setSource(url); })
      .catch(() => { if (!cancelled) { setFailed(true); setLoading(false); } });
    return () => { cancelled = true; };
  }, [visible, uri, storagePath, attempt]);

  function close() { setVisible(false); setZoom(1); }
  function control(label: string, text: string, onPress: () => void, disabled = false) {
    return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.button, disabled && styles.disabled]}><Text style={styles.buttonText}>{text}</Text></Pressable>;
  }

  return <>
    <Pressable ref={box} accessibilityRole="button" accessibilityLabel={labels.open} onPress={() => { setZoom(1); setVisible(true); }} style={[style, styles.thumbnail]}>
      {missing
        ? <TextTone tone="surface"><View style={styles.missing}><Text style={styles.missingText}>{labels.missing}</Text></View></TextTone>
        : thumbnail ? <Image source={{ uri: thumbnail }} resizeMode="cover" style={StyleSheet.absoluteFill} onError={() => setMissing(true)} /> : null}
      <View pointerEvents="none" style={styles.badge}><Text style={styles.badgeText}>⛶</Text></View>
    </Pressable>
    <Modal visible={visible} animationType={reduced ? "none" : "fade"} presentationStyle="fullScreen" onRequestClose={close} supportedOrientations={['portrait', 'landscape']}>
      <SafeAreaView style={styles.fullScreen}>
        <View style={styles.toolbar}>
          {control(labels.close, labels.close, close)}
          <View style={styles.zoomControls}>
            {control(labels.smaller, '−', () => setZoom((v) => Math.max(1, v - 0.5)), zoom <= 1)}
            {control(labels.reset, `${Math.round(zoom * 100)}%`, () => setZoom(1))}
            {control(labels.larger, '+', () => setZoom((v) => Math.min(4, v + 0.5)), zoom >= 4)}
          </View>
        </View>
        <View style={styles.canvas} onLayout={(event) => {
          const { width: w, height: h } = event.nativeEvent.layout;
          if (w > 0 && h > 0) setViewport({ width: w, height: h });
        }}>
          {failed ? <View style={styles.message}><Text style={styles.text}>{labels.error}</Text>{control(labels.retry, labels.retry, () => setAttempt((v) => v + 1))}</View> : Platform.OS === 'web' ? (source ? <DesktopPhotoCanvas key={`${source}-${attempt}`} uri={source} label={labels.open} zoom={zoom} onZoom={setZoom} onLoad={() => setLoading(false)} onError={() => { setLoading(false); setFailed(true); }} /> : null) : <ScrollView key={zoom === 1 ? 'fit' : 'zoomed'} nestedScrollEnabled contentContainerStyle={{ minHeight: viewport.height }}>
            <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ minWidth: viewport.width }}>
              {source ? <Image key={`${source}-${attempt}`} source={{ uri: source }} resizeMode="contain" accessibilityLabel={labels.open} style={{ width: viewport.width * zoom, height: viewport.height * zoom }} onLoad={() => setLoading(false)} onError={() => { setLoading(false); setFailed(true); }} /> : null}
            </ScrollView>
          </ScrollView>}
          {loading ? <View pointerEvents="none" style={styles.spinner}><ActivityIndicator size="large" color={colors.cream} /></View> : null}
        </View>
        <Text style={styles.help}>{labels.help}</Text>
      </SafeAreaView>
    </Modal>
  </>;
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  thumbnail: { overflow: 'hidden' },
  missing: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: 8, backgroundColor: colors.border },
  missingText: { color: colors.text, fontSize: 12, fontWeight: '700', textAlign: 'center' },
  badge: { position: 'absolute', right: 8, bottom: 8, backgroundColor: colors.overlay, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText: { color: colors.cream, fontSize: 21 },
  fullScreen: { flex: 1, backgroundColor: colors.navyDeep },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', padding: 10, gap: 8 },
  zoomControls: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  button: { minWidth: 48, minHeight: 48, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, backgroundColor: "rgba(255,247,232,0.12)", borderWidth: 1, borderColor: "rgba(255,247,232,0.2)", ...glassStyle, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: colors.cream, fontSize: 16, fontWeight: '700' },
  disabled: { opacity: 0.4 },
  canvas: { flex: 1, overflow: 'hidden' },
  spinner: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  text: { color: colors.cream, textAlign: 'center' },
  help: { color: colors.creamMuted, textAlign: 'center', padding: 12, fontSize: 12 }
}));
