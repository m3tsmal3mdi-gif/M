import { Redirect, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { ApiError, NetworkError } from "../auth/api";
import { roleNames, roles, type Role } from "../auth/roles";
import { useSession } from "../auth/session";
import {
  AppText,
  BottomSheet,
  Button,
  defaultStateTitles,
  StatePanel,
  TextField,
} from "../components";
import { PortalPage as Screen } from "../portal/PortalPage";
import { useDeviceClass } from "../theme/layout";
import { borderWidth, colors, focusRing, fontFamily, radius, shadow, space } from "../theme/tokens";
import {
  fetchUsers,
  grantRole,
  revokeRole,
  USERS_PAGE_SIZE,
  type Requester,
  type UserPage,
  type UserSummary,
} from "./users-api";
import { formatDate, usersTexts as t } from "./users-texts";

/** Delay after the last keystroke before searching, so typing does not send a request per key. */
export const SEARCH_DELAY_MS = 300;

type ListState =
  | { status: "loading" }
  | { status: "ready"; page: UserPage }
  | { status: "error"; message: string }
  | { status: "offline" };

interface PendingRevoke {
  user: UserSummary;
  role: Role;
}

/**
 * The owner's users screen (T01-11, D-017): the list with search and pages, granting a role by
 * email, and revoking a role after confirming in the bottom sheet. The server checks every call
 * (article 38); this screen only hides itself from other interfaces.
 */
export function UsersScreen() {
  const { state, request } = useSession();
  const router = useRouter();

  // The portal shell shows a failed session check before this screen renders.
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
  return <UsersManager request={request} />;
}

function UsersManager({ request }: { request: Requester }) {
  const deviceClass = useDeviceClass();
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [reloads, setReloads] = useState(0);
  const [list, setList] = useState<ListState>({ status: "loading" });
  const [notice, setNotice] = useState<string | null>(null);
  const [granting, setGranting] = useState(false);
  const [pendingRevoke, setPendingRevoke] = useState<PendingRevoke | null>(null);

  // Searches once typing pauses, from the first page.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [searchText]);

  useEffect(() => {
    // Ignores answers to a query that is no longer the current one.
    const lifecycle = { active: true };
    setList({ status: "loading" });
    fetchUsers({ search, page }, request)
      .then((result) => {
        if (!lifecycle.active) return;
        const pages = pageCount(result.total);
        // A revocation or a search can leave the current page past the end: show the last one.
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
  }, [search, page, reloads, request]);

  const reload = () => {
    setReloads((count) => count + 1);
  };
  const wide = deviceClass !== "phone";

  return (
    <Screen title={t.title}>
      <View style={[styles.toolbar, wide && styles.toolbarWide]}>
        <View style={wide ? styles.searchWide : undefined}>
          <TextField
            label={t.searchLabel}
            placeholder={t.searchPlaceholder}
            value={searchText}
            onChangeText={setSearchText}
            autoCapitalize="none"
            testID="users-search"
          />
        </View>
        <Button
          label={t.grantAction}
          onPress={() => {
            setNotice(null);
            setGranting(true);
          }}
          testID="users-grant"
        />
      </View>

      {notice === null ? null : (
        <View role="status" aria-live="polite" style={styles.notice}>
          <AppText tone="success">{notice}</AppText>
        </View>
      )}

      <UsersList
        list={list}
        searching={search !== ""}
        onRetry={reload}
        onPage={setPage}
        onRevoke={(user, role) => {
          setNotice(null);
          setPendingRevoke({ user, role });
        }}
      />

      <GrantSheet
        visible={granting}
        request={request}
        onClose={() => {
          setGranting(false);
        }}
        onGranted={(email, role) => {
          setGranting(false);
          setNotice(t.granted(role, email));
          reload();
        }}
      />
      <RevokeSheet
        pending={pendingRevoke}
        request={request}
        onClose={() => {
          setPendingRevoke(null);
        }}
        onRevoked={({ user, role }) => {
          setPendingRevoke(null);
          setNotice(t.revoked(role, user.email));
          reload();
        }}
      />
    </Screen>
  );
}

function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / USERS_PAGE_SIZE));
}

interface UsersListProps {
  list: ListState;
  searching: boolean;
  onRetry: () => void;
  onPage: (page: number) => void;
  onRevoke: (user: UserSummary, role: Role) => void;
}

