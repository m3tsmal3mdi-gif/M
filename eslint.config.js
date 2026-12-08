import { createConfig } from "@almanarah/config/eslint";

export default [
  ...createConfig({ tsconfigRootDir: import.meta.dirname }),
  {
    // apps/api (NestJS): T01-02.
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
    files: ["apps/api/test/**/*.ts"],
    rules: {
      // node:test registers suites and tests synchronously; their returned promises are
      // awaited by the runner itself.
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
];
