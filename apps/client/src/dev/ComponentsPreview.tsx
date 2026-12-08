import { useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import {
  AppText,
  BottomSheet,
  Button,
  Screen,
  TextField,
  defaultStateTitles,
  screenStatuses,
  type ScreenStatus,
} from "../components";
import { useDeviceClass, type DeviceClass } from "../theme/layout";
import { colors, radius, space } from "../theme/tokens";
import { borderWidth } from "../theme/interim";

/**
 * Development-only page that shows every base component and its states (T01-04, item 8).
 * All texts are labelled as samples so they are never mistaken for real data (article 25).
 */
export function ComponentsPreview() {
  const deviceClass = useDeviceClass();
  const [status, setStatus] = useState<ScreenStatus>("ready");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sample, setSample] = useState("");

  const backToPreview = {
    label: "العودة إلى المعاينة",
    onPress: () => {
      setStatus("ready");
    },
  };

  return (
    <Screen
      title="معاينة المكونات"
      status={status}
      stateMessage="هذه حالة تجريبية من صفحة المعاينة."
      stateAction={status === "loading" ? undefined : backToPreview}
    >
      <View style={styles.badge} testID="dev-badge">
        <AppText variant="label" style={styles.badgeText}>
          للتطوير
        </AppText>
      </View>
      <AppText tone="muted">
        صفحة للتطوير فقط، لا تظهر في نسخة الإنتاج. النصوص كلها أمثلة. مقاس العرض الحالي:{" "}
        {deviceLabels[deviceClass]}.
      </AppText>

      <View style={styles.grid}>
        <Section title="النص" deviceClass={deviceClass}>
          <AppText variant="title">عنوان الصفحة</AppText>
          <AppText variant="heading">عنوان قسم</AppText>
          <AppText>نص أساسي للفقرات.</AppText>
          <AppText variant="label">تسمية حقل</AppText>
          <AppText variant="caption" tone="muted">
            نص ثانوي صغير
          </AppText>
        </Section>

        <Section title="الأزرار" deviceClass={deviceClass}>
          <Button label="إجراء رئيسي" onPress={noop} />
          <Button label="إجراء ثانوي" variant="secondary" onPress={noop} />
          <Button label="زر معطّل" onPress={noop} disabled />
          <Button label="جارٍ التنفيذ" onPress={noop} busy />
        </Section>

        <Section title="حقل الإدخال" deviceClass={deviceClass}>
          <TextField
            label="حقل تجريبي"
            value={sample}
            onChangeText={setSample}
            hint="نص إرشادي تجريبي."
          />
          <TextField label="حقل فيه خطأ" value="" onChangeText={noop} error="رسالة خطأ تجريبية." />
          <TextField label="حقل معطّل" value="" onChangeText={noop} disabled />
        </Section>

        <Section title="حالات غلاف الشاشة" deviceClass={deviceClass}>
          <AppText tone="muted">يعرض كل زر الصفحة نفسها في إحدى حالات المادة 29.</AppText>
          {screenStatuses
            .filter((value) => value !== "ready")
            .map((value) => (
              <Button
                key={value}
                label={defaultStateTitles[value]}
                variant="secondary"
                onPress={() => {
                  setStatus(value);
                  if (value === "loading") {
                    // The loading state offers no action, so the preview returns by itself.
                    setTimeout(() => {
                      setStatus("ready");
                    }, 2000);
                  }
                }}
              />
            ))}
        </Section>

        <Section title="النافذة السفلية" deviceClass={deviceClass}>
          <Button
            label="فتح النافذة"
            onPress={() => {
              setSheetOpen(true);
            }}
          />
        </Section>
      </View>

      <BottomSheet
        visible={sheetOpen}
        title="نافذة تجريبية"
        onClose={() => {
          setSheetOpen(false);
        }}
      >
        <AppText>
          محتوى قصير لعملية سريعة. تظهر من أسفل الشاشة في الهاتف، وفي وسطها في الجهاز اللوحي
          والكمبيوتر.
        </AppText>
      </BottomSheet>
    </Screen>
  );
}

function noop() {
  // Sample buttons have no action.
}

const deviceLabels: Record<DeviceClass, string> = {
  phone: "هاتف",
  tablet: "جهاز لوحي",
  desktop: "كمبيوتر",
};

function Section({
  title,
  deviceClass,
  children,
}: {
  title: string;
  deviceClass: DeviceClass;
  children: ReactNode;
}) {
  return (
    <View style={[styles.cell, cellByDevice[deviceClass]]}>
      <View style={styles.section}>
        <AppText variant="heading">{title}</AppText>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  badgeText: { color: colors.onAccent },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -space.sm },
  cell: { padding: space.sm },
  section: {
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});

// One column on phones, two on tablets, three on desktops (article 30).
const cellByDevice = StyleSheet.create<Record<DeviceClass, object>>({
  phone: { width: "100%" },
  tablet: { width: "50%" },
  desktop: { width: "33.333%" },
});
