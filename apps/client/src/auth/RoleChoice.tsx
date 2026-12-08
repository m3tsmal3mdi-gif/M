import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText } from "../components";
import { borderWidth, focusRing, opacity } from "../theme/interim";
import { colors, fontFamily, radius, space } from "../theme/tokens";
import { roleNames, roles, type Role } from "./roles";

export interface RoleChoiceProps {
  value: Role | null;
  onChange: (role: Role) => void;
  disabled?: boolean;
}

/**
 * The four interfaces of the sign-in screen, as a single-choice group (D-008). The choice is
 * shown by a mark and a thicker border, and announced as "checked", never by colour alone
 * (article 23).
 */
export function RoleChoice({ value, onChange, disabled = false }: RoleChoiceProps) {
  return (
    <View role="radiogroup" aria-label="الواجهة" testID="role-choice" style={styles.group}>
      {roles.map((role) => (
        <RoleOption
          key={role}
          role={role}
          selected={value === role}
          disabled={disabled}
          onSelect={() => {
            onChange(role);
          }}
        />
      ))}
    </View>
  );
}

interface RoleOptionProps {
  role: Role;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}

function RoleOption({ role, selected, disabled, onSelect }: RoleOptionProps) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={roleNames[role]}
      disabled={disabled}
      onPress={onSelect}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={() => {
        setFocused(false);
      }}
      testID={`role-${role}`}
      style={[
        styles.option,
        selected && styles.selected,
        focused && styles.focused,
        disabled && styles.disabled,
      ]}
    >
      <View style={[styles.mark, selected && styles.markSelected]} aria-hidden>
        {selected ? <View style={styles.dot} /> : null}
      </View>
      <AppText style={[styles.label, selected && styles.selectedLabel]}>{roleNames[role]}</AppText>
    </Pressable>
  );
}

const MARK_SIZE = space.lg;
const DOT_SIZE = space.sm;

const styles = StyleSheet.create({
  group: { gap: space.sm },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: space.xxl,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
    borderWidth: borderWidth.thin,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.primary, borderWidth: borderWidth.thin * 2 },
  label: { fontFamily: fontFamily.medium },
  selectedLabel: { color: colors.primary },
  focused: {
    outlineColor: colors.focus,
    outlineStyle: "solid",
    outlineWidth: focusRing.width,
    outlineOffset: focusRing.offset,
  },
  disabled: { opacity: opacity.disabled },
  mark: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    borderRadius: radius.full,
    borderWidth: borderWidth.thin * 2,
    borderColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  markSelected: { borderColor: colors.primary },
  dot: {
    width: DOT_SIZE,
    height: DOT_SIZE,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
  },
});
