const PROGRAMME_KEY_PREFIX = "continue:";

export const createProgrammeMemory = () => {
  let last: string | undefined;
  return {
    remember(selected: string) {
      if (selected.startsWith(PROGRAMME_KEY_PREFIX)) {
        last = selected;
      }
    },
    recall(row: readonly string[]) {
      return last !== undefined && row.includes(last) ? last : undefined;
    },
  };
};
