import NotFoundScreen from "../+not-found";

// The component preview is for development only (T01-04, item 8): it is available under
// `expo start` and in a web export made with EXPO_PUBLIC_DEV_PREVIEW=1
// (`pnpm build:web:dev-preview`). Both values are inlined at build time. The condition is written
// here in full, not imported, because Metro folds constants per module: in a production export it
// becomes `false` in this file, the `require` is dropped, and the preview module is not bundled.
const Preview =
  __DEV__ || process.env.EXPO_PUBLIC_DEV_PREVIEW === "1"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require("../../dev/ComponentsPreview") as typeof import("../../dev/ComponentsPreview"))
        .ComponentsPreview
    : null;

export default function ComponentsPreviewRoute() {
  return Preview === null ? <NotFoundScreen /> : <Preview />;
}
