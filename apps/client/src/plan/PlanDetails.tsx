import { StyleSheet, View } from "react-native";

import { AppText, defaultStateTitles } from "../components";
import { borderWidth, colors, radius, space } from "../theme/tokens";
import { subjectsById, type Plan, type PlanDepartment, type PlanStage } from "./plan";

/**
 * The plan of a stage: its years, the terms of each year, and the subjects offered in each term,
 * in the order the owner or the supervisor gave them. Shared by the student's stage sheet and the
 * plan page of every interface.
 */
export function StagePlan({ plan, stage }: { plan: Plan; stage: PlanStage }) {
  const subjects = subjectsById(plan);
  if (stage.years.length === 0) return <Empty />;
  return (
    <View style={styles.list}>
      {stage.years.map((year) => (
        <View key={year.id} style={styles.group}>
          <AppText variant="heading">{year.name}</AppText>
          {year.note === null ? null : <AppText tone="muted">{year.note}</AppText>}
          {year.terms.length === 0 ? (
            <Empty />
          ) : (
            year.terms.map((term) => (
              <View key={term.id} style={styles.term}>
                <AppText variant="label" tone="warning">
                  {term.name}
                </AppText>
                {term.offerings.length === 0 ? (
                  <Empty />
                ) : (
                  term.offerings.map((offering) => (
                    <View key={offering.id} style={styles.row}>
                      <View style={styles.dot} aria-hidden />
                      <AppText style={styles.flex}>
                        {subjects.get(offering.subjectId)?.name ?? ""}
                      </AppText>
                    </View>
                  ))
                )}
              </View>
            ))
          )}
        </View>
      ))}
    </View>
  );
}

/**
 * The departments and their subjects with their books. With a stage, only the subjects offered
 * in that stage's terms are listed, and a department with none of them is left out.
 */
export function DepartmentsList({
  plan,
  stage,
  booksLabel,
}: {
  plan: Plan;
  stage?: PlanStage;
  booksLabel: string;
}) {
  const offered =
    stage === undefined
      ? null
      : new Set(
          stage.years.flatMap((year) =>
            year.terms.flatMap((term) => term.offerings.map((offering) => offering.subjectId)),
          ),
        );
  const departments: PlanDepartment[] = plan.departments
    .map((department) => ({
      ...department,
      subjects: department.subjects.filter(
        (subject) => offered === null || offered.has(subject.id),
      ),
    }))
    .filter((department) => offered === null || department.subjects.length > 0);
  if (departments.length === 0) return <Empty />;
  return (
    <View style={styles.list}>
      {departments.map((department) => (
        <View key={department.id} style={styles.group}>
          <AppText variant="heading">{department.name}</AppText>
          {department.note === null ? null : <AppText tone="muted">{department.note}</AppText>}
          {department.subjects.length === 0 ? (
            <Empty />
          ) : (
            department.subjects.map((subject) => (
              <View key={subject.id} style={styles.subject}>
                <AppText>{subject.name}</AppText>
                {subject.note === null ? null : (
                  <AppText variant="caption" tone="muted">
                    {subject.note}
                  </AppText>
                )}
                {subject.books.length === 0 ? null : (
                  <AppText variant="caption" tone="muted">
                    {`${booksLabel}: ${subject.books.map((book) => book.name).join("، ")}`}
                  </AppText>
                )}
              </View>
            ))
          )}
        </View>
      ))}
    </View>
  );
}

function Empty() {
  return (
    <AppText tone="muted" role="status">
      {defaultStateTitles.empty}
    </AppText>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { gap: space.md },
  group: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  term: { gap: space.xs, paddingTop: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  dot: { width: 6, height: 6, borderRadius: radius.full, backgroundColor: colors.accent },
  subject: {
    gap: space.xs,
    paddingVertical: space.sm,
    borderTopWidth: borderWidth.thin,
    borderTopColor: colors.border,
  },
});
