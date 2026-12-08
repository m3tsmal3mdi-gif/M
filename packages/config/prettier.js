/**
 * Shared Prettier configuration. Consumers reference it with
 * `"prettier": "@almanarah/config/prettier"` in their package.json.
 * Line endings and indentation match the repository's .editorconfig.
 *
 * @type {import("prettier").Config}
 */
const config = {
  endOfLine: "lf",
  printWidth: 100,
  tabWidth: 2,
  useTabs: false,
  semi: true,
  singleQuote: false,
  trailingComma: "all",
};

export default config;