function UsersList({ list, searching, onRetry, onPage, onRevoke }: UsersListProps) {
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
      <StatePanel
        status="empty"
        title={searching ? t.noMatchesTitle : t.emptyTitle}
        message={searching ? t.noMatchesMessage : t.emptyMessage}
        action={undefined}
      />
    );
  }
  const pages = pageCount(total);
  return (
    <View style={styles.list}>
      <AppText variant="caption" tone="muted">
        {t.count(total)}
      </AppText>
      {items.map((user) => (
        <UserCard key={user.userId} user={user} onRevoke={onRevoke} />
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

function UserCard({
  user,
  onRevoke,
}: {
  user: UserSummary;
  onRevoke: (user: UserSummary, role: Role) => void;
}) {
  return (
    <View style={styles.card} testID={`user-${user.userId}`}>
      {user.name === null ? (
        <AppText style={styles.email} selectable>
          {user.email}
        </AppText>
      ) : (
        <>
          <AppText style={styles.email}>{user.name}</AppText>
          <AppText variant="caption" tone="muted" selectable>
            {user.email}
          </AppText>
        </>
      )}
      <AppText variant="caption" tone="muted">
        {user.lastSignInAt === null ? t.neverSignedIn : t.lastSignIn(formatDate(user.lastSignInAt))}
      </AppText>
      <View style={styles.roles} role="list" aria-label={t.rolesLabel}>
        {user.roles.length === 0 ? (
          <AppText variant="caption" tone="muted">
            {t.noRoles}
          </AppText>
        ) : (
          user.roles.map((role) => (
            <RoleChip
              key={role}
              role={role}
              email={user.email}
              onRevoke={() => {
                onRevoke(user, role);
              }}
            />
          ))
        )}
      </View>
    </View>
  );
}

function RoleChip({ role, email, onRevoke }: { role: Role; email: string; onRevoke: () => void }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.chip} role="listitem">
      <AppText variant="label">{roleNames[role]}</AppText>
      <Pressable
        role="button"
        accessibilityLabel={t.revokeLabel(role, email)}
        onPress={onRevoke}
        hitSlop={space.sm}
        onFocus={() => {
          setFocused(true);
        }}
        onBlur={() => {
          setFocused(false);
        }}
        style={[styles.chipAction, focused && styles.focused]}
      >
        <AppText variant="label" style={styles.chipActionLabel}>
          {t.revokeShort}
        </AppText>
      </Pressable>
    </View>
  );
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function GrantSheet({
  visible,
  request,
  onClose,
  onGranted,
}: {
  visible: boolean;
  request: Requester;
  onClose: () => void;
  onGranted: (email: string, role: Role) => void;
}) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  // Every opening starts from an empty form.
  useEffect(() => {
    if (!visible) return;
    setEmail("");
    setRole(null);
    setShowErrors(false);
    setFailure(null);
  }, [visible]);

  const trimmed = email.trim();
  const emailError = emailPattern.test(trimmed) ? undefined : t.emailInvalid;
  const roleError = role === null ? t.roleMissing : undefined;

  const submit = () => {
    setShowErrors(true);
    setFailure(null);
    if (emailError !== undefined || role === null) return;
    setBusy(true);
    grantRole(trimmed, role, request)
      .then(() => {
        onGranted(trimmed, role);
      })
      .catch((error: unknown) => {
        setFailure(describeFailure(error));
      })
      .finally(() => {
        setBusy(false);
      });
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t.grantSheetTitle}
      closeLabel={t.cancel}
    >
      <TextField
        label={t.emailLabel}
        value={email}
        onChangeText={setEmail}
        hint={t.emailHint}
        error={showErrors ? emailError : undefined}
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        maxLength={254}
        testID="grant-email"
      />
      <View style={styles.roleGroup} role="radiogroup" aria-label={t.roleLabel}>
        <AppText variant="label">{t.roleLabel}</AppText>
        <View style={styles.roleOptions}>
          {roles.map((option) => (
            <RoleOption
              key={option}
              role={option}
              selected={role === option}
              onSelect={() => {
                setRole(option);
              }}
            />
          ))}
        </View>
        {showErrors && roleError !== undefined ? (
          <AppText variant="caption" tone="danger" role="alert">
            {roleError}
          </AppText>
        ) : null}
      </View>
      {failure === null ? null : (
        <AppText tone="danger" role="alert">
          {failure}
        </AppText>
      )}
      <Button label={t.grantSubmit} onPress={submit} busy={busy} testID="grant-submit" />
    </BottomSheet>
  );
}

function RoleOption({
  role,
  selected,
  onSelect,
}: {
  role: Role;
  selected: boolean;
  onSelect: () => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      accessibilityState={{ checked: selected }}
      accessibilityLabel={roleNames[role]}
      onPress={onSelect}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={() => {
        setFocused(false);
      }}
      style={[styles.option, selected && styles.optionSelected, focused && styles.focused]}
    >
      <AppText variant="label" style={selected ? styles.optionSelectedLabel : styles.optionLabel}>
        {roleNames[role]}
      </AppText>
    </Pressable>
  );
}

function RevokeSheet({
  pending,
  request,
  onClose,
  onRevoked,
}: {
  pending: PendingRevoke | null;
  request: Requester;
  onClose: () => void;
  onRevoked: (revoked: PendingRevoke) => void;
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
      title={t.revokeSheetTitle}
      closeLabel={t.cancel}
    >
      {pending === null ? null : (
        <>
          <AppText>{t.revokeConfirm(pending.role, pending.user.email)}</AppText>
          {failure === null ? null : (
            <AppText tone="danger" role="alert">
              {failure}
            </AppText>
          )}
          <Button
            label={t.revokeSubmit}
            busy={busy}
            testID="revoke-submit"
            onPress={() => {
              setBusy(true);
              setFailure(null);
              revokeRole(pending.user.userId, pending.role, request)
                .then(() => {
                  onRevoked(pending);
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

/** The server's own message when it answered, such as the refusal to revoke the last owner. */
function describeFailure(error: unknown): string {
  if (error instanceof NetworkError) return t.offline;
  if (error instanceof ApiError) return error.message;
  return t.actionFailed;
}

const styles = StyleSheet.create({
  toolbar: { gap: space.md },
  toolbarWide: { flexDirection: "row", alignItems: "flex-end" },
  searchWide: { flex: 1 },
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
  email: { fontFamily: fontFamily.medium },
  roles: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, marginTop: space.xs },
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
  focused: {
    outlineColor: colors.focus,
    outlineStyle: "solid",
    outlineWidth: focusRing.width,
    outlineOffset: focusRing.offset,
  },
  pager: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  roleGroup: { gap: space.xs },
  roleOptions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  option: {
    minHeight: space.xxl,
    justifyContent: "center",
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: borderWidth.thin,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  optionSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionLabel: { color: colors.primary },
  optionSelectedLabel: { color: colors.onPrimary },
});
