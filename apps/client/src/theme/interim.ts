/**
 * Visual values the token contract does not cover yet. Accepted by the phase manager as interim
 * values on condition that they live here, in one place, under clear names; they are to move to
 * @almanarah/design in a later task. Components must not write these numbers themselves.
 */
export const borderWidth = {
  /** Borders of fields, buttons and sections. */
  thin: 1,
} as const;

export const focusRing = {
  /** Width of the keyboard focus outline. */
  width: 2,
  /** Gap between a button and its focus outline. */
  offset: 2,
} as const;

export const opacity = {
  /** Feedback while a button is being pressed. */
  pressed: 0.85,
  /** Disabled or busy controls (the state is also announced, not shown by opacity alone). */
  disabled: 0.5,
  /** Dimmed backdrop behind the bottom sheet (drawn in colors.text). */
  backdrop: 0.4,
} as const;
