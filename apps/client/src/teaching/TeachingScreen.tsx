import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ApiError, NetworkError } from "../auth/api";
import { useSession } from "../auth/session";
import { AppText, BottomSheet, Button, StatePanel } from "../components";
import { subjectsById, usePlan, type Plan } from "../plan/plan";
import { PortalPage as Screen } from "../portal/PortalPage";
import { borderWidth, colors, fontFamily, radius, shadow, space } from "../theme/tokens";
import {
  assignTeacher,
  fetchTeachingOverview,
  teacherLabel,
  type Teacher,
  type TeachingOverview,
  unassignTeacher,
} from "./teaching-api";
import { teachingTexts as t } from "./teaching-texts";

type OverviewState =
  | { status: "loading" }
  | { status: "offline" | "error" }
  | { status: "ready"; overview: TeachingOverview };

/** One subject offered in a term, with where it sits in the plan. */
interface OfferingRow {
  offeringId: string;
  subject: string;
  place: string;
}

/**
 * Assigning teachers to the subjects offered in each term (P04-02, D-030), for the owner and the
 * supervisor; the portal shell refuses it to the other interfaces, and the server checks every
 * call. Subjects and terms come from the plan entered in the system (article 33).
 */
export function TeachingScreen() {
  const { request } = useSession();
  const { state: planState, reload: reloadPlan } = usePlan();
  const [overview, setOverview] = useState<OverviewState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [picking, setPicking] = useState<OfferingRow | null>(null);

  useEffect(() => {
    let active = true;
    fetchTeachingOverview(request).then(
      (answer) => {
        if (active) setOverview({ status: "ready", overview: answer });
      },
      (error: unknown) => {
        if (active) setOverview({ status: error instanceof NetworkError ? "offline" : "error" });
      },
    );
    return () => {
      active = false;
    };
  }, [request, attempt]);

  const reload = useCallback(() => {
    setAttempt((value) => value + 1);
  }, []);
  const retry = () => {
    setOverview({ status: "loading" });
    reload();
    reloadPlan();
  };

  const rows = useMemo(() => {
    if (planState.status !== "ready") return [];
    const all = offeringsOf(planState.plan);
    // A supervisor sees only the offerings of their scope (D-031); the server checks it too.
    const allowed = overview.status === "ready" ? overview.overview.offeringIds : null;
    if (allowed === null) return all;
    const ids = new Set(allowed);
    return all.filter((row) => ids.has(row.offeringId));
  }, [planState, overview]);

  if (planState.status === "loading" || overview.status === "loading") {
    return <Screen title={t.title} status="loading" stateMessage={t.loading} />;
  }
  if (planState.status !== "ready" || overview.status !== "ready") {
    const offline = planState.status === "offline" || overview.status === "offline";
    return (
      <Screen
        title={t.title}
        status={offline ? "offline" : "error"}
        stateMessage={offline ? t.offline : t.loadFailed}
        stateAction={{ label: t.retry, onPress: retry }}
      />
    );
  }

  const teachersById = new Map(
    overview.overview.teachers.map((teacher) => [teacher.userId, teacher]),
  );
  const assignedTo = (offeringId: string) =>
    overview.overview.assignments
      .filter((assignment) => assignment.offeringId === offeringId)
      .map((assignment) => teachersById.get(assignment.teacherId))
      .filter((teacher): teacher is Teacher => teacher !== undefined);

  const act = (work: Promise<unknown>, done: string) => {
    setNotice(null);
    setFailure(null);
    work.then(
      () => {
        setNotice(done);
        reload();
      },
      (error: unknown) => {
        setFailure(describeFailure(error));
        reload();
      },
    );
  };

  return (
    <Screen title={t.title}>
      <AppText tone="muted">{t.intro}</AppText>
      {notice === null ? null : (
        <View role="status" aria-live="polite" style={styles.notice}>
          <AppText tone="success">{notice}</AppText>
        </View>
      )}
      {failure === null ? null : (
        <AppText tone="danger" role="alert">
          {failure}
        </AppText>
      )}
      {rows.length === 0 ? (
        <StatePanel
          status="empty"
          title={overview.overview.offeringIds === null ? t.emptyTitle : t.noScopeTitle}
          message={overview.overview.offeringIds === null ? t.emptyMessage : t.noScopeMessage}
          action={undefined}
        />
      ) : (
        <View style={styles.list}>
          {rows.map((row) => (
            <OfferingCard
              key={row.offeringId}
              row={row}
              teachers={assignedTo(row.offeringId)}
              onAssign={() => {
                setPicking(row);
              }}
              onUnassign={(teacher) => {
                act(
                  unassignTeacher(row.offeringId, teacher.userId, request),
                  t.unassigned(teacherLabel(teacher), row.subject),
                );
              }}
            />
          ))}
        </View>
      )}
      <BottomSheet
        visible={picking !== null}
        onClose={() => {
          setPicking(null);
        }}
        title={picking === null ? "" : t.assignTitle(picking.subject)}
        closeLabel={t.close}
      >
        {picking === null ? null : (
          <TeacherPicker
            teachers={overview.overview.teachers}
            assigned={assignedTo(picking.offeringId)}
            onPick={(teacher) => {
              const row = picking;
              setPicking(null);
              act(
                assignTeacher(row.offeringId, teacher.userId, request),
                t.assigned(teacherLabel(teacher), row.subject),
              );
            }}
          />
        )}
      </BottomSheet>
    </Screen>
  );
}

