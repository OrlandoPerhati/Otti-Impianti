import React, { forwardRef } from "react";
import { Platform, ScrollView, ScrollViewProps, StyleSheet, View } from "react-native";
import { ROW_BLEED } from "@/theme";

type Props = ScrollViewProps & {
  /** Room for `bleed` rows at the edge of the page: the scroll area reaches
   * ROW_BLEED further into the page margin on each side and pads its content by
   * the same amount, so nothing moves but the rows' rings are no longer cut off.
   * Only for content that sets no side padding or maximum width of its own. */
  rowRoom?: boolean;
};

/** Screen owns keyboard and safe-area insets; taps remain usable while typing. */
export const AppScrollView = forwardRef<ScrollView, Props>(
  function AppScrollView({rowRoom = false, contentContainerStyle, ...props}, ref) {
    const scroll = <ScrollView ref={ref}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
      automaticallyAdjustKeyboardInsets={false}
      showsVerticalScrollIndicator={Platform.OS !== "web"}
      {...props}
      contentContainerStyle={rowRoom ? [contentContainerStyle, {paddingHorizontal: ROW_BLEED}] : contentContainerStyle}
    />;
    // The wider box is a wrapper of our own: on the web, a scroll area with
    // pull-to-refresh repeats its style on an outer box, so a margin set on the
    // scroll area itself would count twice and shift the page (21 Dec 2026).
    return rowRoom ? <View style={styles.room}>{scroll}</View> : scroll;
  },
);

const styles = StyleSheet.create({
  room: {flexGrow: 1, flexShrink: 1, minHeight: 0, marginHorizontal: -ROW_BLEED},
});
