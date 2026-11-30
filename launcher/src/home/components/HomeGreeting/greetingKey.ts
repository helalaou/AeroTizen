const MORNING_START_HOUR = 5;
const AFTERNOON_START_HOUR = 12;
const EVENING_START_HOUR = 18;

export const getGreetingKey = (hour: number) => {
  if (hour >= EVENING_START_HOUR || hour < MORNING_START_HOUR) {
    return "home.greetingEvening";
  }
  if (hour >= AFTERNOON_START_HOUR) {
    return "home.greetingAfternoon";
  }
  return "home.greetingMorning";
};
