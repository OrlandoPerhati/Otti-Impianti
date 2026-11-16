import React, { forwardRef } from "react";
import { Platform, ScrollView, ScrollViewProps } from "react-native";

/** Screen owns keyboard and safe-area insets; taps remain usable while typing. */
export const AppScrollView = forwardRef<ScrollView, ScrollViewProps>(
  function AppScrollView(props, ref) {
    return <ScrollView ref={ref}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
      automaticallyAdjustKeyboardInsets={false}
      showsVerticalScrollIndicator={Platform.OS !== "web"}
      {...props}
    />;
  },
);
