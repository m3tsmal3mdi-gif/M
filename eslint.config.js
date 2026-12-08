import { createConfig } from "@almanarah/config/eslint";
import { defineConfig } from "eslint/config";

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
