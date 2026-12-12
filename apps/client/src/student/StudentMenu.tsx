import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "../components";
import { interfaceName } from "../portal/PortalHeader";
import { usePortal } from "../portal/PortalLayout";
import {
  borderWidth,
  colors,
  fontFamily,
  opacity,
  radius,
  shadow,
  size,
  space,
} from "../theme/tokens";
import { Icon, type IconName } from "./icons";
import { studentTexts, type ModuleKey } from "./student-texts";

const items: readonly { key: ModuleKey; icon: IconName }[] = [
  { key: "profile", icon: "user" },
  { key: "attendance", icon: "attend" },
  { key: "exams", icon: "exams" },
  { key: "announcements", icon: "bell" },
];

/**
 * The menu that opens from ☰ beside the institute's name, after the supervisor's design file:
 * the student's card, then the modules. Each opens in the bottom sheet.
 */
export function StudentMenu({
  open,
  onClose,
  onChoose,
}: {
  open: boolean;
  onClose: () => void;
  onChoose: (module: ModuleKey) => void;
}) {
  const { session } = usePortal();
  const insets = useSafeAreaInsets();
  const name = session.name ?? interfaceName(session.role);
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={styles.backdrop}
        onPress={onClose}
        accessibilityLabel={studentTexts.menu.open}
        testID="student-menu-backdrop"
      />
      <View
        style={[styles.panel, { top: insets.top + space.xxl + space.lg }]}
        testID="student-menu"
        role="menu"
      >
        <View style={styles.card}>
          <View style={styles.avatar}>
            <AppText style={styles.avatarText}>{name.charAt(0)}</AppText>
          </View>
          <View style={styles.flex}>
            <AppText variant="label" numberOfLines={1}>
              {name}
            </AppText>
            <AppText variant="caption" tone="muted">
              {interfaceName(session.role)}
            </AppText>
          </View>
        </View>
        {items.map((item, index) => (
          <Pressable
            key={item.key}
            role="menuitem"
            testID={`menu-${item.key}`}
            onPress={() => {
              onClose();
              onChoose(item.key);
            }}
            style={({ pressed }) => [
              styles.item,
              index === 1 && styles.separated,
              pressed && styles.pressed,
            ]}
          >
            <Icon name={item.icon} color={colors.textMuted} />
            <AppText style={styles.flex}>{studentTexts.modules[item.key].title}</AppText>
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}

/** The ☰ button beside the institute's name in the student's header. */
export function MenuButton({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={studentTexts.menu.open}
      testID="student-menu-button"
      onPress={onPress}
      hitSlop={space.sm}
      style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}
    >
      <Icon name="menu" color={colors.onPrimary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: opacity.pressed },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.text, opacity: opacity.backdrop },
  panel: {
    position: "absolute",
    right: space.md,
    left: space.md,
    maxWidth: 360,
    alignSelf: "flex-end",
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    paddingBottom: space.sm,
    overflow: "hidden",
    boxShadow: shadow.md,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    backgroundColor: colors.warningSurface,
    borderBottomWidth: borderWidth.thin,
    borderBottomColor: colors.border,
  },
  avatar: {
    width: size.headerLogo,
    height: size.headerLogo,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: colors.onPrimary, fontFamily: fontFamily.bold },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  separated: { borderTopWidth: borderWidth.thin, borderTopColor: colors.border },
  menuButton: { padding: space.xs, borderRadius: radius.md },
});
