import { Redirect, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { AppText, Button, Screen, type ScreenStatus } from "../components";
import { space } from "../theme/tokens";
import { ApiError, NetworkError } from "./api";
import { isGoogleConfigured, useGoogleIdToken } from "./google";
import { RoleChoice } from "./RoleChoice";
import type { Role } from "./roles";
import { useSession } from "./session";

const title = "معهد المنارة لتخريج الدعاة";
const googleLabel = "الدخول بحساب Google";

interface Outcome {
  status: Exclude<ScreenStatus, "ready" | "empty" | "success">;
  title?: string;
  message: string;
}

/**
 * Sign-in: the user picks one of the four interfaces, then signs in with Google (D-008, D-010).
 * The server decides whether the account holds the chosen role.
 */
export function SignInScreen() {
  const { state, signIn } = useSession();
  const router = useRouter();
  const [role, setRole] = useState<Role | null>(null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  if (state.status === "checking") {
    return <Screen title={title} status="loading" stateMessage="جارٍ التحقق من الجلسة." />;
  }
  if (state.status === "signed-in") {
    return <Redirect href={`/portal/${state.session.role}`} />;
  }

  const handleIdToken = async (idToken: string, chosen: Role) => {
    try {
      const session = await signIn(idToken, chosen);
      router.replace(`/portal/${session.role}`);
    } catch (error) {
      setOutcome(outcomeOf(error));
    }
  };

  if (outcome !== null) {
    return (
      <Screen
        title={title}
        status={outcome.status}
        stateTitle={outcome.title}
        stateMessage={outcome.message}
        stateAction={{
          label: outcome.status === "forbidden" ? "اختيار واجهة أخرى" : "المحاولة مرة أخرى",
          onPress: () => {
            setOutcome(null);
          },
        }}
      />
    );
  }

  return (
    <Screen title={title}>
      <View style={styles.section}>
        <AppText variant="heading">اختر واجهتك</AppText>
        <AppText tone="muted">اختر الواجهة التي تدخل إليها، ثم سجّل الدخول بحساب Google.</AppText>
        <RoleChoice
          value={role}
          disabled={busy}
          onChange={(chosen) => {
            setRole(chosen);
            setHint(null);
          }}
        />
      </View>
      {hint === null ? null : (
        <AppText tone="danger" role="alert">
          {hint}
        </AppText>
      )}
      {isGoogleConfigured ? (
        <GoogleSignInButton
          busy={busy}
          onPress={async (request) => {
            if (role === null) {
              setHint("اختر الواجهة أولاً.");
              return;
            }
            setBusy(true);
            try {
              const result = await request();
              if (result.type === "success") await handleIdToken(result.idToken, role);
              else if (result.type === "error") {
                setOutcome({
                  status: "error",
                  message: "لم يكتمل الدخول بحساب Google. حاول مرة أخرى.",
                });
              }
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : (
        <View style={styles.section}>
          <Button label={googleLabel} onPress={() => undefined} disabled />
          <AppText tone="muted">
            الدخول بحساب Google غير مهيأ بعد في هذه النسخة. تواصل مع إدارة المعهد.
          </AppText>
        </View>
      )}
      <DevPreviewLink />
    </Screen>
  );
}

type GoogleRequest = ReturnType<typeof useGoogleIdToken>["request"];

/** Rendered only when Google is configured, because the Google hook needs a client id. */
function GoogleSignInButton({
  busy,
  onPress,
}: {
  busy: boolean;
  onPress: (request: GoogleRequest) => Promise<void>;
}) {
  const google = useGoogleIdToken();
  return (
    <Button
      label={googleLabel}
      busy={busy}
      disabled={!google.ready}
      testID="google-sign-in"
      onPress={() => {
        void onPress(google.request);
      }}
    />
  );
}

/** The component preview page stays reachable in development, as before T01-05. */
function DevPreviewLink() {
  const router = useRouter();
  if (!__DEV__ && process.env.EXPO_PUBLIC_DEV_PREVIEW !== "1") return null;
  return (
    <Button
      label="صفحة معاينة المكونات (للتطوير)"
      variant="secondary"
      onPress={() => {
        router.push("/dev/components");
      }}
    />
  );
}

/** Turns a failed sign-in into the screen state that tells the user what to do next. */
export function outcomeOf(error: unknown): Outcome {
  if (error instanceof NetworkError) {
    return {
      status: "offline",
      message: "تعذر الوصول إلى الخادم. تحقق من الاتصال ثم أعد المحاولة.",
    };
  }
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return { status: "forbidden", title: "لا يمكن الدخول بهذه الواجهة", message: error.message };
    }
    return { status: "error", title: "تعذر الدخول", message: error.message };
  }
  return {
    status: "error",
    title: "تعذر الدخول",
    message: "حدث خطأ غير متوقع. حاول مرة أخرى لاحقاً.",
  };
}

const styles = StyleSheet.create({
  section: { gap: space.md },
});
