import { createContext, useContext } from "react";
import { useAgents, type AgentsStore } from "./agents";

type AgentsState = ReturnType<AgentsStore["getState"]>;

/** Which agents the office panels show: the live store, or a replay's (History). */
export const ShownStore = createContext<AgentsStore>(useAgents);

/** Like `useAgents`, but reads the store the panels show right now. */
export function useShown<T>(selector: (s: AgentsState) => T): T {
  return useContext(ShownStore)(selector);
}
