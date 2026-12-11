import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, Image, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import patternTile from "../../assets/sign-in/geometric-tile.png";
import logo from "../../assets/sign-in/logo-almanarah.jpg";
import { AppText, useWebPageBackground } from "../components";
import { useDeviceClass, type DeviceClass } from "../theme/layout";
import { useReducedMotion } from "../theme/motion";
import {
  borderWidth,
  colors,
  fontFamily,
  fontSize,
  lineHeight,
  motion,
  opacity,
  radius,
  shadow,
  size,
  space,
} from "../theme/tokens";
import { signInTexts } from "./sign-in-texts";

export interface SignInLayoutProps {
  /** Content of the sign-in card. */
  children: ReactNode;
}

/**
 * The approved sign-in layout (D-024): the olive identity panel with the geometric pattern, and the
 * ivory panel holding the sign-in card. Side by side on desktops; stacked on tablets and phones,
 * with the card rising over the identity panel, as in docs/design/login-reference/.
 */
export function SignInLayout({ children }: SignInLayoutProps) {
  const deviceClass = useDeviceClass();
  const sideBySide = deviceClass === "desktop";
  const insets = useSafeAreaInsets();
  useWebPageBackground();
  return (
    <ScrollView
      testID="sign-in-layout"
      style={styles.scrollView}
      contentContainerStyle={[styles.scroll, sideBySide && styles.row]}
    >
      <BrandPanel deviceClass={deviceClass} topInset={insets.top} />
      <View
        testID={sideBySide ? "sign-in-side-by-side" : "sign-in-stacked"}
        style={[
          styles.formArea,
          formAreaByDevice[deviceClass],
          { paddingBottom: formAreaByDevice[deviceClass].paddingBottom + insets.bottom },
        ]}
      >
        <SignInCard deviceClass={deviceClass}>{children}</SignInCard>
        <Footer />
      </View>
    </ScrollView>
  );
}

function BrandPanel({ deviceClass, topInset }: { deviceClass: DeviceClass; topInset: number }) {
  const padding = brandByDevice[deviceClass];
  return (
    <View
      testID="sign-in-brand"
      style={[styles.brand, padding, { paddingTop: padding.paddingTop + topInset }]}
    >
      <Image
        source={patternTile}
        resizeMode="repeat"
        style={styles.pattern}
        testID="sign-in-pattern"
        // Decorative: the institute's name is written out beside the logo.
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <View style={styles.identity}>
        <Image
          source={logo}
          style={styles.logo}
          role="img"
          alt={signInTexts.brand.logoLabel}
          accessibilityLabel={signInTexts.brand.logoLabel}
        />
        <View>
          <AppText style={styles.name}>{signInTexts.brand.name}</AppText>
          <AppText variant="label" style={styles.nameSub}>
            {signInTexts.brand.nameSub}
          </AppText>
        </View>
      </View>
      <View style={styles.hero}>
        <View style={styles.eyebrow} testID="sign-in-eyebrow">
          <View style={styles.eyebrowDot} aria-hidden />
          <AppText variant="label" style={styles.eyebrowText}>
            {signInTexts.brand.eyebrow}
          </AppText>
        </View>
        <AppText variant="title" style={[styles.heroHeading, heroHeadingByDevice[deviceClass]]}>
          {signInTexts.brand.heading}
        </AppText>
        <AppText style={styles.heroParagraph}>{signInTexts.brand.paragraph}</AppText>
      </View>
    </View>
  );
}

const enterEasing = Easing.bezier(0.22, 0.61, 0.36, 1);

