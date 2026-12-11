import { DATE_PATTERN, PASSWORD_MIN_LENGTH } from "./rules";
import { registerTexts } from "./register-texts";

export interface RegisterForm {
  fullName: string;
  birthDate: string;
  gender: "male" | "female" | null;
  nationality: string | null;
  dial: string;
  phone: string;
  email: string;
  password: string;
}

export type FieldErrors = Partial<Record<keyof RegisterForm, string>>;

/** The calendar date typed, if it is a real day between 1900 and today. */
export function isBirthDate(text: string, today = new Date()): boolean {
  if (!DATE_PATTERN.test(text)) return false;
  const date = new Date(`${text}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === text &&
    date.getUTCFullYear() >= 1900 &&
    date.getTime() <= today.getTime()
  );
}

/** The phone number in international form: the calling code, then the digits without a leading 0. */
export function internationalPhone(dial: string, local: string): string {
  return `${dial}${local.replace(/\D/g, "").replace(/^0+/, "")}`;
}

/**
 * Checks the form before sending it, so the student sees every mistake at once. The server checks
 * everything again (article 38).
 */
export function validate(form: RegisterForm, withPassword: boolean): FieldErrors {
  const errors: FieldErrors = {};
  const e = registerTexts.errors;
  if (form.fullName.trim().length < 2) errors.fullName = e.fullName;
  if (!isBirthDate(form.birthDate.trim())) errors.birthDate = e.birthDate;
  if (form.gender === null) errors.gender = e.gender;
  if (form.nationality === null) errors.nationality = e.nationality;
  if (!/^\+[1-9]\d{7,14}$/.test(internationalPhone(form.dial, form.phone))) errors.phone = e.phone;
  if (withPassword) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = e.email;
    if (form.password.length < PASSWORD_MIN_LENGTH) errors.password = e.password;
  }
  return errors;
}
