import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";

import { ApiError, NetworkError } from "../auth/api";
import { useSession } from "../auth/session";
import { AppText, BottomSheet, Button, defaultStateTitles, StatePanel } from "../components";
import { PortalPage as Screen } from "../portal/PortalPage";
import { borderWidth, colors, fontFamily, radius, shadow, space } from "../theme/tokens";
import type { Requester } from "../users/users-api";
import {
  decideRegistration,
  fetchPendingRegistrations,
  REGISTRATIONS_PAGE_SIZE,
  type Registration,
  type RegistrationPage,
} from "./registrations-api";
import { registrationsTexts as t } from "./registrations-texts";

type ListState =
  | { status: "loading" }
  | { status: "ready"; page: RegistrationPage }
  | { status: "error"; message: string }
  | { status: "offline" };

/**
 * The owner's registrations screen (P03-03, D-028): students who registered themselves wait here
 * until the owner accepts (the student role is granted) or rejects them. The server checks every
 * call (article 38); this screen only hides itself from other interfaces.
 */
export function RegistrationsScreen() {
  const { state, request } = useSession();
  const router = useRouter();

  if (state.status === "checking" || state.status === "failed") {
    return <Screen title={t.title} status="loading" stateMessage={t.checkingSession} />;
  }
  if (state.status === "signed-out") return <Redirect href="/" />;
  const sessionRole = state.session.role;
  if (sessionRole !== "owner") {
    return (
      <Screen
        title={t.title}
        status="forbidden"
        stateMessage={t.ownerOnly}
        stateAction={{
          label: t.backToPortal,
          onPress: () => {
            router.replace(`/portal/${sessionRole}`);
          },
        }}
      />
    );
  }
  return <RegistrationsManager request={request} />;
}

function RegistrationsManager({ request }: { request: Requester }) {
  const [page, setPage] = useState(1);
  const [reloads, setReloads] = useState(0);
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [notice, setNotice] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<Registration | null>(null);

  useEffect(() => {
    const lifecycle = { active: true };
    setList({ status: "loading" });
    fetchPendingRegistrations(page, request)
      .then((result) => {
        if (!lifecycle.active) return;
        const pages = pageCount(result.total);
        // A decision can leave the current page past the end: show the last one.
        if (result.items.length === 0 && page > pages) {
          setPage(pages);
          return;
        }
        setList({ status: "ready", page: result });
      })
      .catch((error: unknown) => {
        if (!lifecycle.active) return;
        setList(
          error instanceof NetworkError
            ? { status: "offline" }
            : {
                status: "error",
                message: error instanceof ApiError ? error.message : t.loadFailed,
              },
        );
      });
    return () => {
      lifecycle.active = false;
    };
  }, [page, reloads, request]);

  const reload = () => {
    setReloads((count) => count + 1);
  };

  const accept = (registration: Registration) => {
    setNotice(null);
    setFailure(null);
    setAccepting(registration.userId);
    decideRegistration(registration.userId, true, request)
      .then(() => {
        setNotice(t.accepted(registration.fullName));
        reload();
      })
      .catch((error: unknown) => {
        setFailure(describeFailure(error));
        // Someone else may have decided it already: show the list as it is now.
        reload();
      })
      .finally(() => {
        setAccepting(null);
      });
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
      <RegistrationsList
        list={list}
        accepting={accepting}
        onRetry={reload}
        onPage={setPage}
        onAccept={accept}
        onReject={(registration) => {
          setNotice(null);
          setFailure(null);
          setRejecting(registration);
        }}
      />
      <RejectSheet
        pending={rejecting}
        request={request}
        onClose={() => {
          setRejecting(null);
        }}
        onRejected={(registration) => {
          setRejecting(null);
          setNotice(t.rejected(registration.fullName));
          reload();
        }}
      />
    </Screen>
  );
}

function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / REGISTRATIONS_PAGE_SIZE));
}

interface RegistrationsListProps {
  list: ListState;
  accepting: string | null;
  onRetry: () => void;
  onPage: (page: number) => void;
  onAccept: (registration: Registration) => void;
  onReject: (registration: Registration) => void;
}

