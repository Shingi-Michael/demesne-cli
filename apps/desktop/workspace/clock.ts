/// Times of day as this computer says them, the same on every surface:
/// "5:00 pm" where the clock has twelve hours, "17:00" where it has twenty-four.
export const clockWords = (at: string | number | Date) =>
  new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).replace(/\s?([AP])M$/i, (_, half: string) => ` ${half.toLowerCase()}m`);

/// A routine's when as the daemon keeps it ("Weekdays · 9:00 and 17:00"), in this computer's clock.
export const whenInClock = (when: string) =>
  when.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, hour: string, minute: string) => clockWords(new Date(2000, 0, 1, Number(hour), Number(minute))));
