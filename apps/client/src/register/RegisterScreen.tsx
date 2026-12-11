import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import googleMark from "../../assets/sign-in/google.png";
import { ApiError, NetworkError, apiRequest } from "../auth/api";
import { isGoogleConfigured, useGoogleIdToken } from "../auth/google";
import { SignInLayout } from "../auth/SignInLayout";
import { AppText, Button, StatePanel, TextField } from "../components";
import {
  borderWidth,
  colors,
  fontFamily,
  fontSize,
  lineHeight,
  radius,
  space,
} from "../theme/tokens";
import { countries, DEFAULT_DIAL_COUNTRY } from "./countries";
import { CountrySheet } from "./CountrySheet";
import { type FieldErrors, internationalPhone, type RegisterForm, validate } from "./form";
import { registerTexts as t } from "./register-texts";

type Method = { kind: "google"; idToken: string; email: string | null } | { kind: "password" };

const emptyForm: RegisterForm = {
  fullName: "",
  birthDate: "",
  gender: null,
  nationality: null,
  dial: countries.find((country) => country.code === DEFAULT_DIAL_COUNTRY)?.dial ?? "+966",
  phone: "",
  email: "",
  password: "",
};

/**
 * A student creates their own account (P03-03, D-027), after the supervisor's design
 * (docs/design/register-reference/): Google or email and password, then their data (D-029). The
 * account then waits for the owner's acceptance (D-028), so registering signs no one in.
 */
