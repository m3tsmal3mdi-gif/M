import { useEffect, type ReactNode } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";

import { useDeviceClass, type DeviceClass } from "../theme/layout";
import { breakpoints, colors, radius, space } from "../theme/tokens";
import { AppText, type AppTextTone } from "./AppText";
import { Button } from "./Button";

/** The seven screen states of article 29. */
export const screenStatuses = [
  "ready",
  "loading",
  "empty",
  "error",
  "success",
  "offline",
  "forbidden",
] as const;
export type ScreenStatus = (typeof screenStatuses)[number];

/**
 * Default headings, worded after the state names of article 29. Each screen should pass its own
 * `stateMessage` telling the user what to do next (article 24).
 */
export const defaultStateTitles: Record<Exclude<ScreenStatus, "ready">, string> = {
  loading: "جارٍ التحميل",
  empty: "لا توجد بيانات",
  error: "حدث خطأ",
  success: "تمت العملية بنجاح",
  offline: "لا يوجد اتصال",
  forbidden: "لا تملك صلاحية الوصول",
};

const stateTones: Record<Exclude<ScreenStatus, "ready">, AppTextTone> = {
  loading: "default",
  empty: "muted",
  error: "danger",
  success: "success",
  offline: "warning",
  forbidden: "danger",
};

export interface ScreenAction {
  label: string;
  onPress: () => void;
}

export interface ScreenProps {
  /** Screen title: tells the user where they are (article 24). */
  title: string;
  status?: ScreenStatus;
  /** Overrides the default heading of a non-ready state. */
  stateTitle?: string;
  /** Short guidance for a non-ready state. */
  stateMessage?: string;
  /** Next step offered in a non-ready state, such as retrying. */
  stateAction?: ScreenAction;
  /** Content of the ready state. */
  children?: ReactNode;
  /**
   * The device edges whose safe-area insets this screen pads. All of them by default; a screen
   * inside the portal shell leaves to the shell the edges its header and navigation cover.
   */
  edges?: readonly Edge[];
}

const allEdges: readonly Edge[] = ["top", "bottom", "left", "right"];

/**
 * The only screen wrapper. It owns the title, the adaptive page width (article 30) and the seven
 * states (article 29), so every screen handles them the same way.
 */
export function Screen({
  title,
  status = "ready",
  stateTitle,
  stateMessage,
  stateAction,
  children,
  edges = allEdges,
}: ScreenProps) {
  const deviceClass = useDeviceClass();
  useWebPageBackground();
  return (
    <SafeAreaView style={styles.safeArea} edges={edges}>
      <ScrollView
        testID="screen-scroll"
        style={styles.scrollView}
        contentContainerStyle={[styles.scroll, scrollByDevice[deviceClass]]}
      >
        <View style={[styles.page, pageByDevice[deviceClass]]}>
          <AppText variant="title">{title}</AppText>
          {status === "ready" ? (
            children
          ) : (
            <StatePanel
              status={status}
              title={stateTitle ?? defaultStateTitles[status]}
              message={stateMessage}
              action={stateAction}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/**
 * On the web the screen is drawn inside the page's own html and body, which are white by default.
 * Safari on iPad can still move the page itself (rubber-band scrolling, the toolbar collapsing),
 * and then whatever lies outside the app's root shows through, white, below the last card.
 * Painting html and body in the background colour keeps the background continuous to the end.
 * The colour comes from the tokens, so public/index.html does not repeat it (article 22).
 */
export function useWebPageBackground() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    document.documentElement.style.backgroundColor = colors.background;
    document.body.style.backgroundColor = colors.background;
  }, []);
}

export interface StatePanelProps {
  status: Exclude<ScreenStatus, "ready">;
  title: string;
  message: string | undefined;
  action: ScreenAction | undefined;
}

/**
 * A non-ready state of article 29. Rendered by `Screen`, and by screens with their own layout,
 * such as sign-in, so that the states look and are announced the same everywhere.
 */
export function StatePanel({ status, title, message, action }: StatePanelProps) {
  const urgent = status === "error" || status === "offline" || status === "forbidden";
  return (
    <View
      testID={`screen-state-${status}`}
      role={urgent ? "alert" : "status"}
      aria-live={urgent ? "assertive" : "polite"}
      aria-busy={status === "loading"}
      style={styles.panel}
    >
      {status === "loading" ? (
        <ActivityIndicator
          size="large"
          color={colors.primary}
          // Decorative: the state heading already says it is loading.
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
      ) : null}
      <AppText variant="heading" tone={stateTones[status]} style={styles.center}>
        {title}
      </AppText>
      {message === undefined ? null : (
        <AppText tone="muted" style={styles.center}>
          {message}
        </AppText>
      )}
      {action === undefined || status === "loading" ? null : (
        <Button label={action.label} onPress={action.onPress} variant="secondary" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  // The scroll view paints the background itself too, so it never depends on what lies behind it.
  scrollView: { flex: 1, backgroundColor: colors.background },
  scroll: { flexGrow: 1 },
  page: { width: "100%", alignSelf: "center", gap: space.lg },
  panel: {
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.xxl,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
  },
  center: { textAlign: "center" },
});

// Phones use the full width with compact margins; tablets get wider margins; desktops keep the
// content in a centred column so lines stay readable instead of stretching (article 30).
const scrollByDevice = StyleSheet.create<Record<DeviceClass, object>>({
  phone: { paddingHorizontal: space.md, paddingVertical: space.lg },
  tablet: { paddingHorizontal: space.xl, paddingVertical: space.xl },
  desktop: { paddingHorizontal: space.xxl, paddingVertical: space.xxl },
});

const pageByDevice = StyleSheet.create<Record<DeviceClass, object>>({
  phone: {},
  tablet: {},
  desktop: { maxWidth: breakpoints.desktop },
});