/** The card fades and rises into place once, unless the user asked to reduce motion. */
function SignInCard({ deviceClass, children }: { deviceClass: DeviceClass; children: ReactNode }) {
  const reducedMotion = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reducedMotion === null) return;
    if (reducedMotion) {
      progress.setValue(1);
      return;
    }
    const enter = Animated.timing(progress, {
      toValue: 1,
      duration: motion.enterDuration,
      easing: enterEasing,
      useNativeDriver: Platform.OS !== "web",
    });
    enter.start();
    return () => {
      enter.stop();
    };
  }, [reducedMotion, progress]);
  return (
    <Animated.View
      testID="sign-in-card"
      style={[
        styles.card,
        cardByDevice[deviceClass],
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [space.md, 0] }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function Footer() {
  return (
    <View style={styles.footer}>
      <AppText variant="caption" style={styles.footerName}>
        {signInTexts.footer.name}
      </AppText>
      <View style={styles.footerDot} aria-hidden />
      <AppText variant="caption" tone="muted">
        {`${signInTexts.footer.rights} ${String(new Date().getFullYear())}`}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  row: { flexDirection: "row" },
  brand: {
    overflow: "hidden",
    backgroundColor: colors.primary,
    gap: space.lg,
  },
  pattern: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    tintColor: colors.ornament,
    opacity: opacity.ornament,
  },
  logo: {
    width: size.logo,
    height: size.logo,
    borderRadius: radius.full,
    borderWidth: borderWidth.thin,
    borderColor: colors.accent,
  },
  identity: { flexDirection: "row", alignItems: "center", gap: space.md },
  name: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lg,
    lineHeight: lineHeight.lg,
    color: colors.onPrimary,
  },
  nameSub: { color: colors.onPrimary },
  hero: { gap: space.md, alignItems: "flex-start" },
  // A solid olive pill: the pattern never runs under its small text.
  eyebrow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    borderWidth: borderWidth.thin,
    borderColor: colors.accent,
    backgroundColor: colors.primary,
  },
  eyebrowDot: {
    width: space.sm,
    height: space.sm,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  eyebrowText: { color: colors.onPrimary },
  heroHeading: { color: colors.onPrimary },
  heroParagraph: {
    color: colors.onPrimary,
    fontSize: fontSize.lg,
    lineHeight: lineHeight.lg,
  },
  formArea: { alignItems: "center", gap: space.lg },
  card: {
    width: "100%",
    maxWidth: size.form,
    gap: space.lg,
    borderRadius: radius.xl,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: shadow.lg,
  },
  footer: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  footerName: { fontFamily: fontFamily.bold, color: colors.primary },
  footerDot: {
    width: space.xs,
    height: space.xs,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
});

// Desktops: the identity panel takes three sevenths of the width (about 43%, as in the
// reference) and the hero text sits at its bottom. Tablets and phones: it sits on top with
// rounded lower corners, and the card overlaps it by `space.xl` (article 30).
const brandByDevice = {
  phone: {
    paddingTop: space.lg,
    paddingHorizontal: space.md,
    paddingBottom: space.xxl + space.xl,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  tablet: {
    paddingTop: space.xl,
    paddingHorizontal: space.xl,
    paddingBottom: space.xxl + space.xl,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  desktop: {
    paddingTop: space.xxl,
    paddingHorizontal: space.xxl,
    paddingBottom: space.xxl,
    flex: 3,
    minWidth: size.brandPanel,
    justifyContent: "space-between",
  },
} as const satisfies Record<DeviceClass, object>;

const formAreaByDevice = {
  phone: { marginTop: -space.xl, paddingHorizontal: space.md, paddingBottom: space.xl },
  tablet: { marginTop: -space.xl, paddingHorizontal: space.xl, paddingBottom: space.xl },
  desktop: {
    flex: 4,
    justifyContent: "center",
    paddingHorizontal: space.xl,
    paddingTop: space.xxl,
    paddingBottom: space.xxl,
  },
} as const satisfies Record<DeviceClass, object>;

const cardByDevice = StyleSheet.create<Record<DeviceClass, object>>({
  phone: { padding: space.lg },
  tablet: { padding: space.xl },
  desktop: { padding: space.xl },
});

const heroHeadingByDevice = StyleSheet.create<Record<DeviceClass, object>>({
  phone: { fontSize: fontSize.xl, lineHeight: lineHeight.xl },
  tablet: {},
  desktop: {},
});
