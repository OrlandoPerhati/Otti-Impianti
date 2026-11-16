import { BlurView } from "expo-blur";
import { WorkspaceBackdrop } from "./WorkspaceBackdrop";
import { useAuth } from "@/context/AuthContext";
import { SoftEnter } from "./SoftEnter";
import React, {
  PropsWithChildren,
  useCallback,
  useEffect,
  useRef,
} from "react";
import { Platform, KeyboardAvoidingView, Pressable, StyleProp, StyleSheet, TextInput, TextInputProps, View, ViewStyle } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { AppTopBar } from "@/components/AppTopBar";
import { useFocusEffect, useSegments } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { glassStyle, useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";

export function Screen({
  children,
  onRefresh,
  refreshing = false,
}: PropsWithChildren<{
  onRefresh?: () => void | Promise<void>;
  refreshing?: boolean;
}>) {
  const styles = useStyles();

  const { isDesktopWeb } = useResponsiveLayout();
  const segments = useSegments();
  const insideTabs = segments.some(segment => segment === "(tabs)");
  const { user } = useAuth();

  const touchStart = useRef<{
    x: number;
    y: number;
    time: number;
  } | null>(null);

  // Keep the latest refresh callback without making focus effects re-run
  // every time the parent component renders.
  const refreshRef = useRef(onRefresh);
  const hasFocusedOnce = useRef(false);

  useEffect(() => {
    refreshRef.current = onRefresh;
  }, [onRefresh]);

  // Stack/tab screens usually stay mounted when you navigate away.
  // When the user comes back, automatically reload fresh backend data.
  // The first focus is skipped because each screen already performs its
  // normal initial load.
  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnce.current) {
        hasFocusedOnce.current = true;
        return;
      }

      if (refreshRef.current) {
        void refreshRef.current();
      }
    }, []),
  );

  function handleTouchStart(event: any) {
    if (!onRefresh || refreshing) return;

    const touch = event.nativeEvent.touches?.[0];
    if (!touch) return;

    touchStart.current = {
      x: touch.pageX,
      y: touch.pageY,
      time: Date.now(),
    };
  }

  function handleTouchEnd(event: any) {
    if (!onRefresh || refreshing || !touchStart.current) {
      touchStart.current = null;
      return;
    }

    const touch =
      event.nativeEvent.changedTouches?.[0] || event.nativeEvent.touches?.[0];

    if (!touch) {
      touchStart.current = null;
      return;
    }

    const start = touchStart.current;
    touchStart.current = null;

    const dx = touch.pageX - start.x;
    const dy = touch.pageY - start.y;
    const elapsed = Date.now() - start.time;

    const deliberateDownwardSwipe =
      dy >= 72 && Math.abs(dy) > Math.abs(dx) * 1.35 && elapsed <= 900;

    if (deliberateDownwardSwipe) {
      void onRefresh();
    }
  }

  function handleTouchCancel() {
    touchStart.current = null;
  }

  return (
    <SafeAreaView style={styles.safe} edges={insideTabs ? ["top", "left", "right"] : ["top", "left", "right", "bottom"]}>
      {!isDesktopWeb && user ? <WorkspaceBackdrop soft /> : null}
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "web" ? undefined : "padding"}>
      <SoftEnter>
        <View
          style={[
            styles.screen,
            isDesktopWeb ? styles.screenDesktopWeb : styles.screenMobile,
          ]}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchCancel}
        >
          <AppTopBar />
          {children}

          {refreshing && onRefresh ? (
            <View pointerEvents="none" style={styles.anywhereRefreshIndicator}>
              <Text style={styles.anywhereRefreshText}>↻</Text>
            </View>
          ) : null}
        </View>
      </SoftEnter>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Header({
  eyebrow,
  title,
  right,
}: {
  eyebrow?: string;
  title: string;
  right?: React.ReactNode;
}) {
  const styles = useStyles();

  return (
    <View style={styles.header}>
      <View style={styles.headerText}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.title}>{title}</Text>
      </View>
      {right ? <View style={styles.headerAction}>{right}</View> : null}
    </View>
  );
}

