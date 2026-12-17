// Authoring helpers. A localized string is T(ar, en, fr, es). Labels are written as {{l:key}} and are replaced at build time with
// the label the user actually sees in that locale (and edition), so no control name is ever typed by hand.
export const T = (ar, en, fr, es) => ({ ar, en, fr, es });
export const ALL_DEVICES = ["desktop", "tablet", "phone"];
