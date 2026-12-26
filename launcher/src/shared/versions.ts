const VERSION = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;

export const isVersion = (value: unknown): value is string => typeof value === "string" && VERSION.test(value);

export const isNewerVersion = (candidate: string, current: string) => {
  const left = candidate.split(".").map(Number);
  const right = current.split(".").map(Number);
  const different = left.findIndex((part, index) => part !== right[index]);
  return different !== -1 && left[different] > right[different];
};
