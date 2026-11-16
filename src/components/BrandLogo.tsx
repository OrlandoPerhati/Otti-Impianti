import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';

export function BrandLogo({
  size = 54,
  iconSize
}: {
  size?: number;
  iconSize?: number;
}) {
  const { colors } = useTheme();
  const styles = useStyles();

  const resolvedIconSize = iconSize ?? Math.round(size * 0.48);

  return (
    <View
      style={[
        styles.logo,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.31)
        }
      ]}
    >
      <MaterialCommunityIcons
        name="wifi"
        size={resolvedIconSize}
        color={colors.cream}
      />
    </View>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  logo: {
    backgroundColor: colors.brandSurface,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0
  }
}));
