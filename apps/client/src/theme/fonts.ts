import { Tajawal_400Regular } from "@expo-google-fonts/tajawal/400Regular";
import { Tajawal_500Medium } from "@expo-google-fonts/tajawal/500Medium";
import { Tajawal_700Bold } from "@expo-google-fonts/tajawal/700Bold";

import { fontFamily } from "./tokens";

/**
 * Tajawal (article 18) in the three weights of the token contract, registered under the
 * contract's family names so that `fontFamily.regular` etc. resolve on web, iOS and Android.
 * Source: @expo-google-fonts/tajawal (SIL Open Font License 1.1).
 */
export const fontSources = {
  [fontFamily.regular]: Tajawal_400Regular,
  [fontFamily.medium]: Tajawal_500Medium,
  [fontFamily.bold]: Tajawal_700Bold,
};
