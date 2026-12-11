import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ApiError, NetworkError } from "../auth/api";
import { useSession } from "../auth/session";
import { AppText, BottomSheet, Button, StatePanel } from "../components";
import { usePlan, type Plan } from "../plan/plan";
import { PortalPage as Screen } from "../portal/PortalPage";
import { noValue } from "../roles/role-homes";
import { borderWidth, colors, fontFamily, radius, shadow, space } from "../theme/tokens";
import {
  addScope,
  fetchScopes,
  removeScope,
  type Scope,
  type ScopeKind,
  type ScopesOverview,
  type Supervisor,
} from "./supervision-api";
import { supervisionTexts as t } from "./supervision-texts";

type OverviewState =
  | { status: "loading" }
  | { status: "offline" | "error" }
  | { status: "ready"; overview: ScopesOverview };

interface Target {
  id: string;
  name: string;
}

const kinds: readonly ScopeKind[] = ["stage", "year", "department"];

/** What the owner can choose for each kind, from the plan, in its order. */
export function targetsOf(plan: Plan, kind: ScopeKind): Target[] {
  const sorted = <T extends { position: number }>(items: readonly T[]) =>
    [...items].sort((a, b) => a.position - b.position);
  switch (kind) {
    case "stage":
      return sorted(plan.stages).map(({ id, name }) => ({ id, name }));
    case "year":
      return sorted(plan.stages).flatMap((stage) =>
        sorted(stage.years).map(({ id, name }) => ({ id, name: `${name} (${stage.name})` })),
      );
    case "department":
      return sorted(plan.departments).map(({ id, name }) => ({ id, name }));
  }
}

const supervisorLabel = (supervisor: Supervisor) => supervisor.name ?? supervisor.email;

/**
 * The supervisors' scopes (P04-03, D-031): the owner gives each supervisor stages, years
 * (cohorts) or departments of the plan. The portal shell shows this page to the owner only, and
 * the server checks every call.
 */
export function SupervisionScreen() {
  const { request } = useSession();
  const { state: planState, reload: reloadPlan } = usePlan();
  const [overview, setOverview] = useState<OverviewState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [editing, setEditing] = useState<Supervisor | null>(null);

  useEffect(() => {
    let active = true;
    fetchScopes(request).then(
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
        stateAction={{
          label: t.retry,
          onPress: () => {
            setOverview({ status: "loading" });
            reload();
            reloadPlan();
          },
        }}
      />
    );
  }

  const plan = planState.plan;
  const nameOf = (scope: Scope) =>
    t.item(
      scope.kind,
      targetsOf(plan, scope.kind).find((target) => target.id === scope.targetId)?.name ?? noValue,
    );

  const act = (work: Promise<unknown>, done: string) => {
    setNotice(null);
    setFailure(null);
    work.then(
      () => {
        setNotice(done);
        reload();
      },
      (error: unknown) => {
        setFailure(
          error instanceof NetworkError
            ? t.offline
            : error instanceof ApiError
              ? error.message
              : t.actionFailed,
        );
        reload();
      },
    );
  };

  const { supervisors, scopes } = overview.overview;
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
      {supervisors.length === 0 ? (
        <StatePanel
          status="empty"
          title={t.emptyTitle}
          message={t.emptyMessage}
          action={undefined}
        />
      ) : (
        <View style={styles.list}>
          {supervisors.map((supervisor) => {
            const own = scopes.filter((scope) => scope.supervisorId === supervisor.userId);
            const label = supervisorLabel(supervisor);
            return (
              <View
                key={supervisor.userId}
                style={styles.card}
                testID={`supervisor-${supervisor.userId}`}
              >
                <AppText style={styles.bold}>{label}</AppText>
                {supervisor.name === null ? null : (
                  <AppText variant="caption" tone="muted">
                    {supervisor.email}
                  </AppText>
                )}
                <View style={styles.chips} role="list" aria-label={t.scopeLabel}>
                  {own.length === 0 ? (
                    <AppText variant="caption" tone="muted">
                      {t.noScope}
                    </AppText>
                  ) : (
                    own.map((scope) => (
                      <View key={scope.id} style={styles.chip} role="listitem">
                        <AppText variant="label">{nameOf(scope)}</AppText>
                        <Pressable
                          role="button"
                          accessibilityLabel={t.removeLabel(nameOf(scope), label)}
                          hitSlop={space.sm}
                          style={styles.chipAction}
                          testID={`remove-${scope.id}`}
                          onPress={() => {
                            act(removeScope(scope.id, request), t.removed(nameOf(scope), label));
                          }}
                        >
                          <AppText variant="label" style={styles.danger}>
                            {t.remove}
                          </AppText>
                        </Pressable>
                      </View>
                    ))
                  )}
                </View>
                <View style={styles.actions}>
                  <Button
                    label={t.add}
                    variant="secondary"
                    testID={`add-${supervisor.userId}`}
                    onPress={() => {
                      setEditing(supervisor);
                    }}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}
      <AddScopeSheet
        supervisor={editing}
        plan={plan}
        onClose={() => {
          setEditing(null);
        }}
        onPick={(kind, target) => {
          if (editing === null) return;
          const supervisor = editing;
          setEditing(null);
          act(
            addScope({ supervisorId: supervisor.userId, kind, targetId: target.id }, request),
            t.added(t.item(kind, target.name), supervisorLabel(supervisor)),
          );
        }}
      />
    </Screen>
  );
}

function AddScopeSheet({
  supervisor,
  plan,
  onClose,
  onPick,
}: {
  supervisor: Supervisor | null;
  plan: Plan;
  onClose: () => void;
  onPick: (kind: ScopeKind, target: Target) => void;
}) {
  const [kind, setKind] = useState<ScopeKind | null>(null);
  useEffect(() => {
    setKind(null);
  }, [supervisor]);
  const targets = kind === null ? [] : targetsOf(plan, kind);
  return (
    <BottomSheet
      visible={supervisor !== null}
      onClose={onClose}
      title={supervisor === null ? "" : t.addTitle(supervisorLabel(supervisor))}
      closeLabel={t.close}
    >
      {kind === null ? (
        <View style={styles.options}>
          <AppText variant="label">{t.chooseKind}</AppText>
          {kinds.map((option) => (
            <Pressable
              key={option}
              role="button"
              testID={`kind-${option}`}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}
              onPress={() => {
                setKind(option);
              }}
            >
              <AppText style={styles.bold}>{t.kinds[option]}</AppText>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={styles.options}>
          <AppText variant="label">{t.chooseTarget}</AppText>
          {targets.length === 0 ? (
            <AppText tone="muted">{t.noTargets}</AppText>
          ) : (
            targets.map((target) => (
              <Pressable
                key={target.id}
                role="button"
                testID={`target-${target.id}`}
                style={({ pressed }) => [styles.option, pressed && styles.pressed]}
                onPress={() => {
                  onPick(kind, target);
                }}
              >
                <AppText>{target.name}</AppText>
              </Pressable>
            ))
          )}
          <Button
            label={t.back}
            variant="secondary"
            onPress={() => {
              setKind(null);
            }}
          />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  notice: { padding: space.md, borderRadius: radius.md, backgroundColor: colors.successSurface },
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
  bold: { fontFamily: fontFamily.bold },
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
  danger: { color: colors.danger },
  actions: { flexDirection: "row", marginTop: space.xs },
  options: { gap: space.sm },
  option: {
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: borderWidth.thin,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.primarySurface },
});
