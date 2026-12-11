import assert from "node:assert/strict";
import { describe, it } from "node:test";

import * as design from "../src/index.ts";
import {
  breakpoints,
  colors,
  fontFamily,
  fontSize,
  lineHeight,
  radius,
  borderWidth,
  focusRing,
  motion,
  opacity,
  shadow,
  size,
  space,
} from "../src/index.ts";
import type { DesignTokens } from "../src/index.ts";
import { contrastRatio, deltaE, hexToHsl, hexToLab, hslToHex, mix } from "./color.ts";

/** «عقد الرموز» in the T01-03 task card, copied literally. */
const contract = {
  colors: [
    "primary",
    "onPrimary",
    "primarySurface",
    "accent",
    "onAccent",
    "background",
    "surface",
    "text",
    "textMuted",
    "border",
    "borderStrong",
    "focus",
    "success",
    "successSurface",
    "warning",
    "warningSurface",
    "danger",
    "dangerSurface",
    "info",
    "infoSurface",
    "ornament",
  ],
  fontFamily: ["regular", "medium", "bold"],
  fontSize: ["xs", "sm", "md", "lg", "xl", "xxl"],
  lineHeight: ["xs", "sm", "md", "lg", "xl", "xxl"],
  space: ["xs", "sm", "md", "lg", "xl", "xxl"],
  radius: ["sm", "md", "lg", "xl", "full"],
  shadow: ["none", "sm", "md", "lg"],
  breakpoints: ["tablet", "desktop"],
  // Added by T01-07: the interim values formerly in apps/client/src/theme/interim.ts.
  borderWidth: ["thin"],
  focusRing: ["width", "offset"],
  opacity: ["pressed", "disabled", "backdrop", "ornament"],
  // Added by T01-10: the approved sign-in design (D-024).
  // T01-12 added headerLogo and sideNav to size: the portal shell.
  size: ["icon", "headerLogo", "logo", "sideNav", "brandPanel", "form"],
  motion: ["enterDuration"],
} as const;

// Compile-time check: the exported values together have the DesignTokens shape.
const all: DesignTokens = {
  colors,
  fontFamily,
  fontSize,
  lineHeight,
  space,
  radius,
  shadow,
  breakpoints,
  borderWidth,
  focusRing,
  opacity,
  size,
  motion,
};

const sorted = (values: readonly string[]): string[] => [...values].sort();

