import { useRouter } from "expo-router";

import { Button, Screen } from "../components";

/**
 * Entry screen of the shell. Functional screens are out of scope for T01-04 (the sign-in screen
 * comes in T01-05), so it shows the institute's name only. In development it also links to the
 * component preview page.
 */
export default function HomeScreen() {
  const router = useRouter();
  return (
    <Screen title="معهد المنارة لتخريج الدعاة">
      {__DEV__ || process.env.EXPO_PUBLIC_DEV_PREVIEW === "1" ? (
        <Button
          label="صفحة معاينة المكونات (للتطوير)"
          variant="secondary"
          onPress={() => {
            router.push("/dev/components");
          }}
        />
      ) : null}
    </Screen>
  );
}
