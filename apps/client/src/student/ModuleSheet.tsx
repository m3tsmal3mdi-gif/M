import { StyleSheet, View } from "react-native";

import { BottomSheet, Button } from "../components";
import { ProfileDetails } from "../portal/ProfileDetails";
import { space } from "../theme/tokens";
import { EmptyRow } from "./EmptyRow";
import { studentTexts, type ModuleKey } from "./student-texts";

/**
 * A module of the student's menu in the bottom sheet. The profile shows what the session holds,
 * and sign-out is there (not in the header); every other module has no data in the system yet,
 * so it says «لا توجد بيانات» (article 33) until its specification is approved and built.
 */
export function ModuleSheet({
  module,
  onClose,
  onSignOut,
  signingOut,
}: {
  module: ModuleKey | null;
  onClose: () => void;
  onSignOut: () => void;
  signingOut: boolean;
}) {
  return (
    <BottomSheet
      visible={module !== null}
      onClose={onClose}
      title={module === null ? "" : studentTexts.modules[module].title}
    >
      {module === "profile" ? (
        <View style={styles.profile}>
          <ProfileDetails testID="student-profile" />
          <Button
            label={studentTexts.menu.signOut}
            variant="secondary"
            busy={signingOut}
            testID="student-sign-out"
            onPress={onSignOut}
          />
        </View>
      ) : module === null ? null : (
        <EmptyRow />
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  profile: { gap: space.lg },
});
