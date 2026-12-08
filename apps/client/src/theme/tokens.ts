/**
 * The single entry point for every visual value in the client (constitution, article 22).
 * Components import from this file only; no colour, size or spacing is written anywhere else.
 *
 * TEMPORARY VALUES (T01-04, until T01-03 is merged):
 * `@almanarah/design` is being built in parallel. Until it lands on `main`, this file carries
 * placeholder values under the exact names of the token contract in the T01-03 task card.
 * Only the three identity colours (article 17, D-009) are final; every other value here is a
 * stand-in. Before T01-04 is merged, this whole file becomes:
 *
 *   export * from "@almanarah/design";
 */

export const colors = {
  primary: "#4F5D2F",
  onPrimary: "#FFFFFF",
  accent: "#C49A2C",
  onAccent: "#1F1A0E",
  background: "#F7F3E8",
  surface: "#FFFFFF",
  text: "#23271A",
  textMuted: "#5A5E4E",
  border: "#D9D3C2",
  borderStrong: "#8A8471",
  focus: "#4F5D2F",
  success: "#2F6B3A",
  successSurface: "#E6F0E3",
  warning: "#7A5A0E",
  warningSurface: "#F7ECD0",
  danger: "#9B2C22",
  dangerSurface: "#F6E1DD",
  info: "#2F5D6B",
  infoSurface: "#E2EDF0",
} as const;

export const fontFamily = {
  regular: "Tajawal-Regular",
  medium: "Tajawal-Medium",
  bold: "Tajawal-Bold",
} as const;

export const fontSize = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const lineHeight = {
  xs: 18,
  sm: 22,
  md: 26,
  lg: 30,
  xl: 36,
  xxl: 44,
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const radius = {
  sm: 4,
  md: 8,
  lg: 16,
  full: 9999,
} as const;

export const shadow = {
  none: "none",
  sm: "0px 1px 2px rgba(35, 39, 26, 0.08)",
  md: "0px 4px 12px rgba(35, 39, 26, 0.12)",
} as const;

export const breakpoints = {
  tablet: 768,
  desktop: 1200,
} as const;
