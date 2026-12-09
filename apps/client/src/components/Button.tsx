import { useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View,
  type ImageSourcePropType,
} from "react-native";

import {
  borderWidth,
  colors,
  focusRing,
  fontFamily,
  fontSize,
  lineHeight,
  opacity,
  radius,
  size,
  space,
} from "../theme/tokens";
import { AppText } from "./AppText";

export type ButtonVariant = "primary" | "secondary";

/** Added to the accessible name of a busy button, so the state is announced once in words. */
export const busyAnnouncement = "جارٍ التحميل";

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Shows a progress indicator and blocks presses while an operation runs. */
  busy?: boolean;
  /** A mark shown before the label, such as a provider's logo. Hidden from screen readers. */
  icon?: ImageSourcePropType;
  /** Extra description read by screen readers after the label. */
  accessibilityHint?: string;
  testID?: string;
}

/**
 * The only button of the client. One primary action per area (article 26); secondary for the
 * rest. Disabled and busy states are announced to screen readers, not shown by colour alone.
 */
export function Button({
  label,
  onPress,
  variant = "primary",
  disabled = false,
  busy = false,
  icon,
  accessibilityHint,
  testID,
}: ButtonProps) {
  const [focused, setFocused] = useState(false);
  const inactive = disabled || busy;
  const isPrimary = variant === "primary";
  return (
    <Pressable
      role="button"
      accessibilityLabel={busy ? `${label}، ${busyAnnouncement}` : label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy }}
      aria-disabled={inactive}
      aria-busy={busy}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={() => {
        setFocused(false);
      }}
      style={({ pressed }) => [
        styles.base,
        isPrimary ? styles.primary : styles.secondary,
        pressed && !inactive && styles.pressed,
        focused && styles.focused,
        inactive && styles.inactive,
      ]}
    >
      <View style={styles.content}>
        {busy ? (
          <ActivityIndicator
            size="small"
            color={isPrimary ? colors.onPrimary : colors.primary}
            // Decorative: the busy state is announced once, in the button's name.
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        ) : icon === undefined ? null : (
          <Image
            source={icon}
            style={styles.icon}
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            testID={testID === undefined ? undefined : `${testID}-icon`}
          />
        )}
        <AppText style={[styles.label, isPrimary ? styles.primaryLabel : styles.secondaryLabel]}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: space.xxl,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: borderWidth.thin,
    justifyContent: "center",
    alignItems: "center",
  },
  primary: { backgroundColor: colors.primary, borderColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderColor: colors.borderStrong },
  pressed: { opacity: opacity.pressed },
  focused: {
    outlineColor: colors.focus,
    outlineStyle: "solid",
    outlineWidth: focusRing.width,
    outlineOffset: focusRing.offset,
  },
  inactive: { opacity: opacity.disabled },
  content: { flexDirection: "row", alignItems: "center", gap: space.sm },
  icon: { width: size.icon, height: size.icon },
  label: { fontFamily: fontFamily.medium, fontSize: fontSize.md, lineHeight: lineHeight.md },
  primaryLabel: { color: colors.onPrimary },
  secondaryLabel: { color: colors.primary },
});
