import React from "react";
import { Text, TextProps } from "react-native";
import { useTheme } from "@/theme";

/** Native text does not inherit a page color; keep unstyled copy readable too. */
export function AppText({style, ...props}: TextProps) {
  const {colors} = useTheme();
  return <Text {...props} style={[{color: colors.text}, style]} />;
}
