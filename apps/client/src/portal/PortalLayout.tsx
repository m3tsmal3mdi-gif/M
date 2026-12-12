import { Redirect, usePathname } from "expo-router";
import { createContext, useContext, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { NetworkError } from "../auth/api";
import type { Role } from "../auth/roles";
import { useSession, type Session } from "../auth/session";
import { demoRole } from "../demo/demo";
import { AppText, Screen } from "../components";
import { useDeviceClass } from "../theme/layout";
import { colors, space } from "../theme/tokens";
import { hrefOf, itemAt } from "./navigation";
import { interfaceName, PortalHeader } from "./PortalHeader";
import { PortalNav } from "./PortalNav";
import { PortalPage } from "./PortalPage";
import { ModuleSheet } from "../student/ModuleSheet";
import { MenuButton, StudentMenu } from "../student/StudentMenu";
import type { ModuleKey } from "../student/student-texts";
import { portalTexts } from "./portal-texts";

const texts = portalTexts;

interface PortalContextValue {
  role: Role;
  session: Session;
}

const PortalContext = createContext<PortalContextValue | null>(null);

/** The signed-in interface and its session, for the pages inside the portal shell. */
export function usePortal(): PortalContextValue {
  const value = useContext(PortalContext);
  if (value === null) throw new Error("usePortal must be used inside PortalLayout");
  return value;
}

/**
 * Everything after sign-in (T01-12): checks the session, then draws the header, the navigation
 * and the open page. The server stays the authority on what each interface may do; hiding an
 * item here is only presentation.
 */
export function PortalLayout({ role, children }: { role: Role; children: ReactNode }) {
  const { state, signOut, recheck } = useSession();
  const pathname = usePathname();
  const deviceClass = useDeviceClass();
  const [signingOut, setSigningOut] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  // The interface to open on the sign-in screen after signing out to switch (D-013).
  const [switchTo, setSwitchTo] = useState<Role | null>(null);
  // The student's menu and the module it opened (12-12-2026).
  const [menuOpen, setMenuOpen] = useState(false);
  const [module, setModule] = useState<ModuleKey | null>(null);

  if (state.status === "checking") {
    return (
      <Screen
        title={interfaceName(role)}
        status="loading"
        stateMessage={texts.states.checkingSession}
      />
    );
  }
  if (state.status === "failed") {
    return (
      <Screen
        title={interfaceName(role)}
        status="error"
        stateMessage={texts.states.invalidSession}
        stateAction={{ label: texts.states.retry, onPress: recheck }}
      />
    );
  }
  if (state.status === "signed-out") {
    return <Redirect href={switchTo === null ? "/" : `/?role=${switchTo}`} />;
  }

  const { session } = state;
  const item = itemAt(pathname);
  // The address names another interface than the session's: open the same page there if it has
  // it, or its home page.
  if (session.role !== role) {
    const kept = item?.roles.includes(session.role) === true;
    return <Redirect href={hrefOf(session.role, kept ? item : { segment: "" })} />;
  }

  const leave = (target: Role | null) => {
    setSigningOut(true);
    setFailure(null);
    setSwitchTo(target);
    signOut()
      .catch((error: unknown) => {
        setSwitchTo(null);
        setFailure(
          error instanceof NetworkError ? texts.states.signOutOffline : texts.states.signOutFailed,
        );
      })
      .finally(() => {
        setSigningOut(false);
      });
  };

  const phone = deviceClass === "phone";
  // The student has a single page and a menu, not a navigation bar (12-12-2026).
  const student = role === "student";
  const allowed = item === null || item.roles.includes(role);
  return (
    <PortalContext.Provider value={{ role, session }}>
      <View style={styles.root} testID="portal-shell">
        <PortalHeader
          session={session}
          deviceClass={deviceClass}
          signingOut={signingOut}
          onSignOut={() => {
            leave(null);
          }}
          onSwitch={leave}
          menu={
            student ? (
              <MenuButton
                onPress={() => {
                  setMenuOpen(true);
                }}
              />
            ) : undefined
          }
        />
        {demoRole() === null ? null : (
          <View style={styles.demo} testID="demo-banner">
            <AppText style={styles.demoText}>{texts.demoBanner}</AppText>
          </View>
        )}
        {failure === null ? null : (
          <View style={styles.failure}>
            <AppText tone="danger" role="alert">
              {failure}
            </AppText>
          </View>
        )}
        <View style={styles.body}>
          {phone || student ? null : (
            <PortalNav role={role} active={item?.key ?? null} placement="side" />
          )}
          <View style={styles.content}>
            {allowed ? (
              children
            ) : (
              // An item of another interface, reached by its address: the API would refuse it.
              <PortalPage title={item.label} status="forbidden" />
            )}
          </View>
        </View>
        {phone && !student ? (
          <PortalNav role={role} active={item?.key ?? null} placement="bottom" />
        ) : null}
        {student ? (
          <>
            <StudentMenu
              open={menuOpen}
              onClose={() => {
                setMenuOpen(false);
              }}
              onChoose={setModule}
            />
            <ModuleSheet
              module={module}
              signingOut={signingOut}
              onClose={() => {
                setModule(null);
              }}
              onSignOut={() => {
                setModule(null);
                leave(null);
              }}
            />
          </>
        ) : null}
      </View>
    </PortalContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1, flexDirection: "row" },
  content: { flex: 1 },
  demo: {
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    backgroundColor: colors.warningSurface,
  },
  demoText: { textAlign: "center" },
  failure: {
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    backgroundColor: colors.dangerSurface,
  },
});
