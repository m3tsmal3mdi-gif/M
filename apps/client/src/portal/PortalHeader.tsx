import { useState, type ReactNode } from "react";
import { Image, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import patternTile from "../../assets/sign-in/geometric-tile.png";
import logo from "../../assets/sign-in/logo-almanarah.jpg";
import { roleNames, type Role } from "../auth/roles";
import type { Session } from "../auth/session";
import { signInTexts } from "../auth/sign-in-texts";
import { AppText, BottomSheet, Button } from "../components";
import type { DeviceClass } from "../theme/layout";
import {
  colors,
  fontFamily,
  fontSize,
  lineHeight,
  opacity,
  radius,
  size,
  space,
  borderWidth,
} from "../theme/tokens";
import { portalTexts } from "./portal-texts";

const texts = portalTexts;

export interface PortalHeaderProps {
  session: Session;
  deviceClass: DeviceClass;
  signingOut: boolean;
  onSignOut: () => void;
  /** Switching to another of the user's interfaces (D-013). */
  onSwitch: (role: Role) => void;
  /**
   * The student's ☰ button, beside the institute's name. With it the header shows no user block
   * and no sign-out: the student signs out from their profile (12-12-2026).
   */
  menu?: ReactNode;
}

/** «واجهة المالك» and the like. */
export function interfaceName(role: Role): string {
  return `${texts.header.interfacePrefix} ${roleNames[role]}`;
}

/**
 * The portal's single header (T01-12): the olive identity band of the approved design (D-024)
 * with its geometric pattern, the logo and the institute's name; then the user's name and current
 * interface, switching between interfaces when the user has more than one (D-013), and sign-out.
 */
export function PortalHeader({
  session,
  deviceClass,
  signingOut,
  onSignOut,
  onSwitch,
  menu,
}: PortalHeaderProps) {
  const insets = useSafeAreaInsets();
  const [switching, setSwitching] = useState(false);
  const others = session.roles.filter((role) => role !== session.role);
  const phone = deviceClass === "phone";
  return (
    <View
      testID="portal-header"
      role="banner"
      style={[
        styles.header,
        phone ? styles.headerPhone : styles.headerWide,
        { paddingTop: (phone ? space.md : space.lg) + insets.top },
      ]}
    >
      <Image
        source={patternTile}
        resizeMode="repeat"
        style={styles.pattern}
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
          <AppText variant="caption" style={styles.onPrimary}>
            {signInTexts.brand.nameSub}
          </AppText>
        </View>
        {menu}
      </View>
      {menu === undefined ? (
        <View style={[styles.user, phone && styles.userPhone]}>
          <View style={styles.who} testID="portal-user">
            {session.name === undefined ? null : (
              <AppText style={styles.userName} numberOfLines={1}>
                {session.name}
              </AppText>
            )}
            <View style={styles.interface}>
              <View style={styles.dot} aria-hidden />
              <AppText variant="label" style={styles.onPrimary}>
                {interfaceName(session.role)}
              </AppText>
            </View>
          </View>
          <View style={styles.actions}>
            {others.length === 0 ? null : (
              <Button
                label={texts.header.switchInterface}
                variant="secondary"
                disabled={signingOut}
                onPress={() => {
                  setSwitching(true);
                }}
              />
            )}
            <Button
              label={texts.header.signOut}
              variant="secondary"
              busy={signingOut}
              onPress={onSignOut}
            />
          </View>
        </View>
      ) : null}
      <BottomSheet
        visible={switching}
        title={texts.switchSheet.title}
        onClose={() => {
          setSwitching(false);
        }}
      >
        <AppText tone="muted">{texts.switchSheet.explanation}</AppText>
        {others.map((role) => (
          <Button
            key={role}
            label={interfaceName(role)}
            onPress={() => {
              setSwitching(false);
              onSwitch(role);
            }}
          />
        ))}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    overflow: "hidden",
    backgroundColor: colors.primary,
    gap: space.md,
  },
  headerPhone: {
    paddingHorizontal: space.md,
    paddingBottom: space.md,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
  },
  headerWide: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.xl,
    paddingBottom: space.lg,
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
  identity: { flexDirection: "row", alignItems: "center", gap: space.md },
  logo: {
    width: size.headerLogo,
    height: size.headerLogo,
    borderRadius: radius.full,
    borderWidth: borderWidth.thin,
    borderColor: colors.accent,
  },
  name: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lg,
    lineHeight: lineHeight.lg,
    color: colors.onPrimary,
  },
  onPrimary: { color: colors.onPrimary },
  user: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md },
  userPhone: { justifyContent: "space-between" },
  who: { gap: space.xs, flexShrink: 1 },
  userName: { fontFamily: fontFamily.bold, color: colors.onPrimary },
  interface: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dot: {
    width: space.sm,
    height: space.sm,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