function RegistrationsList({
  list,
  accepting,
  onRetry,
  onPage,
  onAccept,
  onReject,
}: RegistrationsListProps) {
  const retry = { label: t.retry, onPress: onRetry };
  switch (list.status) {
    case "loading":
      return (
        <StatePanel status="loading" title={t.loading} message={undefined} action={undefined} />
      );
    case "offline":
      return (
        <StatePanel
          status="offline"
          title={defaultStateTitles.offline}
          message={t.offline}
          action={retry}
        />
      );
    case "error":
      return (
        <StatePanel
          status="error"
          title={defaultStateTitles.error}
          message={list.message}
          action={retry}
        />
      );
    case "ready":
      break;
  }

  const { items, page, total } = list.page;
  if (items.length === 0) {
    return (
      <StatePanel status="empty" title={t.emptyTitle} message={t.emptyMessage} action={undefined} />
    );
  }
  const pages = pageCount(total);
  return (
    <View style={styles.list}>
      <AppText variant="caption" tone="muted">
        {t.count(total)}
      </AppText>
      {items.map((registration) => (
        <RegistrationCard
          key={registration.userId}
          registration={registration}
          busy={accepting === registration.userId}
          disabled={accepting !== null}
          onAccept={() => {
            onAccept(registration);
          }}
          onReject={() => {
            onReject(registration);
          }}
        />
      ))}
      {pages <= 1 ? null : (
        <View style={styles.pager}>
          <Button
            label={t.previous}
            variant="secondary"
            disabled={page <= 1}
            onPress={() => {
              onPage(page - 1);
            }}
          />
          <AppText tone="muted">{t.pageOf(page, pages)}</AppText>
          <Button
            label={t.next}
            variant="secondary"
            disabled={page >= pages}
            onPress={() => {
              onPage(page + 1);
            }}
          />
        </View>
      )}
    </View>
  );
}

function RegistrationCard({
  registration,
  busy,
  disabled,
  onAccept,
  onReject,
}: {
  registration: Registration;
  busy: boolean;
  disabled: boolean;
  onAccept: () => void;
  onReject: () => void;
}) {
  // [label, value, reads left to right]
  const rows: [string, string, boolean][] = [
    [t.fields.email, registration.email, true],
    [t.fields.method, t.methods[registration.method], false],
    [t.fields.birthDate, registration.birthDate, true],
    [t.fields.gender, t.genders[registration.gender], false],
    [t.fields.nationality, registration.nationality, false],
    [t.fields.phone, registration.phone, true],
    [t.fields.createdAt, t.formatDate(registration.createdAt), false],
  ];
  return (
    <View style={styles.card} testID={`registration-${registration.userId}`}>
      <AppText style={styles.name}>{registration.fullName}</AppText>
      <View style={styles.rows}>
        {rows.map(([label, value, ltr]) => (
          <View key={label} style={styles.row}>
            <AppText variant="caption" tone="muted">
              {label}
            </AppText>
            <AppText variant="caption" selectable style={[styles.value, ltr && styles.ltr]}>
              {value}
            </AppText>
          </View>
        ))}
      </View>
      <View style={styles.actions}>
        <Button
          label={t.accept}
          accessibilityHint={t.acceptLabel(registration.fullName)}
          busy={busy}
          disabled={disabled && !busy}
          onPress={onAccept}
          testID={`accept-${registration.userId}`}
        />
        <Button
          label={t.reject}
          accessibilityHint={t.rejectLabel(registration.fullName)}
          variant="secondary"
          disabled={disabled}
          onPress={onReject}
          testID={`reject-${registration.userId}`}
        />
      </View>
    </View>
  );
}

function RejectSheet({
  pending,
  request,
  onClose,
  onRejected,
}: {
  pending: Registration | null;
  request: Requester;
  onClose: () => void;
  onRejected: (registration: Registration) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    setFailure(null);
  }, [pending]);

  return (
    <BottomSheet
      visible={pending !== null}
      onClose={onClose}
      title={t.rejectSheetTitle}
      closeLabel={t.cancel}
    >
      {pending === null ? null : (
        <>
          <AppText>{t.rejectConfirm(pending.fullName)}</AppText>
          {failure === null ? null : (
            <AppText tone="danger" role="alert">
              {failure}
            </AppText>
          )}
          <Button
            label={t.rejectSubmit}
            busy={busy}
            testID="reject-submit"
            onPress={() => {
              setBusy(true);
              setFailure(null);
              decideRegistration(pending.userId, false, request)
                .then(() => {
                  onRejected(pending);
                })
                .catch((error: unknown) => {
                  setFailure(describeFailure(error));
                })
                .finally(() => {
                  setBusy(false);
                });
            }}
          />
        </>
      )}
    </BottomSheet>
  );
}

/** The server's own message when it answered, such as a registration already decided. */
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
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: borderWidth.thin,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: shadow.sm,
  },
  name: { fontFamily: fontFamily.bold },
  rows: { gap: space.xs },
  row: { flexDirection: "row", justifyContent: "space-between", gap: space.md },
  value: { flexShrink: 1, textAlign: "left" },
  ltr: { writingDirection: "ltr" },
  actions: { flexDirection: "row", gap: space.sm, marginTop: space.xs },
  pager: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
});
