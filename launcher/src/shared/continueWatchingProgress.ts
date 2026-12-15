import type { ContinueItem } from "../contracts/launcher";

const MIN_PLAYBACK_SECONDS = 1;
const FULL_PERCENT = 100;

export const getContinueProgress = ({ duration, playback }: Pick<ContinueItem, "duration" | "playback">) =>
  duration > 0 && playback >= MIN_PLAYBACK_SECONDS ? Math.min(FULL_PERCENT, (playback / duration) * FULL_PERCENT) : 0;
