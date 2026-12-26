export const getClockTimeZone = (timeZoneSetting: string, weatherTimeZone: string) =>
  timeZoneSetting === "weather" ? weatherTimeZone : "";
