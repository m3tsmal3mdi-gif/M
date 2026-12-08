import { Redirect } from "expo-router";
import { useState } from "react";

import { AppText, Button, Screen } from "../components";
import { NetworkError } from "./api";
import { roleNames, type Role } from "./roles";
import { useSession } from "./session";

/**
 * The page after sign-in: the interface's name and the sign-out button only. Its content comes
 * with the modules of later phases.
 */
export function PortalScreen({ role }: { role: Role }) {
  const { state, signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const title = `واجهة ${roleNames[role]}`;

  if (state.status === "checking") {
    return <Screen title={title} status="loading" stateMessage="جارٍ التحقق من الجلسة." />;
  }
  if (state.status === "signed-out") return <Redirect href="/" />;
  // The address names another interface than the session's: show the session's own.
  if (state.session.role !== role) return <Redirect href={`/portal/${state.session.role}`} />;

  return (
    <Screen title={title}>
      {failure === null ? null : (
        <AppText tone="danger" role="alert">
          {failure}
        </AppText>
      )}
      <Button
        label="تسجيل الخروج"
        variant="secondary"
        busy={busy}
        onPress={() => {
          setBusy(true);
          setFailure(null);
          signOut()
            .catch((error: unknown) => {
              setFailure(
                error instanceof NetworkError
                  ? "تعذر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة."
                  : "تعذر تسجيل الخروج. حاول مرة أخرى.",
              );
            })
            .finally(() => {
              setBusy(false);
            });
        }}
      />
    </Screen>
  );
}
