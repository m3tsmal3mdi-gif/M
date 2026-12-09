import { createRequire } from "node:module";
import { join } from "node:path";

import { createConfig } from "@almanarah/config/eslint";
import { defineConfig } from "eslint/config";

// apps/client: eslint-plugin-react-hooks is a dependency of the client workspace, so it is
// resolved from there rather than added to the root package.json.
const reactHooks = createRequire(join(import.meta.dirname, "apps/client/package.json"))(
  "eslint-plugin-react-hooks",
);

export default defineConfig(
  createConfig({ tsconfigRootDir: import.meta.dirname }),
  {
    // packages/design: node:test's describe() and it() return promises that the runner itself awaits.
    files: ["packages/design/test/**/*.ts"],
    rules: {
      "@typescript-eslint/no-floating-promises": "off",
    },
  },
  {
    // preview/functions: Cloudflare Pages Functions run on the Workers runtime (web globals).
    files: ["preview/functions/**/*.js"],
    languageOptions: {
      globals: {
        fetch: "readonly",
        Headers: "readonly",
        Request: "readonly",
        Response: "readonly",
        URL: "readonly",
      },
    },
  },
  {
    // apps/api (NestJS).
    files: ["apps/api/**/*.ts"],
    rules: {
      // Nest modules are decorated classes with no members by design.
      "@typescript-eslint/no-extraneous-class": ["error", { allowWithDecorator: true }],
      // Nest declares option and DTO shapes as classes (NestApplicationContextOptions,
      // ValidationError, OpenAPI response classes) that are meant to be filled with plain objects.
      "@typescript-eslint/no-unsafe-class-instance-assignment": "off",
    },
  },
  {
    // apps/client (Expo, React): the rules of hooks (T01-07).
    files: ["apps/client/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
  },
  {
    // apps/api tests: node:test registers suites and tests synchronously; their returned
    // promises are awaited by the runner itself.
    files: ["apps/api/test/**/*.ts"],
    rules: {
      "@typescript-eslint/no-floating-promises": [
        "error",
        {
          allowForKnownSafeCalls: [
            { from: "package", package: "node:test", name: ["describe", "it"] },
          ],
        },
      ],
    },
  },
);
