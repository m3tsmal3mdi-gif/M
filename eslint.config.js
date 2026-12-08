import { createConfig } from "@almanarah/config/eslint";
import { defineConfig } from "eslint/config";

export default defineConfig(createConfig({ tsconfigRootDir: import.meta.dirname }), {
  // packages/design: node:test's describe() and it() return promises that the runner itself awaits.
  files: ["packages/design/test/**/*.ts"],
  rules: {
    "@typescript-eslint/no-floating-promises": "off",
  },
});
