// Images imported as modules (Metro resolves them, with their @2x and @3x variants, to an image
// source). Expo's ambient types declare style sheets only.
declare module "*.png" {
  import type { ImageSourcePropType } from "react-native";
  const source: ImageSourcePropType;
  export default source;
}

declare module "*.jpg" {
  import type { ImageSourcePropType } from "react-native";
  const source: ImageSourcePropType;
  export default source;
}
