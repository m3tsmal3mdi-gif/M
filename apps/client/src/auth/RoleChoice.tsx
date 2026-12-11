import { useState } from "react";
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from "react-native";

import checkIcon from "../../assets/sign-in/check.png";
import ownerIcon from "../../assets/sign-in/role-owner.png";
import studentIcon from "../../assets/sign-in/role-student.png";
import supervisorIcon from "../../assets/sign-in/role-supervisor.png";
import teacherIcon from "../../assets/sign-in/role-teacher.png";
import { AppText } from "../components";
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
import { roleNames, roles, type Role } from "./roles";
import { signInTexts } from "./sign-in-texts";

/** Icons of the approved design (D-024), drawn in one colour and tinted with the tokens. */
const roleIcons: Record<Role, ImageSourcePropType> = {
  owner: ownerIcon,
  supervisor: supervisorIcon,
  teacher: teacherIcon,
  student: studentIcon,
};

export interface RoleChoiceProps {
  value: Role | null;
  onChange: (role: Role) => void;
  disabled?: boolean;
  /** Four in a row where there is room; two rows of two on phones, as in the approved design. */
  columns?: 2 | 4;
}

/**
 * The four interfaces of the sign-in screen, as a single-choice group (D-008). The choice is
 * shown by a check mark, a thicker border and a filled icon, and announced as "checked", never by
 * colour alone (article 23).
 */
export function RoleChoice({ value, onChange, disabled = false, columns = 4 }: RoleChoiceProps) {
  return (
    <View
      role="radiogroup"
      aria-label={signInTexts.roles.groupLabel}
      testID="role-choice"
      style={styles.group}
    >
      {roles.map((role) => (
        <RoleOption
          key={role}
          role={role}
          selected={value === role}
          disabled={disabled}
          columns={columns}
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
  columns: 2 | 4;
  onSelect: () => void;
}

function RoleOption({ role, selected, disabled, columns, onSelect }: RoleOptionProps) {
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
        columns === 4 ? styles.quarter : styles.half,
        selected && styles.selected,
        focused && styles.focused,
        disabled && styles.disabled,
      ]}
    >
      <View style={[styles.iconBox, selected && styles.iconBoxSelected]} aria-hidden>
        <Image
          source={roleIcons[role]}
          style={[styles.icon, { tintColor: selected ? colors.onPrimary : colors.primary }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
      </View>
      <AppText style={[styles.label, selected && styles.selectedLabel]}>{roleNames[role]}</AppText>
      {selected ? (
        <View style={styles.check} aria-hidden testID={`role-${role}-check`}>
          <Image
            source={checkIcon}
            style={styles.checkIcon}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
        </View>
      ) : null}
    </Pressable>
  );
}

const ICON_BOX = space.xl;
const CHECK_ICON = space.md - space.xs;

const styles = StyleSheet.create({
  group: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  option: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    minHeight: space.xxl * 2,
    paddingHorizontal: space.xs,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    borderWidth: borderWidth.thin,
    borderColor: colors.borderStrong,
    backgroundColor: colors.background,
  },
  // Basis below a quarter (or a half) so the gaps fit; flexGrow shares out the rest.
  quarter: { flexBasis: "22%" },
  half: { flexBasis: "45%" },
  selected: {
    borderColor: colors.primary,
    borderWidth: borderWidth.thin * 2,
    backgroundColor: colors.primarySurface,
  },
  iconBox: {
    width: ICON_BOX,
    height: ICON_BOX,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySurface,
  },
  iconBoxSelected: { backgroundColor: colors.primary },
  icon: { width: size.icon, height: size.icon },
  label: {
    fontFamily: fontFamily.medium,
    fontSize: fontSize.sm,
    lineHeight: lineHeight.sm,
    color: colors.textMuted,
    textAlign: "center",
  },
  selectedLabel: { fontFamily: fontFamily.bold, color: colors.primary },
  focused: {
    outlineColor: colors.focus,
    outlineStyle: "solid",
    outlineWidth: focusRing.width,
    outlineOffset: focusRing.offset,
  },
  disabled: { opacity: opacity.disabled },
  check: {
    position: "absolute",
    top: space.xs,
    left: space.xs,
    width: size.icon,
    height: size.icon,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  checkIcon: { width: CHECK_ICON, height: CHECK_ICON, tintColor: colors.onPrimary },
});
