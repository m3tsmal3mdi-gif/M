import { useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";

import patternTile from "../../assets/sign-in/geometric-tile.png";
import { AppText, defaultStateTitles } from "../components";
import { PlanStateView } from "../plan/PlanStateView";
import { stageCounts, usePlan, type Plan, type PlanStage } from "../plan/plan";
import { PortalPage } from "../portal/PortalPage";
import { usePortal } from "../portal/PortalLayout";
import { portalTexts } from "../portal/portal-texts";
import {
  borderWidth,
  colors,
  fontFamily,
  fontSize,
  lineHeight,
  opacity,
  radius,
  shadow,
  space,
} from "../theme/tokens";
import { useDeviceClass } from "../theme/layout";
import { Icon, type IconName } from "./icons";
import { EmptyRow } from "./EmptyRow";
import { ModuleSheet } from "./ModuleSheet";
import { StageSheet } from "./StageSheet";
import { studentTexts, type ModuleKey } from "./student-texts";

const tiles: readonly { key: ModuleKey; icon: IconName }[] = [
  { key: "quran", icon: "quran" },
  { key: "sunnah", icon: "sunnah" },
  { key: "tasks", icon: "tasks" },
  { key: "schedule", icon: "calendar" },
  { key: "attendance", icon: "attend" },
  { key: "exams", icon: "exams" },
  { key: "announcements", icon: "bell" },
  { key: "profile", icon: "user" },
];

/**
 * The student's home page (P03-01), after the supervisor's design file for the student portal:
 * the scientific journey through the stages, a card per stage, the current tasks and the quick
 * access to the modules. Stages come from the plan entered in the system; modules that have no
 * data yet say «لا توجد بيانات» (article 33). No progress, percentage or task is invented.
 */
export function StudentHome() {
  const { session } = usePortal();
  const { state, reload } = usePlan();
  const [openStage, setOpenStage] = useState<PlanStage | null>(null);
  const [openModule, setOpenModule] = useState<ModuleKey | null>(null);
  const wide = useDeviceClass() !== "phone";
  const welcome = portalTexts.home.welcome;

  return (
    <PortalPage title={session.name === undefined ? welcome : `${welcome}، ${session.name}`}>
      <PlanStateView state={state} reload={reload}>
        {(plan) => (
          <>
            <Journey plan={plan} />
            {plan.stages.length === 0 ? null : (
              <View style={[styles.stages, wide && styles.stagesWide]}>
                {plan.stages.map((stage, index) => (
                  <StageCard
                    key={stage.id}
                    wide={wide}
                    stage={stage}
                    number={index + 1}
                    onOpen={() => {
                      setOpenStage(stage);
                    }}
                  />
                ))}
              </View>
            )}
            <StageSheet
              plan={plan}
              stage={openStage}
              onClose={() => {
                setOpenStage(null);
              }}
            />
          </>
        )}
      </PlanStateView>

      <View style={styles.card} testID="student-tasks">
        <AppText variant="heading">{studentTexts.tasks.title}</AppText>
        <EmptyRow />
      </View>

      <View style={styles.section}>
        <AppText variant="heading">{studentTexts.quick.title}</AppText>
        <View style={styles.tiles} role="list">
          {tiles.map((tile) => (
            <Pressable
              key={tile.key}
              role="button"
              accessibilityLabel={studentTexts.modules[tile.key].title}
              testID={`tile-${tile.key}`}
              onPress={() => {
                setOpenModule(tile.key);
              }}
              style={({ pressed }) => [
                styles.tile,
                wide && styles.tileWide,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.tileIcon}>
                <Icon name={tile.icon} />
              </View>
              <AppText variant="label" style={styles.center} numberOfLines={1}>
                {studentTexts.modules[tile.key].tile}
              </AppText>
            </Pressable>
          ))}
        </View>
      </View>
      <ModuleSheet
        module={openModule}
        onClose={() => {
          setOpenModule(null);
        }}
      />
    </PortalPage>
  );
}

/** The olive card at the top: the stages of the plan in order, on the geometric pattern. */
function Journey({ plan }: { plan: Plan }) {
  return (
    <View style={styles.journey} testID="student-journey">
      <Image
        source={patternTile}
        resizeMode="repeat"
        style={styles.pattern}
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
      <AppText variant="heading" style={styles.onPrimary}>
        {studentTexts.journey.title}
      </AppText>
      {plan.stages.length === 0 ? (
        <AppText style={styles.onPrimaryMuted}>{defaultStateTitles.empty}</AppText>
      ) : (
        <View style={styles.steps} role="list">
          {plan.stages.length < 2 ? null : (
            // One line from the centre of the first step to the centre of the last.
            <View
              style={[
                styles.stepLine,
                {
                  left: `${String(50 / plan.stages.length)}%`,
                  right: `${String(50 / plan.stages.length)}%`,
                },
              ]}
              aria-hidden
            />
          )}
          {plan.stages.map((stage, index) => (
            <View key={stage.id} style={styles.step} role="listitem">
              <View style={styles.stepDot}>
                <AppText style={styles.stepNumber}>{String(index + 1)}</AppText>
              </View>
              <AppText
                variant="caption"
                style={[styles.onPrimary, styles.center]}
                numberOfLines={2}
              >
                {stage.name}
              </AppText>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function StageCard({
  stage,
  number,
  wide,
  onOpen,
}: {
  stage: PlanStage;
  number: number;
  wide: boolean;
  onOpen: () => void;
}) {
  const counts = stageCounts(stage);
  const facts = [
    counts.years > 0 ? studentTexts.stage.years(counts.years) : null,
    counts.terms > 0 ? studentTexts.stage.terms(counts.terms) : null,
    counts.subjects > 0 ? studentTexts.stage.subjects(counts.subjects) : null,
  ].filter((fact): fact is string => fact !== null);
  return (
    <View style={[styles.stageCard, wide && styles.stageCardWide]} testID={`stage-${stage.id}`}>
      <View style={styles.stageHead}>
        <View style={styles.badge}>
          <AppText style={styles.badgeText}>{String(number)}</AppText>
        </View>
        <View style={styles.flex}>
          <AppText variant="heading">{stage.name}</AppText>
          {stage.note === null ? null : <AppText tone="muted">{stage.note}</AppText>}
          {facts.length === 0 ? null : (
            <AppText variant="caption" tone="muted">
              {facts.join(" · ")}
            </AppText>
          )}
        </View>
      </View>
      <Pressable
        role="button"
        accessibilityLabel={`${studentTexts.stage.details}: ${stage.name}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.details, pressed && styles.pressed]}
      >
        <AppText variant="label">{studentTexts.stage.details}</AppText>
        <Icon name="chevron" color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: space.xs },
  center: { textAlign: "center" },
  pressed: { opacity: opacity.pressed },
  onPrimary: { color: colors.onPrimary },
  onPrimaryMuted: { color: colors.onPrimary, opacity: opacity.pressed },
  journey: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: space.md,
    overflow: "hidden",
    boxShadow: shadow.md,
  },
  pattern: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    tintColor: colors.ornament,
    opacity: opacity.ornament,
  },
  steps: { flexDirection: "row", alignItems: "flex-start" },
  step: { flex: 1, alignItems: "center", gap: space.sm },
  stepLine: {
    position: "absolute",
    top: 16,
    height: 2,
    backgroundColor: colors.ornament,
  },
  stepDot: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumber: { fontFamily: fontFamily.bold, color: colors.text },
  stages: { gap: space.md },
  stagesWide: { flexDirection: "row", flexWrap: "wrap" },
  stageCardWide: { flexGrow: 1, flexBasis: 260 },
  stageCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
    padding: space.md,
    gap: space.md,
    boxShadow: shadow.sm,
  },
  stageHead: { flexDirection: "row", gap: space.md, alignItems: "flex-start" },
  badge: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    backgroundColor: colors.warningSurface,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.lg,
    lineHeight: lineHeight.lg,
    color: colors.warning,
  },
  details: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.background,
    borderRadius: radius.lg,
    paddingVertical: space.sm + space.xs,
    paddingHorizontal: space.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
    padding: space.md,
    gap: space.md,
    boxShadow: shadow.sm,
  },
  section: { gap: space.md },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tile: {
    flexBasis: "22%",
    flexGrow: 1,
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
  },
  tileWide: { flexBasis: "11%" },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySurface,
    alignItems: "center",
    justifyContent: "center",
  },
});
