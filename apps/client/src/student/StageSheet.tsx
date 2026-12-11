import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { AppText, BottomSheet } from "../components";
import { DepartmentsList, StagePlan } from "../plan/PlanDetails";
import type { Plan, PlanStage } from "../plan/plan";
import { colors, radius, shadow, space } from "../theme/tokens";
import { studentTexts } from "./student-texts";

type Tab = "departments" | "plan";

/** A stage's details in the bottom sheet: its departments and subjects, or its study plan. */
export function StageSheet({
  plan,
  stage,
  onClose,
}: {
  plan: Plan;
  stage: PlanStage | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("departments");
  useEffect(() => {
    if (stage !== null) setTab("departments");
  }, [stage]);
  return (
    <BottomSheet visible={stage !== null} onClose={onClose} title={stage?.name ?? ""}>
      {stage === null ? null : (
        <View style={styles.body}>
          <Tabs tab={tab} onChange={setTab} />
          {tab === "departments" ? (
            <DepartmentsList plan={plan} stage={stage} booksLabel={studentTexts.stageSheet.books} />
          ) : (
            <StagePlan plan={plan} stage={stage} />
          )}
        </View>
      )}
    </BottomSheet>
  );
}

export function Tabs({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const items: readonly { key: Tab; label: string }[] = [
    { key: "departments", label: studentTexts.stageSheet.tabDepartments },
    { key: "plan", label: studentTexts.stageSheet.tabPlan },
  ];
  return (
    <View style={styles.tabs} role="tablist">
      {items.map((item) => {
        const selected = item.key === tab;
        return (
          <Pressable
            key={item.key}
            role="tab"
            aria-selected={selected}
            accessibilityState={{ selected }}
            onPress={() => {
              onChange(item.key);
            }}
            style={[styles.tab, selected && styles.tabOn]}
          >
            <AppText variant="label" tone={selected ? "default" : "muted"}>
              {item.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: space.md },
  tabs: {
    flexDirection: "row",
    backgroundColor: colors.warningSurface,
    borderRadius: radius.lg,
    padding: space.xs,
    gap: space.xs,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: space.sm,
    borderRadius: radius.md,
  },
  tabOn: { backgroundColor: colors.surface, boxShadow: shadow.sm },
});
