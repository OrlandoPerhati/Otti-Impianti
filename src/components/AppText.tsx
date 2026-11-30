import React, { createContext, PropsWithChildren, useContext } from "react";
import { StyleSheet, Text, TextProps } from "react-native";
import { useTheme } from "@/theme";

type Tone = "surface" | "backdrop";
const TextToneContext = createContext<Tone>("surface");
export function useTextTone() {return useContext(TextToneContext);}

/** A frosted panel and the dark workspace need different, explicit text tones. */
export function TextTone({tone, children}: PropsWithChildren<{tone: Tone}>) {
  return <TextToneContext.Provider value={tone}>{children}</TextToneContext.Provider>;
}

/** Preserve semantic colors while keeping existing screen copy readable on glass. */
export function AppText({style, ...props}: TextProps) {
  const {colors} = useTheme();
  const tone = useTextTone();
  const color = StyleSheet.flatten(style)?.color || colors.text;
  const backdropColors: Record<string, string> = {
    [colors.text]: colors.onBackdrop,
    [colors.navy]: colors.onBackdrop,
    [colors.muted]: colors.mutedOnBackdrop,
    [colors.blue]: colors.linkOnBackdrop,
    [colors.red]: colors.redOnBackdrop,
    [colors.green]: colors.greenOnBackdrop,
    [colors.orange]: colors.orangeOnBackdrop,
  };
  const resolved = tone === "backdrop" && typeof color === "string" ? backdropColors[color] || color : color;
  return <Text {...props} style={[{color: colors.text}, style, {color: resolved}]} />;
}