export function Card({
  children,
  style,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  const styles = useStyles();

  return <View style={[styles.card, glassStyle, style]}>
    {Platform.OS === "ios" && <BlurView pointerEvents="none" intensity={18} tint="light" style={StyleSheet.absoluteFill} />}
    {children}
  </View>;
}

export function MetricCard({ value, label }: { value: string; label: string }) {
  const styles = useStyles();

  const { isCompact } = useResponsiveLayout();
  return (
    <Card style={[styles.metric, isCompact && {padding: 14}]}>
      <Text style={[styles.metricValue, isCompact && {fontSize: 24}]}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </Card>
  );
}

export function Pill({
  label,
  tone = "blue",
}: {
  label: string;
  tone?: "blue" | "green" | "orange" | "red";
}) {
  const styles = useStyles();

  const backgroundStyle =
    tone === "green"
      ? styles.pillGreen
      : tone === "orange"
        ? styles.pillOrange
        : tone === "red"
          ? styles.pillRed
          : styles.pillBlue;

  const textStyle =
    tone === "green"
      ? styles.pillTextGreen
      : tone === "orange"
        ? styles.pillTextOrange
        : tone === "red"
          ? styles.pillTextRed
          : styles.pillTextBlue;

  return (
    <View style={[styles.pill, backgroundStyle]}>
      <Text style={[styles.pillText, textStyle]}>{label}</Text>
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const styles = useStyles();

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.primaryButton,
        pressed && !disabled && styles.buttonPressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function SecondaryButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  const styles = useStyles();

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.secondaryButton,
        glassStyle,
        pressed && styles.buttonPressed,
      ]}
    >
      <Text style={styles.secondaryButtonText}>{label}</Text>
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label: string }) {
  const { colors } = useTheme();
  const styles = useStyles();

  const { label, multiline, style, ...rest } = props;

  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...rest}
        accessibilityLabel={rest.accessibilityLabel || label}
        placeholderTextColor={colors.muted}
        multiline={multiline}
        style={[styles.input, glassStyle, multiline && styles.inputMultiline, style]}
      />
    </View>
  );
}

const cardShadow = (colors: ThemeColors) =>
  Platform.OS === "web"
    ? {
        shadowColor: colors.shadow,
        shadowOpacity: 0.055,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
      }
    : {
        shadowColor: colors.shadow,
        shadowOpacity: 0.045,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 5 },
        elevation: 2,
      };

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  safe: {
    flex: 1,
    backgroundColor: "transparent",
  },

  screen: {
    flex: 1,
    minHeight: 0,
    minWidth: 0,
    backgroundColor: "transparent",
    width: "100%",
    alignSelf: "center",
  },

  screenDesktopWeb: {
    paddingHorizontal: 28,
    paddingTop: 16,
    maxWidth: 1420,
  },

  screenMobile: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },

  anywhereRefreshIndicator: {
    position: "absolute",
    top: 8,
    alignSelf: "center",
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    ...cardShadow(colors),
  },

  anywhereRefreshText: {
    color: colors.blue,
    fontSize: 22,
    fontWeight: "900",
  },

  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 14,
    marginBottom: 18,
  },

  headerText: {
    flex: 1,
    flexBasis: 160,
    minWidth: 0,
  },
  headerAction: { flexShrink: 1, maxWidth: "100%" },

  eyebrow: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 3,
  },

  title: {
    color: colors.text,
    fontWeight: "900",
    fontSize: Platform.OS === "web" ? 29 : 26,
    letterSpacing: -0.5,
  },

  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 22,
    overflow: "hidden",
    padding: 17,
    ...cardShadow(colors),
  },

  metric: {
    flex: 1,
    minWidth: 120,
  },

  metricValue: {
    color: colors.text,
    fontWeight: "900",
    fontSize: 26,
    letterSpacing: -0.4,
  },

  metricLabel: {
    color: colors.muted,
    marginTop: 4,
    fontSize: 13,
    fontWeight: "600",
  },

  pill: {
    alignSelf: "flex-start",
    flexShrink: 1,
    maxWidth: "100%",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },

  pillBlue: {
    backgroundColor: colors.blueSoft,
  },

  pillGreen: {
    backgroundColor: colors.greenSoft,
  },

  pillOrange: {
    backgroundColor: colors.orangeSoft,
  },

  pillRed: {
    backgroundColor: colors.redSoft,
  },

  pillText: {
    fontWeight: "800",
    fontSize: 11,
    textAlign: "center",
  },

  pillTextBlue: {
    color: colors.blue,
  },

  pillTextGreen: {
    color: colors.green,
  },

  pillTextOrange: {
    color: colors.orange,
  },

  pillTextRed: {
    color: colors.red,
  },

  primaryButton: {
    backgroundColor: colors.primary,
    minHeight: 52,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 13,
    maxWidth: "100%",
    shadowColor: colors.blue,
    shadowOpacity: 0.16,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },

  primaryButtonText: {
    color: colors.primaryText,
    fontWeight: "900",
    fontSize: 16,
    flexShrink: 1,
    textAlign: "center",
  },

  secondaryButton: {
    minHeight: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 12,
    maxWidth: "100%",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },

  secondaryButtonText: {
    color: colors.blue,
    fontWeight: "900",
    flexShrink: 1,
    textAlign: "center",
  },

  buttonPressed: {
    opacity: 0.82,
    transform: [{ scale: 0.99 }],
  },

  buttonDisabled: {
    opacity: 0.42,
  },

  fieldWrap: {
    gap: 7,
    minWidth: 0,
  },

  fieldLabel: {
    fontSize: 12,
    fontWeight: "800",
    color: colors.muted,
  },

  input: {
    minWidth: 0,
    width: "100%",
    minHeight: 50,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 15,
    backgroundColor: colors.card,
    color: colors.text,
    fontSize: 16,
  },

  inputMultiline: {
    minHeight: 116,
    textAlignVertical: "top",
  },
}));
