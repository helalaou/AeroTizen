import { useStore } from "../../shared/hooks/useStore";
import type { Store } from "../../shared/state/createStore";
import { zonedDate } from "../../shared/time/zonedDate";

export const useClockHour = (time: Store<number>, timeZone: string) => zonedDate(useStore(time), timeZone).getHours();
