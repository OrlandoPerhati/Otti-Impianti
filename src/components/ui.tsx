import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { SoftEnter } from "./SoftEnter";
import React, {
  PropsWithChildren,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { Platform, KeyboardAvoidingView, Pressable, StyleProp, StyleSheet, TextInput, TextInputProps, View, ViewStyle } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { AppTopBar } from "@/components/AppTopBar";
import { useFocusEffect, useSegments } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { glassStyle, useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { TextTone } from "./AppText";
import { GlassLayer, GlassSheen } from "./Glass";
import { glassHoverStyle } from "@/theme";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import Animated from "react-native-reanimated";
import { useGlassPress } from "@/hooks/useGlassPress";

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
    <TextTone tone="backdrop"><SafeAreaView style={styles.safe} edges={insideTabs ? ["top", "left", "right"] : ["top", "left", "right", "bottom"]}>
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
    </SafeAreaView></TextTone>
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

  const radius = StyleSheet.flatten(style)?.borderRadius;
  return <TextTone tone="surface"><View style={[styles.card, glassStyle, style]}>
    <GlassLayer radius={typeof radius === "number" ? radius : 22}/>
    {children}
  </View></TextTone>;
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
    <TextTone tone="surface"><View style={[styles.pill, backgroundStyle]}>
      <Text style={[styles.pillText, textStyle]}>{label}</Text>
    </View></TextTone>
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
  return <ActionButton label={label} onPress={onPress} disabled={disabled} variant="primary"/>;
}

export function SecondaryButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return <ActionButton label={label} onPress={onPress} disabled={disabled} variant="secondary"/>;
}

/** Red is reserved for account sign-out, removal and destructive confirmations. */
export function DangerButton({label,onPress,disabled=false,subtle=false,icon="delete-outline"}: {
  label:string; onPress:()=>void; disabled?:boolean; subtle?:boolean;
  icon?:React.ComponentProps<typeof MaterialCommunityIcons>["name"];
}) {
  return <ActionButton label={label} onPress={onPress} disabled={disabled} variant={subtle ? "dangerSubtle" : "danger"} icon={icon}/>;
}

function ActionButton({label,onPress,disabled=false,variant,icon}: {
  label:string; onPress:()=>void; disabled?:boolean;
  variant:"primary"|"secondary"|"danger"|"dangerSubtle";
  icon?:React.ComponentProps<typeof MaterialCommunityIcons>["name"];
}) {
  const {colors} = useTheme();
  const styles = useStyles();
  const [hovered,setHovered] = useState(false), [focused,setFocused] = useState(false), [pressed,setPressed] = useState(false);
  const springStyle = useGlassPress({pressed,hovered});
  const danger = variant === "danger" || variant === "dangerSubtle";
  const filled = variant === "primary" || variant === "danger";
  const textColor = filled ? colors.primaryText : danger ? colors.red : colors.blue;
  return <TextTone tone="surface"><Animated.View style={[{minWidth:0,maxWidth:"100%"},springStyle]}>
    <Pressable
      accessibilityRole="button"
      accessibilityState={{disabled}}
      disabled={disabled}
      onPress={onPress}
      onHoverIn={()=>setHovered(true)} onHoverOut={()=>setHovered(false)}
      onFocus={()=>setFocused(true)} onBlur={()=>setFocused(false)}
      onPressIn={()=>setPressed(true)} onPressOut={()=>setPressed(false)}
      style={({ pressed }) => [
        filled ? styles.primaryButton : styles.secondaryButton,
        variant === "danger" && {backgroundColor:colors.danger,shadowColor:colors.danger},
        variant === "dangerSubtle" && {backgroundColor:colors.redSoft,borderColor:colors.dangerBorder},
        !filled && glassStyle, glassHoverStyle,
        hovered && !disabled && {backgroundColor:filled ? (danger ? colors.dangerHover : colors.primaryHover) : danger ? colors.redSoft : colors.hover},
        focused && {borderWidth:2,borderColor:danger ? colors.danger : colors.accent},
        pressed && !disabled && styles.buttonPressed,
        disabled && styles.buttonDisabled,
      ]}
    >
      {({pressed})=><>
        <GlassSheen active={!disabled && (hovered || focused || pressed)}/>
        <View style={{flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8,maxWidth:"100%"}}>
          {icon && <MaterialCommunityIcons name={icon} size={20} color={textColor}/>}
          <Text style={[filled ? styles.primaryButtonText : styles.secondaryButtonText,{color:textColor}]}>{label}</Text>
        </View>
      </>}
    </Pressable>
  </Animated.View></TextTone>;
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

/** A password field with an eye button, so people can check what they typed. */
export function PasswordField(props: Omit<TextInputProps, "secureTextEntry"> & { label: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);
  const { label, style, ...rest } = props;

  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.passwordWrap}>
        <TextInput
          // A shown password is plain text: keep phone keyboards from changing it.
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          {...rest}
          secureTextEntry={!visible}
          accessibilityLabel={rest.accessibilityLabel || label}
          placeholderTextColor={colors.muted}
          style={[styles.input, glassStyle, styles.passwordInput, style]}
        />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={t("common.showPassword")}
          accessibilityState={{ checked: visible }}
          aria-checked={visible}
          onPress={() => setVisible((value) => !value)}
          style={styles.passwordEye}
        >
          <MaterialCommunityIcons name={visible ? "eye-off-outline" : "eye-outline"} size={20} color={colors.muted} />
        </Pressable>
      </View>
    </View>
  );
}

const cardShadow = (colors: ThemeColors) =>
  Platform.OS === "web"
    ? {
        shadowColor: colors.shadow,
        shadowOpacity: 0.16,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
      }
    : {
        shadowColor: colors.shadow,
        shadowOpacity: 0.10,
        shadowRadius: 14,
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
    backgroundColor: colors.input,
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
    // Never squeezed by the text beside it: a one-word label such as "APPROVATO" would
    // break mid-word on narrow phones. Rows that can run out of room wrap instead.
    flexShrink: 0,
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
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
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
    overflow: "hidden",
  },

  secondaryButtonText: {
    color: colors.blue,
    fontWeight: "900",
    flexShrink: 1,
    textAlign: "center",
  },

  buttonPressed: {
    opacity: 0.90,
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
    backgroundColor: colors.input,
    color: colors.text,
    fontSize: 16,
  },

  inputMultiline: {
    minHeight: 116,
    textAlignVertical: "top",
  },

  passwordWrap: {
    position: "relative",
    justifyContent: "center",
  },

  passwordInput: {
    paddingRight: 52,
  },

  passwordEye: {
    position: "absolute",
    right: 3,
    top: 0,
    bottom: 0,
    width: 46,
    justifyContent: "center",
    alignItems: "center",
  },
}));