describe("token contract", () => {
  it("exports exactly the contract groups at runtime", () => {
    assert.deepEqual(sorted(Object.keys(design)), sorted(Object.keys(contract)));
  });

  for (const [group, names] of Object.entries(contract)) {
    it(`${group} has exactly the contract names`, () => {
      assert.deepEqual(sorted(Object.keys(all[group as keyof DesignTokens])), sorted(names));
    });
  }

  it("fontFamily maps to the Tajawal family names", () => {
    assert.deepEqual(
      { ...fontFamily },
      { regular: "Tajawal-Regular", medium: "Tajawal-Medium", bold: "Tajawal-Bold" },
    );
  });

  it("every colour is an uppercase #RRGGBB value", () => {
    for (const [name, value] of Object.entries(colors)) {
      assert.match(value, /^#[0-9A-F]{6}$/, name);
    }
  });

  for (const group of [
    "fontSize",
    "lineHeight",
    "space",
    "radius",
    "breakpoints",
    "borderWidth",
    "size",
    "motion",
  ] as const) {
    it(`${group} values are positive integers in ascending order`, () => {
      const values = Object.values(all[group] as Readonly<Record<string, number>>);
      for (const value of values) {
        assert.ok(Number.isInteger(value) && value > 0, `${group}: ${String(value)}`);
      }
      assert.deepEqual(
        values,
        [...values].sort((a, b) => a - b),
      );
    });
  }

  it("every line height is at least 1.5 times its font size", () => {
    for (const name of contract.fontSize) {
      assert.ok(lineHeight[name] >= fontSize[name] * 1.5, name);
    }
  });

  it("shadow values are boxShadow strings", () => {
    assert.equal(shadow.none, "none");
    for (const value of [shadow.sm, shadow.md, shadow.lg]) {
      assert.match(value, /^0px \d+px \d+px 0px rgba\(\d+, \d+, \d+, 0\.\d+\)$/);
    }
  });

  it("keeps the values that moved from the client's interim file (T01-07)", () => {
    assert.deepEqual({ ...borderWidth }, { thin: 1 });
    assert.deepEqual({ ...focusRing }, { width: 2, offset: 2 });
    assert.deepEqual(
      { pressed: opacity.pressed, disabled: opacity.disabled, backdrop: opacity.backdrop },
      { pressed: 0.85, disabled: 0.5, backdrop: 0.4 },
    );
  });

  it("opacity values are between 0 and 1", () => {
    for (const [name, value] of Object.entries(opacity)) {
      assert.ok(value > 0 && value < 1, name);
    }
  });

  it("token groups are frozen", () => {
    for (const group of Object.values(all)) {
      assert.ok(Object.isFrozen(group));
    }
  });
});

describe("identity colours (constitution, article 17; D-009)", () => {
  it("keeps the three approved values unchanged", () => {
    assert.equal(colors.primary, "#4F5D2F");
    assert.equal(colors.accent, "#C49A2C");
    assert.equal(colors.background, "#F7F3E8");
  });
});

describe("derived colours follow their documented rule", () => {
  const olive = hexToHsl(colors.primary);
  const mustard = hexToHsl(colors.accent);
  const ivory = hexToHsl(colors.background);
  const statusSurface = (status: string): string => hslToHex(hexToHsl(status).h, ivory.s, 0.88);
  const rules: Record<string, string> = {
    onPrimary: colors.background,
    primarySurface: mix(colors.primary, "#FFFFFF", 0.88),
    ornament: mix(colors.accent, colors.background, 0.5),
    onAccent: colors.text,
    surface: mix(colors.background, "#FFFFFF", 0.5),
    text: mix(colors.primary, "#000000", 0.5),
    textMuted: mix(colors.text, colors.background, 0.3),
    border: mix(colors.primary, colors.background, 0.75),
    borderStrong: mix(colors.primary, colors.background, 0.3),
    focus: colors.primary,
    success: hslToHex(130, olive.s, olive.l),
    warning: hslToHex(mustard.h, mustard.s, olive.l),
    danger: hslToHex(5, mustard.s, 0.35),
    info: hslToHex(210, olive.s, olive.l),
    successSurface: statusSurface(colors.success),
    warningSurface: statusSurface(colors.warning),
    dangerSurface: statusSurface(colors.danger),
    infoSurface: statusSurface(colors.info),
  };

  for (const [name, expected] of Object.entries(rules)) {
    it(name, () => {
      assert.equal(colors[name as keyof typeof colors], expected);
    });
  }
});

describe("contrast (constitution, article 23)", () => {
  // Every text colour paired with each background it is meant to be used on. WCAG AA: 4.5:1.
  const textPairs: readonly (readonly [keyof typeof colors, keyof typeof colors])[] = [
    ["text", "background"],
    ["text", "surface"],
    ["textMuted", "background"],
    ["textMuted", "surface"],
    ["primary", "background"],
    ["primary", "surface"],
    ["onPrimary", "primary"],
    ["text", "primarySurface"],
    ["textMuted", "primarySurface"],
    ["primary", "primarySurface"],
    ["onAccent", "accent"],
    ["success", "successSurface"],
    ["success", "background"],
    ["success", "surface"],
    ["warning", "warningSurface"],
    ["warning", "background"],
    ["warning", "surface"],
    ["danger", "dangerSurface"],
    ["danger", "background"],
    ["danger", "surface"],
    ["info", "infoSurface"],
    ["info", "background"],
    ["info", "surface"],
    ["text", "successSurface"],
    ["text", "warningSurface"],
    ["text", "dangerSurface"],
    ["text", "infoSurface"],
  ];

  for (const [foreground, background] of textPairs) {
    it(`${foreground} on ${background} is at least 4.5:1`, () => {
      const ratio = contrastRatio(colors[foreground], colors[background]);
      assert.ok(ratio >= 4.5, `${ratio.toFixed(2)}:1`);
    });
  }

  // Focus ring and input borders are non-text indicators (WCAG 1.4.11): 3:1 against the
  // surfaces they sit on.
  for (const indicator of ["focus", "borderStrong"] as const) {
    for (const background of ["background", "surface"] as const) {
      it(`${indicator} on ${background} is at least 3:1`, () => {
        const ratio = contrastRatio(colors[indicator], colors[background]);
        assert.ok(ratio >= 3, `${ratio.toFixed(2)}:1`);
      });
    }
  }

  it("onPrimary on primary covered by the ornament is at least 4.5:1", () => {
    // The Kufic pattern is drawn over the olive at opacity.ornament, so text over the pattern
    // sits on this blend: the worst case for text on the identity panel.
    const covered = mix(colors.primary, colors.ornament, opacity.ornament);
    const ratio = contrastRatio(colors.onPrimary, covered);
    assert.ok(ratio >= 4.5, `${ratio.toFixed(2)}:1`);
  });

  it("primarySurface is visibly distinct from surface (ΔE ≥ 5)", () => {
    const difference = deltaE(colors.primarySurface, colors.surface);
    assert.ok(difference >= 5, `ΔE = ${difference.toFixed(1)}`);
  });

  it("accent is not a text colour on the background (below 4.5:1)", () => {
    assert.ok(contrastRatio(colors.accent, colors.background) < 4.5);
  });
});

describe("status colours are recognisable (constitution, article 17)", () => {
  it("danger reads as red and stands apart from text", () => {
    const [, redness] = hexToLab(colors.danger);
    assert.ok(redness >= 30, `CIELAB a* = ${redness.toFixed(1)}`);
    const difference = deltaE(colors.danger, colors.text);
    assert.ok(difference >= 20, `ΔE = ${difference.toFixed(1)}`);
  });

  const surfaces = ["successSurface", "warningSurface", "dangerSurface", "infoSurface"] as const;

  for (const surface of surfaces) {
    it(`${surface} is visibly distinct from background (ΔE ≥ 5)`, () => {
      const difference = deltaE(colors[surface], colors.background);
      assert.ok(difference >= 5, `ΔE = ${difference.toFixed(1)}`);
    });
  }

  for (const [index, first] of surfaces.entries()) {
    for (const second of surfaces.slice(index + 1)) {
      it(`${first} and ${second} are visibly distinct (ΔE ≥ 5)`, () => {
        const difference = deltaE(colors[first], colors[second]);
        assert.ok(difference >= 5, `ΔE = ${difference.toFixed(1)}`);
      });
    }
  }
});
