// Safe-area insets come from native code; the library ships a mock for tests.
jest.mock("react-native-safe-area-context", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mock = require("react-native-safe-area-context/jest/mock") as { default: unknown };
  return mock.default;
});
