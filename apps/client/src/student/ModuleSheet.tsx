import { BottomSheet } from "../components";
import { ProfileDetails } from "../portal/ProfileDetails";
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
  return (
    <BottomSheet
      visible={module !== null}
      onClose={onClose}
      title={module === null ? "" : studentTexts.modules[module].title}
    >
      {module === "profile" ? (
        <ProfileDetails testID="student-profile" />
      ) : module === null ? null : (
        <EmptyRow />
      )}
    </BottomSheet>
  );
}
