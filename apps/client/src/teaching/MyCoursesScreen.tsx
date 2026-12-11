import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { NetworkError } from "../auth/api";
import { useSession } from "../auth/session";
import { AppText } from "../components";
import { PortalPage as Screen } from "../portal/PortalPage";
import { borderWidth, colors, fontFamily, radius, shadow, space } from "../theme/tokens";
import { fetchMyCourses, type MyCourse } from "./teaching-api";
import { teachingTexts } from "./teaching-texts";

const t = teachingTexts.mine;

type State =
  | { status: "loading" }
  | { status: "offline" | "error" }
  | { status: "ready"; courses: MyCourse[] };

/** The subjects assigned to the signed-in teacher (P04-02, D-030), in the plan's order. */
export function MyCoursesScreen() {
  const { request } = useSession();
  const [state, setState] = useState<State>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    fetchMyCourses(request).then(
      (courses) => {
        if (active) setState({ status: "ready", courses });
      },
      (error: unknown) => {
        if (active) setState({ status: error instanceof NetworkError ? "offline" : "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [request, attempt]);

  if (state.status === "loading") {
    return <Screen title={t.title} status="loading" stateMessage={t.loading} />;
  }
  if (state.status !== "ready") {
    return (
      <Screen
        title={t.title}
        status={state.status}
        stateMessage={state.status === "offline" ? teachingTexts.offline : teachingTexts.loadFailed}
        stateAction={{
          label: teachingTexts.retry,
          onPress: () => {
            setState({ status: "loading" });
            setAttempt((value) => value + 1);
          },
        }}
      />
    );
  }
  if (state.courses.length === 0) {
    return (
      <Screen
        title={t.title}
        status="empty"
        stateTitle={t.emptyTitle}
        stateMessage={t.emptyMessage}
      />
    );
  }
  return (
    <Screen title={t.title}>
      <AppText variant="caption" tone="muted">
        {t.count(state.courses.length)}
      </AppText>
      <View style={styles.list} role="list">
        {state.courses.map((course) => (
          <View key={course.offeringId} style={styles.card} role="listitem">
            <AppText style={styles.subject}>{course.subjectName}</AppText>
            <AppText variant="caption" tone="muted">
              {[course.stageName, course.yearName, course.termName].join(" · ")}
            </AppText>
          </View>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
  card: {
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: shadow.sm,
  },
  subject: { fontFamily: fontFamily.bold },
});