/** Every subject offered in a term, in the plan's order. */
export function offeringsOf(plan: Plan): OfferingRow[] {
  const subjects = subjectsById(plan);
  const byPosition = <T extends { position: number }>(items: readonly T[]) =>
    [...items].sort((a, b) => a.position - b.position);
  return byPosition(plan.stages).flatMap((stage) =>
    byPosition(stage.years).flatMap((year) =>
      byPosition(year.terms).flatMap((term) =>
        byPosition(term.offerings).map((offering) => ({
          offeringId: offering.id,
          subject: subjects.get(offering.subjectId)?.name ?? t.unknownSubject,
          place: [stage.name, year.name, term.name].join(" · "),
        })),
      ),
    ),
  );
}

function OfferingCard({
  row,
  teachers,
  onAssign,
  onUnassign,
}: {
  row: OfferingRow;
  teachers: Teacher[];
  onAssign: () => void;
  onUnassign: (teacher: Teacher) => void;
}) {
  return (
    <View style={styles.card} testID={`offering-${row.offeringId}`}>
      <AppText style={styles.subject}>{row.subject}</AppText>
      <AppText variant="caption" tone="muted">
        {row.place}
      </AppText>
      <View style={styles.chips} role="list" aria-label={t.teachersLabel}>
        {teachers.length === 0 ? (
          <AppText variant="caption" tone="muted">
            {t.noTeacher}
          </AppText>
        ) : (
          teachers.map((teacher) => (
            <View key={teacher.userId} style={styles.chip} role="listitem">
              <AppText variant="label">{teacherLabel(teacher)}</AppText>
              <Pressable
                role="button"
                accessibilityLabel={t.unassignLabel(teacherLabel(teacher), row.subject)}
                hitSlop={space.sm}
                onPress={() => {
                  onUnassign(teacher);
                }}
                style={styles.chipAction}
                testID={`unassign-${row.offeringId}-${teacher.userId}`}
              >
                <AppText variant="label" style={styles.chipActionLabel}>
                  {t.unassign}
                </AppText>
              </Pressable>
            </View>
          ))
        )}
      </View>
      <View style={styles.actions}>
        <Button
          label={t.assign}
          variant="secondary"
          onPress={onAssign}
          testID={`assign-${row.offeringId}`}
        />
      </View>
    </View>
  );
}

function TeacherPicker({
  teachers,
  assigned,
  onPick,
}: {
  teachers: Teacher[];
  assigned: Teacher[];
  onPick: (teacher: Teacher) => void;
}) {
  if (teachers.length === 0) return <AppText tone="muted">{t.noTeachers}</AppText>;
  const taken = new Set(assigned.map((teacher) => teacher.userId));
  const free = teachers.filter((teacher) => !taken.has(teacher.userId));
  if (free.length === 0) return <AppText tone="muted">{t.allAssigned}</AppText>;
  return (
    <View style={styles.picker}>
      {free.map((teacher) => (
        <Pressable
          key={teacher.userId}
          role="button"
          testID={`pick-${teacher.userId}`}
          onPress={() => {
            onPick(teacher);
          }}
          style={({ pressed }) => [styles.pick, pressed && styles.pressed]}
        >
          <AppText style={styles.subject}>{teacherLabel(teacher)}</AppText>
          {teacher.name === null ? null : (
            <AppText variant="caption" tone="muted">
              {teacher.email}
            </AppText>
          )}
        </Pressable>
      ))}
    </View>
  );
}

function describeFailure(error: unknown): string {
  if (error instanceof NetworkError) return t.offline;
  if (error instanceof ApiError) return error.message;
  return t.actionFailed;
}

const styles = StyleSheet.create({
  notice: {
    padding: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.successSurface,
  },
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
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.xs },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.xs,
    paddingStart: space.md,
    paddingEnd: space.sm,
    borderRadius: radius.full,
    backgroundColor: colors.primarySurface,
  },
  chipAction: {
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  chipActionLabel: { color: colors.danger },
  actions: { flexDirection: "row", marginTop: space.xs },
  picker: { gap: space.sm },
  pick: {
    gap: space.xs,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: borderWidth.thin,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.primarySurface },
});
