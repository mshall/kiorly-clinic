import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BookingSource } from "@prisma/client";
import { isMarketplacePatientBooking } from "./booking-source.contract";
import { isMarketplacePatientBooking as viaCancel } from "./kiorly-clinic-cancel";

const KIORLY = new Set<BookingSource>([BookingSource.KIORLY_MARKETPLACE, BookingSource.KIORLY_WHATSAPP, BookingSource.CLINIC_LINK]);

test("W417: the public-surface predicate is true exactly for the three Kiorly patient sources, and the re-export is the same function", () => {
  for (const s of Object.values(BookingSource)) assert.equal(isMarketplacePatientBooking(s), KIORLY.has(s), s);
  assert.equal(viaCancel, isMarketplacePatientBooking);
});

test("W417: messaging reaches the appointments module only through its public-surface contract file, never the private cancel file", () => {
  const src = readFileSync(join(__dirname, "..", "messaging", "appointment-outbox.service.ts"), "utf8");
  assert.match(src, /from "\.\.\/appointments\/booking-source\.contract"/);
  assert.doesNotMatch(src, /appointments\/kiorly-clinic-cancel/);
});
