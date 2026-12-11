import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { SessionProvider } from "../auth/session";
import { fontSources } from "../theme/fonts";
import { colors } from "../theme/tokens";

/**
 * Root of the single navigation system (expo-router, article 27), shared by web, iOS and Android.
 * Right-to-left layout is forced natively by the expo-localization plugin in app.json and on the
 * web by `dir="rtl"` in public/index.html (article 19).
 */
export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(fontSources);

  // Render nothing until Tajawal is ready, so text never flashes in a fallback font. If loading
  // fails, continue with the system font rather than blocking the application.
  if (!fontsLoaded && fontError === null) return null;

  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style="dark" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
          }}
        />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
