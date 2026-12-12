import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import googleMark from "../../assets/sign-in/google.png";
import {
  AppText,
  Button,
  StatePanel,
  TextField,
  defaultStateTitles,
  type ScreenStatus,
} from "../components";
import { useDeviceClass } from "../theme/layout";
import { colors, fontFamily, fontSize, lineHeight, radius, space } from "../theme/tokens";
import { isDemoAvailable, startDemo } from "../demo/demo";
import { ApiError, NetworkError } from "./api";
import { isGoogleConfigured, useGoogleIdToken } from "./google";
import { RoleChoice } from "./RoleChoice";
import { isRole, type Role } from "./roles";
import { useSession } from "./session";
import { SignInLayout } from "./SignInLayout";
import { signInTexts } from "./sign-in-texts";

const texts = signInTexts;

interface Outcome {
  status: Exclude<ScreenStatus, "ready" | "empty" | "success">;
  title?: string;
  message: string;
}

/**
 * Sign-in: the user picks one of the four interfaces, then signs in with Google (D-008, D-010).
 * The student interface also offers email and password and a link to registration (D-027).
 * The server decides whether the account holds the chosen role. Laid out after the approved
 * design (D-024); every text is in sign-in-texts.ts.
 */
export function SignInScreen() {
  const { state, signIn, signInWithPassword, recheck } = useSession();
  const router = useRouter();
  const deviceClass = useDeviceClass();
  // `/?role=teacher` opens with that interface chosen: switching interfaces from the portal
  // signs out and comes here (D-013, T01-12). It is only a preselection; the server decides.
  const { role: requested } = useLocalSearchParams<{ role?: string }>();
  const [role, setRole] = useState<Role | null>(isRole(requested) ? requested : null);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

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

  const submitPassword = async () => {
    if (email.trim() === "" || password === "") {
      setHint(texts.password.missing);
      return;
    }
    setBusy(true);
    try {
      const session = await signInWithPassword(email.trim(), password, "student");
      router.replace(`/portal/${session.role}`);
    } catch (error) {
      setOutcome(outcomeOf(error));
    } finally {
      setBusy(false);
    }
  };

  let content;
  if (state.status === "checking") {
    content = (
      <StatePanel
        status="loading"
        title={defaultStateTitles.loading}
        message={texts.states.checkingSession}
        action={undefined}
      />
    );
  } else if (state.status === "failed") {
    // The API answered the session check with something that is not a session (T01-12).
    content = (
      <StatePanel
        status="error"
        title={texts.states.failedTitle}
        message={texts.states.unexpected}
        action={{ label: texts.states.retry, onPress: recheck }}
      />
    );
  } else if (outcome !== null) {
    content = (
      <StatePanel
        status={outcome.status}
        title={outcome.title ?? defaultStateTitles[outcome.status]}
        message={outcome.message}
        action={{
          label: outcome.status === "forbidden" ? texts.states.chooseAnother : texts.states.retry,
          onPress: () => {
            setOutcome(null);
          },
        }}
      />
    );
  } else {
    content = (
      <>
        <View style={styles.section}>
          <AppText variant="label" style={styles.legend}>
            {texts.roles.legend}
          </AppText>
          <RoleChoice
            value={role}
            disabled={busy}
            columns={deviceClass === "phone" ? 2 : 4}
            onChange={(chosen) => {
              setRole(chosen);
              setHint(null);
            }}
          />
        </View>
        {role === "student" ? (
          <View style={styles.section}>
            <TextField
              label={texts.password.email}
              placeholder={texts.password.emailPlaceholder}
              value={email}
              onChangeText={setEmail}
              inputMode="email"
              autoCapitalize="none"
              autoComplete="email"
              disabled={busy}
              testID="sign-in-email"
            />
            <TextField
              label={texts.password.password}
              placeholder={texts.password.passwordPlaceholder}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="current-password"
              disabled={busy}
              testID="sign-in-password"
            />
            <Button
              label={texts.password.submit}
              busy={busy}
              testID="sign-in-password-submit"
              onPress={() => {
                void submitPassword();
              }}
            />
            <AppText tone="muted" style={styles.center} aria-hidden>
              {texts.password.or}
            </AppText>
          </View>
        ) : null}
        {hint === null ? null : (
          <AppText tone="danger" role="alert" style={styles.center}>
            {hint}
          </AppText>
        )}
        {isGoogleConfigured ? (
          <GoogleSignInButton
            busy={busy}
            onPress={async (request) => {
              if (role === null) {
                setHint(texts.roles.chooseFirst);
                return;
              }
              setBusy(true);
              try {
                const result = await request();
                if (result.type === "success") await handleIdToken(result.idToken, role);
                else if (result.type === "error") {
                  setOutcome({ status: "error", message: texts.states.googleFailed });
                }
              } finally {
                setBusy(false);
              }
            }}
          />
        ) : (
          <View style={styles.section}>
            <Button
              label={texts.google.label}
              icon={googleMark}
              variant="secondary"
              onPress={() => undefined}
              disabled
            />
            <AppText tone="muted" style={styles.center}>
              {texts.google.notConfigured}
            </AppText>
          </View>
        )}
        {role === "student" ? (
          <View style={styles.signup}>
            <AppText tone="muted">{texts.password.noAccount}</AppText>
            <Button
              label={texts.password.register}
              variant="secondary"
              testID="register-link"
              onPress={() => {
                router.push("/register");
              }}
            />
          </View>
        ) : null}
        <DemoEntry
          role={role}
          onStart={(chosen) => {
            startDemo(chosen);
            recheck();
          }}
          onNeedRole={() => {
            setHint(texts.roles.chooseFirst);
          }}
        />
        <DevPreviewLink />
      </>
    );
  }

  return (
    <SignInLayout>
      <CardHeader />
      {content}
    </SignInLayout>
  );
}

