import React, { PropsWithChildren } from "react";
import { KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppScrollView } from "./AppScrollView";
import { useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { DetachedGlass } from "./Glass";
import { TextTone } from "./AppText";
import { useUpdateBlocker } from "@/hooks/useUpdateBlocker";

/** Dialogs scroll on short screens and remain inside native safe areas. */
export function AppDialog({ visible, onClose, children }: PropsWithChildren<{
  visible: boolean;
  onClose: () => void;
}>) {
  const styles = useStyles();
  useUpdateBlocker(visible);

  const reduced = useReducedMotion();
  return <Modal visible={visible} transparent animationType={reduced ? "none" : "fade"} onRequestClose={onClose}>
    <SafeAreaView style={styles.backdrop}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "web" ? undefined : "padding"}>
        <AppScrollView style={styles.fill} contentContainerStyle={styles.content}>
          <DetachedGlass><TextTone tone="surface"><View accessibilityViewIsModal style={styles.dialog}>{children}</View></TextTone></DetachedGlass>
        </AppScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </Modal>;
}
const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  fill: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  content: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  dialog: { width: "100%", maxWidth: 440 },
}));
