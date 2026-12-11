import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { Role } from "../auth/roles";
import { AppText } from "../components";
import {
  borderWidth,
  colors,
  fontFamily,
  focusRing,
  opacity,
  radius,
  size,
  space,
} from "../theme/tokens";
import { hrefOf, navItemsFor, type NavItem } from "./navigation";
import { portalTexts } from "./portal-texts";

export interface PortalNavProps {
  role: Role;
  /** The item whose page is open, if any. */
  active: NavItem["key"] | null;
  /** Bottom bar on phones; side bar on tablets and desktops (article 30). */
  placement: "bottom" | "side";
}

/** The portal's navigation: the items of navigation.ts for the current interface. */
export function PortalNav({ role, active, placement }: PortalNavProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottom = placement === "bottom";
  return (
    <View
      testID={`portal-nav-${placement}`}
      role="navigation"
      aria-label={portalTexts.nav.label}
      style={
        bottom
          ? [styles.bottom, { paddingBottom: space.sm + insets.bottom }]
          : [styles.side, { paddingBottom: space.lg + insets.bottom }]
      }
    >
      {navItemsFor(role).map((item) => (
        <NavLink
          key={item.key}
          label={item.label}
          active={item.key === active}
          fill={bottom}
          onPress={() => {
            router.navigate(hrefOf(role, item));
          }}
        />
      ))}
    </View>
  );
}

function NavLink({
  label,
  active,
  fill,
  onPress,
}: {
  label: string;
  active: boolean;
  fill: boolean;
  onPress: () => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      role="link"
      accessibilityLabel={label}
      aria-current={active ? "page" : undefined}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={() => {
        setFocused(false);
      }}
      style={({ pressed }) => [
        styles.link,
        fill && styles.linkFill,
        active && styles.linkActive,
        pressed && styles.pressed,
        focused && styles.focused,
      ]}
    >
      {/* The current page is marked by a bar or a heavier weight too, not by colour alone. */}
      <View
        style={[fill ? styles.markerTop : styles.marker, active && styles.markerActive]}
        aria-hidden
      />
      <AppText
        variant="label"
        tone={active ? "default" : "muted"}
        style={[active ? styles.labelActive : null, fill && styles.labelFill]}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bottom: {
    flexDirection: "row",
    gap: space.xs,
    paddingTop: space.sm,
    paddingHorizontal: space.sm,
    borderTopWidth: borderWidth.thin,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  side: {
    width: size.sideNav,
    gap: space.xs,
    paddingTop: space.lg,
    paddingHorizontal: space.md,
    borderEndWidth: borderWidth.thin,
    borderEndColor: colors.border,
    backgroundColor: colors.surface,
  },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: space.xxl,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
  },
  linkFill: {
    flex: 1,
    flexDirection: "column",
    justifyContent: "center",
    gap: space.xs,
    paddingHorizontal: space.xs,
    paddingBottom: space.sm,
  },
  linkActive: { backgroundColor: colors.primarySurface },
  pressed: { opacity: opacity.pressed },
  focused: {
    outlineColor: colors.focus,
    outlineStyle: "solid",
    outlineWidth: focusRing.width,
    outlineOffset: focusRing.offset,
  },
  marker: { width: space.xs, alignSelf: "stretch", borderRadius: radius.full },
  markerTop: { height: space.xs, width: space.xl, borderRadius: radius.full },
  markerActive: { backgroundColor: colors.accent },
  labelActive: { fontFamily: fontFamily.bold, color: colors.primary },
  labelFill: { textAlign: "center" },
});
