import { Platform, useWindowDimensions } from 'react-native';

export const DESKTOP_WEB_BREAKPOINT = 900;
export const COMPACT_BREAKPOINT = 600;

export function useResponsiveLayout() {
  const { width, height } = useWindowDimensions();
  const isWeb = Platform.OS === 'web';
  const isDesktopWeb = isWeb && width >= DESKTOP_WEB_BREAKPOINT;
  const isMobileWeb = isWeb && !isDesktopWeb;
  const isCompact = width < COMPACT_BREAKPOINT;

  return {
    width,
    height,
    isWeb,
    isDesktopWeb,
    isMobileWeb,
    isCompact
  };
}
