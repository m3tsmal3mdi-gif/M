import { useRouter } from "expo-router";

import { Screen } from "../components";

export default function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen
      title="معهد المنارة لتخريج الدعاة"
      status="empty"
      stateTitle="الصفحة غير موجودة"
      stateAction={{
        label: "العودة إلى البداية",
        onPress: () => {
          router.replace("/");
        },
      }}
    />
  );
}
