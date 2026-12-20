/**
 * Contract boundary. The vendored @kiorly/contracts (1.88.0) and @kiorly/engines (0.26.0) packages still validate some values, field
 * names and headers with the previous brand spelling. Every other file in this repo uses the Kiorly names and crosses the boundary
 * only through this file. It is the ONLY place where the previous spelling is written (plain text, never escaped or split), so a
 * naming inventory lists it. Delete the pairs when the Clinic consumes the contracts 2.0.0 / engines 1.0.0 releases
 * (external owner: the libs cutover). Database labels are NOT handled here: the Prisma schema maps them with @map / @@map.
 */
import { CONTROL_PLANE_PRODUCT_KEY_HEADER, INTAKE_ENROLMENT_HEADER } from "@kiorly/contracts";

const PAIRS: ReadonlyArray<readonly [string, string]> = [
  // booking channel / consent channel / safety-alert recipients / lab order source and issuer kind (contracts event enums)
  ["KIORLY_MARKETPLACE", "KIOREX_MARKETPLACE"],
  ["KIORLY_WHATSAPP", "KIOREX_WHATSAPP"],
  ["KIORLY_VAULT", "KIOREX_VAULT"],
  ["KIORLY_BOOKING", "KIOREX_BOOKING"],
  ["KIORLY_OPS", "KIOREX_OPS"],
  ["KIORLY_TELEMEDICINE", "KIOREX_TELEMEDICINE"],
  // the producing system named in event envelopes and partner payloads
  ["KIORLY", "KIOREX"],
  // aggregate type constant of REVIEW_REPLY_POSTED
  ["KiorlyReview", "KiorexReview"],
];
const TO_WIRE = new Map(PAIRS);
const FROM_WIRE = new Map(PAIRS.map(([a, b]) => [b, a] as const));

/** Kiorly value -> the spelling the pinned contract schemas validate (identity for every other value). */
export const toWire = <T extends string>(v: T): T => (TO_WIRE.get(v) as T | undefined) ?? v;
/** A value received from a partner on the pinned contracts -> the Kiorly value (identity for every other value). */
export const fromWire = <T extends string>(v: T): T => (FROM_WIRE.get(v) as T | undefined) ?? v;

/** REVIEW_REPLY_POSTED payload field that carries the Kiorly review id (contracts 1.88.0 spelling). */
export const REVIEW_REPLY_REVIEW_ID_FIELD = "kiorexReviewId";

/** Signed-request headers as the pinned contract defines them (a contracts bump changes these with no code edit here). */
export const PRODUCT_KEY_HEADER: string = CONTROL_PLANE_PRODUCT_KEY_HEADER;
export const ENROLMENT_HEADER: string = INTAKE_ENROLMENT_HEADER;

/**
 * Flag keys the pinned contracts catalogue (flags/catalogue.json) still publishes with the previous spelling. The registry keeps these
 * two keys as the catalogue spells them (the drift test compares them); a Kiorly-spelled key from a client or the snapshot is resolved here.
 */
const CONTRACT_FLAG_KEYS: Readonly<Record<string, string>> = Object.freeze({
  "clinic.kiorly_listing": "clinic.kiorex_listing",
  "nurse.individual_kiorly_listing": "nurse.individual_kiorex_listing",
});
export const contractFlagKey = (key: string): string => CONTRACT_FLAG_KEYS[key] ?? key;
/** A platform parent flag key as the pinned contracts catalogue spells it (`kiorex.<name>`) -> the Kiorly key the platform serves (`kiorly.<name>`). */
export const platformParentKey = (key: string): string => (key.startsWith("kiorex.") ? `kiorly.${key.slice("kiorex.".length)}` : key);

/** File name of the provider-onboarding OpenAPI document inside the pinned @kiorly/contracts package. */
export const PROVIDER_ONBOARDING_SPEC_FILE = "kiorex-provider-onboarding.v1.openapi.json";

/** The /vertical/v1 hold channel of the Kiorly app: validated by the contracts VerticalBookingHeld schema (enum), so it is the wire spelling until contracts 2.0.0. */
export const HOLD_CHANNEL_KIORLY_APP = "KIOREX_APP" as const;
