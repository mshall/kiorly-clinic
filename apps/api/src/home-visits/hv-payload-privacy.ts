// Test-only helper: does a string value of an outbox payload leak an address or a coordinate?
// A legitimate ISO date-time (e.g. enRouteAt "2026-12-26T13:55:31.317Z") can contain "31.3xx" in its seconds and
// milliseconds, so strict ISO date-times are removed first; a decimal number is then only a leak when it is a whole
// token (not part of a longer number) in the Cairo coordinate bands.
const ISO_DATE_TIME = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/g;
const COORDINATE_TOKEN = /(?<![\d.])(?:30\.0\d*|31\.3\d*)(?!\d)/;

export function stringLeaksLocation(value: string): boolean {
  if (/Example/.test(value)) return true;
  return COORDINATE_TOKEN.test(value.replace(ISO_DATE_TIME, " "));
}
