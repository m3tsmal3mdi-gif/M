import { StyleSheet, View } from "react-native";

import { roleNames } from "../auth/roles";
import { AppText } from "../components";
import { studentTexts } from "../student/student-texts";
import { borderWidth, colors, space } from "../theme/tokens";
import { usePortal } from "./PortalLayout";

/**
 * The profile of every interface: what the session holds, the name from Google, the interface
 * signed in to and the user's roles. Nothing else is in the system yet (article 33).
 */
export function ProfileDetails({ testID }: { testID?: string }) {
  const { session } = usePortal();
  return (
    <View style={styles.list} testID={testID}>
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