export function RegisterScreen() {
  const router = useRouter();
  const [method, setMethod] = useState<Method | null>(null);
  const [form, setForm] = useState<RegisterForm>(emptyForm);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [picking, setPicking] = useState<"nationality" | "dial" | null>(null);

  const set = <K extends keyof RegisterForm>(key: K, value: RegisterForm[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  const restart = () => {
    setMethod(null);
    setForm(emptyForm);
    setErrors({});
    setFailure(null);
    setDone(false);
  };

  const submit = async () => {
    if (method === null) return;
    const found = validate(form, method.kind === "password");
    setErrors(found);
    setFailure(null);
    if (Object.keys(found).length > 0) return;
    const details = {
      fullName: form.fullName.trim(),
      birthDate: form.birthDate.trim(),
      gender: form.gender,
      nationality: form.nationality,
      phone: internationalPhone(form.dial, form.phone),
    };
    setBusy(true);
    try {
      await (method.kind === "google"
        ? apiRequest("/v1/registration/google", {
            method: "POST",
            body: { ...details, idToken: method.idToken },
          })
        : apiRequest("/v1/registration/password", {
            method: "POST",
            body: { ...details, email: form.email.trim(), password: form.password },
          }));
      setDone(true);
    } catch (error) {
      setFailure(
        error instanceof NetworkError
          ? t.errors.offline
          : error instanceof ApiError
            ? error.message
            : t.errors.unexpected,
      );
    } finally {
      setBusy(false);
    }
  };

  const signInLink = (
    <View style={styles.footer}>
      <AppText tone="muted">{t.haveAccount}</AppText>
      <Pressable
        role="link"
        testID="register-sign-in"
        onPress={() => {
          router.replace("/?role=student");
        }}
      >
        <AppText style={styles.link}>{t.signIn}</AppText>
      </Pressable>
    </View>
  );

  return (
    <SignInLayout>
      <View style={styles.header}>
        <AppText variant="heading" style={styles.heading}>
          {t.title}
        </AppText>
        <View style={styles.rule} aria-hidden />
        {done ? null : (
          <AppText tone="muted" style={styles.center}>
            {t.intro}
          </AppText>
        )}
      </View>

      {done ? (
        <>
          <StatePanel
            status="success"
            title={t.done.title}
            message={t.done.message}
            action={{
              label: t.signIn,
              onPress: () => {
                router.replace("/?role=student");
              },
            }}
          />
          <Button label={t.done.restart} variant="secondary" onPress={restart} />
        </>
      ) : method === null ? (
        <>
          {isGoogleConfigured ? (
            <GoogleButton
              onIdToken={(idToken) => {
                const profile = readGoogleProfile(idToken);
                setMethod({ kind: "google", idToken, email: profile.email });
                set("fullName", profile.name ?? "");
              }}
              onFailure={() => {
                setFailure(t.errors.googleFailed);
              }}
            />
          ) : null}
          {isGoogleConfigured ? (
            <AppText tone="muted" style={styles.center}>
              {t.methods.or}
            </AppText>
          ) : null}
          <Button
            label={t.methods.email}
            testID="register-email"
            onPress={() => {
              setFailure(null);
              setMethod({ kind: "password" });
            }}
          />
          {failure === null ? null : (
            <AppText tone="danger" role="alert" style={styles.center}>
              {failure}
            </AppText>
          )}
          {signInLink}
        </>
      ) : (
        <View style={styles.form}>
          <Button label={t.methods.change} variant="secondary" onPress={restart} />
          {method.kind === "google" && method.email !== null ? (
            <View style={styles.fromGoogle}>
              <AppText variant="caption" tone="muted">
                {t.methods.fromGoogle}
              </AppText>
              <AppText selectable>{method.email}</AppText>
            </View>
          ) : null}
          <TextField
            label={t.fields.fullName}
            placeholder={t.fields.fullNamePlaceholder}
            value={form.fullName}
            onChangeText={(value) => {
              set("fullName", value);
            }}
            error={errors.fullName}
            testID="register-full-name"
          />
          {method.kind === "password" ? (
            <>
              <TextField
                label={t.fields.email}
                placeholder={t.fields.emailPlaceholder}
                value={form.email}
                onChangeText={(value) => {
                  set("email", value);
                }}
                inputMode="email"
                autoCapitalize="none"
                error={errors.email}
                testID="register-email-field"
              />
              <TextField
                label={t.fields.password}
                hint={t.fields.passwordHint}
                value={form.password}
                onChangeText={(value) => {
                  set("password", value);
                }}
                secureTextEntry
                autoCapitalize="none"
                error={errors.password}
                testID="register-password"
              />
            </>
          ) : null}
          <TextField
            label={t.fields.birthDate}
            hint={t.fields.birthDateHint}
            placeholder="2005-03-14"
            value={form.birthDate}
            onChangeText={(value) => {
              set("birthDate", value);
            }}
            inputMode="numeric"
            error={errors.birthDate}
            testID="register-birth-date"
          />
          <View style={styles.group} role="radiogroup" aria-label={t.fields.gender}>
            <AppText variant="label">{t.fields.gender}</AppText>
            <View style={styles.choices}>
              {(["male", "female"] as const).map((gender) => (
                <Pressable
                  key={gender}
                  role="radio"
                  aria-checked={form.gender === gender}
                  testID={`register-gender-${gender}`}
                  onPress={() => {
                    set("gender", gender);
                  }}
                  style={[styles.choice, form.gender === gender && styles.choiceOn]}
                >
                  <AppText style={form.gender === gender ? styles.choiceOnText : undefined}>
                    {t.fields[gender]}
                  </AppText>
                </Pressable>
              ))}
            </View>
            {errors.gender === undefined ? null : (
              <AppText tone="danger" variant="caption">
                {errors.gender}
              </AppText>
            )}
          </View>
          <View style={styles.group}>
            <AppText variant="label">{t.fields.nationality}</AppText>
            <Pressable
              role="button"
              testID="register-nationality"
              onPress={() => {
                setPicking("nationality");
              }}
              style={[styles.select, errors.nationality !== undefined && styles.invalid]}
            >
              <AppText tone={form.nationality === null ? "muted" : "default"}>
                {form.nationality ?? t.fields.chooseNationality}
              </AppText>
            </Pressable>
            {errors.nationality === undefined ? null : (
              <AppText tone="danger" variant="caption">
                {errors.nationality}
              </AppText>
            )}
          </View>
          <TextField
            label={t.fields.phone}
            placeholder={t.fields.phonePlaceholder}
            value={form.phone}
            onChangeText={(value) => {
              set("phone", value);
            }}
            inputMode="tel"
            error={errors.phone}
            testID="register-phone"
            adornment={
              <Pressable
                role="button"
                accessibilityLabel={`${t.fields.dialTitle} ${form.dial}`}
                testID="register-dial"
                onPress={() => {
                  setPicking("dial");
                }}
                style={styles.dial}
              >
                <AppText style={styles.ltr}>{form.dial}</AppText>
              </Pressable>
            }
          />
          {failure === null ? null : (
            <AppText tone="danger" role="alert" style={styles.center}>
              {failure}
            </AppText>
          )}
          <Button
            label={t.submit}
            busy={busy}
            onPress={() => void submit()}
            testID="register-submit"
          />
          {signInLink}
        </View>
      )}

      <CountrySheet
        visible={picking !== null}
        title={picking === "dial" ? t.fields.dialTitle : t.fields.nationality}
        showDial={picking === "dial"}
        onClose={() => {
          setPicking(null);
        }}
        onPick={(country) => {
          if (picking === "dial") set("dial", country.dial);
          else set("nationality", country.name);
          setPicking(null);
        }}
      />
    </SignInLayout>
  );
}

/** Rendered only when Google is configured, because the Google hook needs a client id. */
function GoogleButton({
  onIdToken,
  onFailure,
}: {
  onIdToken: (idToken: string) => void;
  onFailure: () => void;
}) {
  const google = useGoogleIdToken();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      label={t.methods.google}
      icon={googleMark}
      variant="secondary"
      busy={busy}
      disabled={!google.ready}
      testID="register-google"
      onPress={() => {
        setBusy(true);
        void google
          .request()
          .then((result) => {
            if (result.type === "success") onIdToken(result.idToken);
            else if (result.type === "error") onFailure();
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    />
  );
}

/**
 * The name and email in a Google ID token, only to show them in the form. The server verifies
 * the token itself; nothing here is trusted.
 */
export function readGoogleProfile(idToken: string): { name: string | null; email: string | null } {
  try {
    const payload = idToken.split(".")[1] ?? "";
    const json = decodeURIComponent(
      Array.from(atob(payload.replace(/-/g, "+").replace(/_/g, "/")))
        .map((character) => `%${character.charCodeAt(0).toString(16).padStart(2, "0")}`)
        .join(""),
    );
    const claims = JSON.parse(json) as { name?: unknown; email?: unknown };
    return {
      name: typeof claims.name === "string" ? claims.name : null,
      email: typeof claims.email === "string" ? claims.email : null,
    };
  } catch {
    return { name: null, email: null };
  }
}

const styles = StyleSheet.create({
  center: { textAlign: "center" },
  header: { alignItems: "center", gap: space.sm },
  heading: {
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
  form: { gap: space.md },
  fromGoogle: {
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySurface,
  },
  group: { gap: space.xs },
  choices: { flexDirection: "row", gap: space.sm },
  choice: {
    flex: 1,
    alignItems: "center",
    paddingVertical: space.sm + space.xs,
    borderRadius: radius.lg,
    borderWidth: borderWidth.thin,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  choiceOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  choiceOnText: { color: colors.onPrimary },
  select: {
    paddingVertical: space.sm + space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: borderWidth.thin,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  invalid: { borderColor: colors.danger },
  // A calling code reads left to right inside the Arabic layout: «+966», not «966+».
  ltr: { writingDirection: "ltr" },
  dial: {
    justifyContent: "center",
    paddingVertical: space.sm + space.xs,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    borderWidth: borderWidth.thin,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  footer: { flexDirection: "row", justifyContent: "center", gap: space.xs },
  link: { color: colors.primary, fontFamily: fontFamily.bold },
});
