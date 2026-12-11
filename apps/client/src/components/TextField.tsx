import { type ReactNode, useId, useState } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";

import {
  borderWidth,
  colors,
  focusRing,
  fontFamily,
  fontSize,
  lineHeight,
  opacity,
  radius,
  space,
} from "../theme/tokens";
import { AppText } from "./AppText";

type PassThroughProps = Pick<
  TextInputProps,
  "autoComplete" | "inputMode" | "secureTextEntry" | "maxLength" | "autoCapitalize" | "onBlur"
>;

export interface TextFieldProps extends PassThroughProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  /** Guidance shown under the field while there is no error. */
  hint?: string;
  /** Error message. It is shown as text, so the error is never signalled by colour alone. */
  error?: string;
  placeholder?: string;
  disabled?: boolean;
  testID?: string;
  /** A control beside the input, such as a phone number's calling code, under the same label. */
  adornment?: ReactNode;
}

/** The only text input of the client: a visible label, an optional hint, and an error message. */
export function TextField({
  label,
  value,
  onChangeText,
  hint,
  error,
  placeholder,
  disabled = false,
  testID,
  onBlur,
  adornment,
  ...inputProps
}: TextFieldProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const messageId = `${id}-message`;
  const [focused, setFocused] = useState(false);
  const message = error ?? hint;
  const invalid = error !== undefined;

  const input = (
    <TextInput
      {...inputProps}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      editable={!disabled}
      accessibilityLabel={label}
      accessibilityHint={message}
      accessibilityState={{ disabled }}
      aria-labelledby={labelId}
      aria-describedby={message === undefined ? undefined : messageId}
      aria-invalid={invalid}
      aria-disabled={disabled}
      testID={testID}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={[
        styles.input,
        focused && styles.focused,
        invalid && styles.invalid,
        disabled && styles.disabled,
        adornment !== undefined && styles.grow,
      ]}
    />
  );

  return (
    <View style={styles.container}>
      <AppText variant="label" nativeID={labelId}>
        {label}
      </AppText>
      {adornment === undefined ? (
        input
      ) : (
        <View style={styles.row}>
          {input}
          {adornment}
        </View>
      )}
      {message === undefined ? null : (
        <AppText
          variant="caption"
          tone={invalid ? "danger" : "muted"}
          nativeID={messageId}
          role={invalid ? "alert" : undefined}
        >
          {message}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.xs },
  row: { flexDirection: "row", gap: space.sm },
  grow: { flex: 1 },
  input: {
    minHeight: space.xxl,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: borderWidth.thin,
    borderColor: colors.borderStrong,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fontFamily.regular,
    fontSize: fontSize.md,
    lineHeight: lineHeight.md,
    writingDirection: "rtl",
  },
  focused: {
    borderColor: colors.focus,
    outlineColor: colors.focus,
    outlineStyle: "solid",
    outlineWidth: focusRing.width,
    outlineOffset: 0,
  },
  invalid: { borderColor: colors.danger },
  disabled: { opacity: opacity.disabled },
});
