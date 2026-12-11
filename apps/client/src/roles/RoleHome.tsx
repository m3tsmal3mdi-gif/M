import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";

import patternTile from "../../assets/sign-in/geometric-tile.png";
import type { Role } from "../auth/roles";
import { useSession } from "../auth/session";
import { AppText, BottomSheet } from "../components";
import { usePlan, type Plan } from "../plan/plan";
import { hrefOf } from "../portal/navigation";
import { interfaceName } from "../portal/PortalHeader";
import { usePortal } from "../portal/PortalLayout";
import { PortalPage } from "../portal/PortalPage";
import { ProfileDetails } from "../portal/ProfileDetails";
import { portalTexts } from "../portal/portal-texts";
import { EmptyRow } from "../student/EmptyRow";
import { Icon } from "../student/icons";
import { fetchMyScope, type Scope } from "../supervision/supervision-api";
import { fetchMyCourses } from "../teaching/teaching-api";
import { useDeviceClass } from "../theme/layout";
import {
  borderWidth,
  colors,
  fontFamily,
  fontSize,
  lineHeight,
  opacity,
  radius,
  shadow,
  size,
  space,
} from "../theme/tokens";
import { noValue, roleHomes, type Section, type Stat } from "./role-homes";

/**
 * The home page of the teacher, the supervisor and the owner (P04-01, D-032): the welcome on the
 * olive band, the counts of the interface, and its sections. Counts come from the system only;
 * a count it does not hold yet shows «—», and a section with no data yet opens a sheet that says
 * «لا توجد بيانات» (article 33). Sections that exist lead to their page.
 */
export function RoleHome({ role }: { role: Exclude<Role, "student"> }) {
  const { session } = usePortal();
  const { state } = usePlan();
  const myCourses = useMyCourseCount(role === "teacher");
  const myScope = useMyScope(role === "supervisor");
  const router = useRouter();
  const [open, setOpen] = useState<Section | null>(null);
  const wide = useDeviceClass() !== "phone";
  const home = roleHomes[role];
  const welcome = portalTexts.home.welcome;
  // A supervisor's counts cover their scope only (D-031); «—» until it is known.
  const plan =
    state.status !== "ready"
      ? null
      : role === "supervisor"
        ? myScope === null
          ? null
          : planWithin(state.plan, myScope)
        : state.plan;

  const openSection = (section: Section) => {
    if (section.target === null || section.target === "profile") {
      setOpen(section);
      return;
    }
    router.push(hrefOf(role, { segment: section.target.page }));
  };

  return (
    <PortalPage title={session.name === undefined ? welcome : `${welcome}، ${session.name}`}>
      <View style={styles.banner} testID="role-banner">
        <Image
          source={patternTile}
          resizeMode="repeat"
          style={styles.pattern}
          aria-hidden
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        />
        <View style={styles.chip}>
          <AppText variant="caption" style={styles.chipText}>
            {interfaceName(role)}
          </AppText>
        </View>
        {home.intro === undefined ? null : <AppText style={styles.onPrimary}>{home.intro}</AppText>}
      </View>

      <View style={styles.stats} role="list">
        {home.stats.map((stat) => (
          <StatCard key={stat.key} stat={stat} plan={plan} myCourses={myCourses} wide={wide} />
        ))}
      </View>

      <View style={styles.section}>
        <AppText variant="heading">{home.sectionsTitle}</AppText>
        {home.layout === "rows" ? (
          <View style={styles.rows} role="list">
            {home.sections.map((section) => (
              <SectionRow key={section.key} section={section} onOpen={openSection} />
            ))}
          </View>
        ) : (
          <View style={styles.tiles} role="list">
            {home.sections.map((section) => (
              <SectionTile key={section.key} section={section} wide={wide} onOpen={openSection} />
            ))}
          </View>
        )}
      </View>

      <BottomSheet
        visible={open !== null}
        onClose={() => {
          setOpen(null);
        }}
        title={open?.title ?? ""}
      >
        {open === null ? null : open.target === "profile" ? (
          <ProfileDetails testID="role-profile" />
        ) : (
          <EmptyRow />
        )}
      </BottomSheet>
    </PortalPage>
  );
}

/** How many subjects are assigned to the signed-in teacher; null until known or on failure. */
function useMyCourseCount(enabled: boolean): number | null {
  const { request } = useSession();
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetchMyCourses(request).then(
      (courses) => {
        if (active) setCount(courses.length);
      },
      () => {
        if (active) setCount(null);
      },
    );
    return () => {
      active = false;
    };
  }, [enabled, request]);
  return count;
}

/** The signed-in supervisor's scope; null until known or on failure. */
function useMyScope(enabled: boolean): Scope[] | null {
  const { request } = useSession();
  const [scope, setScope] = useState<Scope[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetchMyScope(request).then(
      (answer) => {
        if (active) setScope(answer);
      },
      () => {
        if (active) setScope(null);
      },
    );
    return () => {
      active = false;
    };
  }, [enabled, request]);
  return scope;
}

/**
 * The part of the plan a supervisor's scope covers (D-031): the terms of their stages and years,
 * and the subjects offered in them or belonging to their departments. Terms where a subject of
 * their departments is offered count too.
 */
