import { useRef } from "preact/hooks";

import type { ContinueItem } from "../../../contracts/launcher";
import { useStoreSelector } from "../../../shared/hooks/useStore";
import type { HomeEnvironment } from "../../types";

const programmeKey = (item: ContinueItem) => "continue:" + item.key;

export const useFocusedProgramme = (env: HomeEnvironment, items: readonly ContinueItem[], remember = true) => {
  const selected = useStoreSelector(env.state, (state) => state.selected);
  const last = useRef("");
  const focused = items.find((item) => programmeKey(item) === selected);
  if (focused) {
    last.current = programmeKey(focused);
    return focused;
  }
  return remember ? (items.find((item) => programmeKey(item) === last.current) ?? items[0]) : undefined;
};
