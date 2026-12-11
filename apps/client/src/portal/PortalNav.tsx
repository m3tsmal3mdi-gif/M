import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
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

/** Items the phone's bottom bar shows side by side; with more, the bar scrolls sideways. */
export const BOTTOM_BAR_ITEMS = 4;

/** The portal's navigation: the items of navigation.ts for the current interface. */
export function PortalNav({ role, active, placement }: PortalNavProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const bottom = placement === "bottom";
  const items = navItemsFor(role);
  // On a phone, more items than fit become a sideways-scrolling bar: each keeps a readable
  // width, and the next one shows at the edge so the bar is seen to scroll (article 30).
  const scrolls = bottom && items.length > BOTTOM_BAR_ITEMS;
  const links = items.map((item) => (
    <NavLink
      key={item.key}
      label={item.label}
      active={item.key === active}
      fill={bottom}
      width={scrolls ? width / (BOTTOM_BAR_ITEMS + 0.5) : undefined}
      onPress={() => {
        router.navigate(hrefOf(role, item));
      }}
    />
  ));
  const common = {
    testID: `portal-nav-${placement}`,
    role: "navigation" as const,
    "aria-label": portalTexts.nav.label,
  };
  if (scrolls) {
    return (
      <View {...common} style={[styles.bottomScroll, { paddingBottom: space.sm + insets.bottom }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.bottomContent}
        >
          {links}
        </ScrollView>
      </View>
    );
  }
  return (
    <View
      {...common}
      style={
        bottom
          ? [styles.bottom, { paddingBottom: space.sm + insets.bottom }]
          : [styles.side, { paddingBottom: space.lg + insets.bottom }]
      }
    >
      {links}
    </View>
  );
}

function NavLink({
  label,
  active,
  fill,
  width,
  onPress,
}: {
  label: string;
  active: boolean;
  fill: boolean;
  /** A fixed width in a scrolling bar; otherwise the items share the bar. */
  width?: number;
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
        width !== undefined && { flex: 0, width },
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
  bottomScroll: {
    paddingTop: space.sm,
    borderTopWidth: borderWidth.thin,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  bottomContent: { gap: space.xs, paddingHorizontal: space.sm },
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
