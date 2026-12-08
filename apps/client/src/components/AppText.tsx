import { StyleSheet, Text, type TextProps } from "react-native";

import { colors, fontFamily, fontSize, lineHeight } from "../theme/tokens";

export type AppTextVariant = "title" | "heading" | "body" | "label" | "caption";
export type AppTextTone = "default" | "muted" | "success" | "warning" | "danger" | "info";

export interface AppTextProps extends TextProps {
  variant?: AppTextVariant;
  tone?: AppTextTone;
}

/**
 * The only text component of the client. Titles and headings are exposed to screen readers as
 * headings, so every screen has a navigable structure (articles 23 and 26).
 */
export function AppText({
  variant = "body",
  tone = "default",
  style,
  role,
  ...rest
}: AppTextProps) {
  const isHeading = variant === "title" || variant === "heading";
  return (
    <Text
      role={role ?? (isHeading ? "heading" : undefined)}
      aria-level={variant === "title" ? 1 : variant === "heading" ? 2 : undefined}
      style={[styles.base, variantStyles[variant], toneStyles[tone], style]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  base: {
    color: colors.text,
    fontFamily: fontFamily.regular,
    writingDirection: "rtl",
  },
});

const variantStyles = StyleSheet.create({
  title: { fontFamily: fontFamily.bold, fontSize: fontSize.xxl, lineHeight: lineHeight.xxl },
  heading: { fontFamily: fontFamily.bold, fontSize: fontSize.lg, lineHeight: lineHeight.lg },
  body: { fontSize: fontSize.md, lineHeight: lineHeight.md },
  label: { fontFamily: fontFamily.medium, fontSize: fontSize.sm, lineHeight: lineHeight.sm },
  caption: { fontSize: fontSize.xs, lineHeight: lineHeight.xs },
});

const toneStyles = StyleSheet.create({
  default: { color: colors.text },
  muted: { color: colors.textMuted },
  success: { color: colors.success },
  warning: { color: colors.warning },
  danger: { color: colors.danger },
  info: { color: colors.info },
});
