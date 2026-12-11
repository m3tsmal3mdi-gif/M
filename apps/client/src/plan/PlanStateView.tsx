import type { ReactNode } from "react";

import { StatePanel, defaultStateTitles } from "../components";
import { portalTexts } from "../portal/portal-texts";
import type { Plan, PlanState } from "./plan";

/** The plan's loading, offline and error states (article 29); the plan itself when it is ready. */
export function PlanStateView({
  state,
  reload,
  children,
}: {
  state: PlanState;
  reload: () => void;
  children: (plan: Plan) => ReactNode;
}) {
  if (state.status === "ready") return children(state.plan);
  return (
    <StatePanel
      status={state.status}
      title={defaultStateTitles[state.status]}
      message={undefined}
      action={
        state.status === "loading"
          ? undefined
          : { label: portalTexts.states.retry, onPress: reload }
      }
    />
  );
}