export function planWithin(plan: Plan, scope: readonly Scope[]): Plan {
  const ids = (kind: Scope["kind"]) =>
    new Set(scope.filter((item) => item.kind === kind).map((item) => item.targetId));
  const [stages, years, departments] = [ids("stage"), ids("year"), ids("department")];
  const departmentOf = new Map(
    plan.departments.flatMap((department) =>
      department.subjects.map((subject) => [subject.id, department.id] as const),
    ),
  );
  const inDepartment = (subjectId: string) => departments.has(departmentOf.get(subjectId) ?? "");
  const keptStages = plan.stages
    .map((stage) => ({
      ...stage,
      years: stage.years
        .map((year) => {
          const whole = stages.has(stage.id) || years.has(year.id);
          return {
            ...year,
            terms: year.terms
              .map((term) => ({
                ...term,
                offerings: term.offerings.filter(
                  (offering) => whole || inDepartment(offering.subjectId),
                ),
              }))
              .filter((term) => whole || term.offerings.length > 0),
          };
        })
        .filter((year) => year.terms.length > 0 || stages.has(stage.id) || years.has(year.id)),
    }))
    .filter((stage) => stage.years.length > 0 || stages.has(stage.id));
  const offered = new Set(
    keptStages.flatMap((stage) =>
      stage.years.flatMap((year) =>
        year.terms.flatMap((term) => term.offerings.map((offering) => offering.subjectId)),
      ),
    ),
  );
  return {
    stages: keptStages,
    departments: plan.departments
      .map((department) => ({
        ...department,
        subjects: department.subjects.filter(
          (subject) => departments.has(department.id) || offered.has(subject.id),
        ),
      }))
      .filter((department) => department.subjects.length > 0),
  };
}

/** A count from the data entered in the system, or «—» when the system does not hold it. */
export function statValue(stat: Stat, plan: Plan | null, myCourses: number | null = null): string {
  if (stat.source === "my-courses") return myCourses === null ? noValue : String(myCourses);
  if (plan === null || stat.source === "none") return noValue;
  if (stat.source === "plan-subjects") {
    return String(plan.departments.reduce((total, entry) => total + entry.subjects.length, 0));
  }
  return String(
    plan.stages
      .flatMap((stage) => stage.years)
      .reduce((total, year) => total + year.terms.length, 0),
  );
}

function StatCard({
  stat,
  plan,
  myCourses,
  wide,
}: {
  stat: Stat;
  plan: Plan | null;
  myCourses: number | null;
  wide: boolean;
}) {
  return (
    <View
      style={[styles.stat, wide && styles.statWide]}
      role="listitem"
      testID={`stat-${stat.key}`}
    >
      <View style={styles.statIcon}>
        <Icon name={stat.icon} />
      </View>
      <AppText style={styles.statValue}>{statValue(stat, plan, myCourses)}</AppText>
      <AppText variant="caption" tone="muted">
        {stat.label}
      </AppText>
    </View>
  );
}

function SectionTile({
  section,
  wide,
  onOpen,
}: {
  section: Section;
  wide: boolean;
  onOpen: (section: Section) => void;
}) {
  return (
    <Pressable
      role="button"
      accessibilityLabel={section.title}
      testID={`section-${section.key}`}
      onPress={() => {
        onOpen(section);
      }}
      style={({ pressed }) => [styles.tile, wide && styles.tileWide, pressed && styles.pressed]}
    >
      <View style={styles.tileIcon}>
        <Icon name={section.icon} />
      </View>
      <AppText variant="label" numberOfLines={2}>
        {section.title}
      </AppText>
    </Pressable>
  );
}

function SectionRow({ section, onOpen }: { section: Section; onOpen: (section: Section) => void }) {
  const live = section.target !== null;
  return (
    <Pressable
      role="button"
      accessibilityLabel={section.title}
      testID={`section-${section.key}`}
      onPress={() => {
        onOpen(section);
      }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.rowIcon, live && styles.rowIconLive]}>
        <Icon name={section.icon} color={live ? colors.onPrimary : colors.primary} />
      </View>
      <View style={styles.flex}>
        <AppText variant="label">{section.title}</AppText>
        {section.description === undefined ? null : (
          <AppText variant="caption" tone="muted">
            {section.description}
          </AppText>
        )}
      </View>
      <Icon name="chevron" color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: space.xs },
  pressed: { opacity: opacity.pressed },
  onPrimary: { color: colors.onPrimary },
  banner: {
    backgroundColor: colors.primary,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: space.sm,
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
  chip: {
    alignSelf: "flex-start",
    borderWidth: borderWidth.thin,
    borderColor: colors.ornament,
    borderRadius: radius.full,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm + space.xs,
  },
  chipText: { color: colors.ornament },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  stat: {
    flexBasis: "45%",
    flexGrow: 1,
    gap: space.xs,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
    borderTopWidth: space.xs,
    borderTopColor: colors.accent,
    padding: space.md,
    boxShadow: shadow.sm,
  },
  statWide: { flexBasis: "22%" },
  statIcon: {
    width: space.xl + space.sm,
    height: space.xl + space.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySurface,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.xs,
  },
  statValue: {
    fontFamily: fontFamily.bold,
    fontSize: fontSize.xl,
    lineHeight: lineHeight.xl,
    color: colors.text,
  },
  section: { gap: space.md },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tile: {
    flexBasis: "45%",
    flexGrow: 1,
    gap: space.sm,
    padding: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
  },
  tileWide: { flexBasis: "22%" },
  tileIcon: {
    width: size.headerLogo,
    height: size.headerLogo,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySurface,
    alignItems: "center",
    justifyContent: "center",
  },
  rows: { gap: space.sm },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
  },
  rowIcon: {
    width: size.headerLogo,
    height: size.headerLogo,
    borderRadius: radius.lg,
    backgroundColor: colors.primarySurface,
    alignItems: "center",
    justifyContent: "center",
  },
  rowIconLive: { backgroundColor: colors.primary },
});