function CardHeader() {
  return (
    <View style={styles.header}>
      <AppText variant="heading" style={styles.cardHeading}>
        {texts.card.heading}
      </AppText>
      <View style={styles.rule} aria-hidden />
      <AppText tone="muted" style={styles.center}>
        {texts.card.subheading}
      </AppText>
    </View>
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
      label={texts.google.label}
      icon={googleMark}
      variant="secondary"
      busy={busy}
      disabled={!google.ready}
      testID="google-sign-in"
      onPress={() => {
        void onPress(google.request);
      }}
    />
  );
}

/**
 * The preview's demo mode (demo/demo.ts): opens the chosen interface with made-up data, without
 * signing in. Absent from production builds.
 */
function DemoEntry({
  role,
  onStart,
  onNeedRole,
}: {
  role: Role | null;
  onStart: (role: Role) => void;
  onNeedRole: () => void;
}) {
  if (!isDemoAvailable) return null;
  return (
    <View style={styles.section}>
      <Button
        label={texts.demo.label}
        variant="secondary"
        testID="demo-entry"
        onPress={() => {
          if (role === null) onNeedRole();
          else onStart(role);
        }}
      />
      <AppText tone="muted" style={styles.center}>
        {texts.demo.note}
      </AppText>
    </View>
  );
}

/** The component preview page stays reachable in development, as before T01-05. */
function DevPreviewLink() {
  const router = useRouter();
  if (!__DEV__ && process.env.EXPO_PUBLIC_DEV_PREVIEW !== "1") return null;
  return (
    <Button
      label={texts.devPreview}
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
    return { status: "offline", message: texts.states.offline };
  }
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return { status: "forbidden", title: texts.states.forbiddenTitle, message: error.message };
    }
    return { status: "error", title: texts.states.failedTitle, message: error.message };
  }
  return { status: "error", title: texts.states.failedTitle, message: texts.states.unexpected };
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  header: { alignItems: "center", gap: space.sm },
  cardHeading: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.xl,
    lineHeight: lineHeight.xl,
    textAlign: "center",
  },
  rule: {
    width: space.xxl,
    height: space.xs,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  legend: { fontFamily: fontFamily.bold, textAlign: "center" },
  center: { textAlign: "center" },
  signup: { alignItems: "center", gap: space.sm },
});
