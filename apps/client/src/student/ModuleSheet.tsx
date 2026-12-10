import { StyleSheet, View } from "react-native";

import { roleNames } from "../auth/roles";
import { AppText, BottomSheet } from "../components";
import { usePortal } from "../portal/PortalLayout";
import { borderWidth, colors, space } from "../theme/tokens";
import { EmptyRow } from "./EmptyRow";
import { studentTexts, type ModuleKey } from "./student-texts";

/**
 * A module of the student portal in the bottom sheet. The profile shows what the session holds;
 * every other module has no data in the system yet, so it says «لا توجد بيانات» (article 33)
 * until its specification is approved and built.
 */
export function ModuleSheet({
  module,
  onClose,
}: {
  module: ModuleKey | null;
  onClose: () => void;
}) {
  const { session } = usePortal();
  return (
    <BottomSheet
      visible={module !== null}
      onClose={onClose}
      title={module === null ? "" : studentTexts.modules[module].title}
    >
      {module === "profile" ? (
        <View style={styles.list} testID="student-profile">
          <AppText variant="heading">{studentTexts.profile.academic}</AppText>
          {session.name === undefined ? null : (
            <Field label={studentTexts.profile.name} value={session.name} />
          )}
          <Field label={studentTexts.profile.interface} value={roleNames[session.role]} />
          <Field
            label={studentTexts.profile.roles}
            value={session.roles.map((role) => roleNames[role]).join("، ")}
          />
        </View>
      ) : module === null ? null : (
        <EmptyRow />
      )}
    </BottomSheet>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <AppText tone="muted">{label}</AppText>
      <AppText variant="label">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  field: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: borderWidth.thin,
    borderBottomColor: colors.border,
  },
});
