import { View, StyleSheet } from "react-native";

import { AppText } from "../components";
import { navItems } from "../portal/navigation";
import { PortalPage } from "../portal/PortalPage";
import { space } from "../theme/tokens";
import { studentTexts } from "../student/student-texts";
import { DepartmentsList, StagePlan } from "./PlanDetails";
import { PlanStateView } from "./PlanStateView";
import { usePlan } from "./plan";

/**
 * The study plan, read-only, for every interface: each stage with its years, terms and subjects,
 * then the departments with their subjects and books. Managing the plan is T02-02.
 */
export function PlanPage() {
  const { state, reload } = usePlan();
  const title = navItems.find((item) => item.key === "plan")?.label ?? "";
  return (
    <PortalPage
      title={title}
      status={
        state.status === "ready" &&
        state.plan.stages.length === 0 &&
        state.plan.departments.length === 0
          ? "empty"
          : "ready"
      }
    >
      <PlanStateView state={state} reload={reload}>
        {(plan) => (
          <>
            {plan.stages.map((stage) => (
              <View key={stage.id} style={styles.section}>
                <AppText variant="heading">{stage.name}</AppText>
                {stage.note === null ? null : <AppText tone="muted">{stage.note}</AppText>}
                <StagePlan plan={plan} stage={stage} />
              </View>
            ))}
            {plan.departments.length === 0 ? null : (
              <View style={styles.section}>
                <AppText variant="heading">{studentTexts.stageSheet.tabDepartments}</AppText>
                <DepartmentsList plan={plan} booksLabel={studentTexts.stageSheet.books} />
              </View>
            )}
          </>
        )}
      </PlanStateView>
    </PortalPage>
  );
}

const styles = StyleSheet.create({ section: { gap: space.md } });
