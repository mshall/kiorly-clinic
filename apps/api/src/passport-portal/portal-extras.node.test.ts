import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { entitlementMatrix, isEntitled, PORTAL_FEATURES, PORTAL_TIERS } from "./portal-entitlements.core";
import { normaliseBooking, normalisePhysicians, normaliseSocial, publicSocial, vcard, whatsappLink } from "./portal-extras.core";

describe("portal extras", () => {
  it("physicians: trimmed, bounded, clinicianId kept for server use only", () => {
    const r = normalisePhysicians([{ name: " Dr Test ", specialty: "Cardiology", clinicianId: "c1" }]);
    assert.ok(r.ok && r.value[0]!.name === "Dr Test");
    assert.equal(normalisePhysicians([{ name: "", specialty: "x" }]).ok, false);
    assert.equal(normalisePhysicians(Array.from({ length: 21 }, () => ({ name: "a", specialty: "b" }))).ok, false);
    assert.equal(normalisePhysicians("x").ok, false);
  });
  it("whatsapp number and social links: only known networks on their own hosts over https", () => {
    assert.equal(whatsappLink("+20 100-123 4567"), "https://wa.me/201001234567");
    assert.equal(whatsappLink("12"), null);
    const ok = normaliseSocial({ whatsapp: "+201001234567", instagram: "https://www.instagram.com/clinic" });
    assert.ok(ok.ok);
    const pub = publicSocial((ok as { value: Record<string, string> }).value);
    assert.equal(pub.whatsapp, "https://wa.me/201001234567"); assert.deepEqual(pub.links.map((l) => l.network), ["instagram"]);
    for (const bad of [{ instagram: "http://instagram.com/x" }, { instagram: "https://instagram.com.evil.test/x" }, { facebook: "javascript:alert(1)" }, { myspace: "https://x.test" }, { instagram: "https://u:p@instagram.com/x" }]) assert.equal(normaliseSocial(bad).ok, false, JSON.stringify(bad));
  });
  it("booking url must be relative or on a registered host", () => {
    assert.ok(normaliseBooking({ enabled: true, url: "/book/x" }, []).ok);
    assert.ok(normaliseBooking({ enabled: true, url: "https://book.clinic.test/a" }, ["book.clinic.test"]).ok);
    for (const u of ["https://evil.test/a", "//evil.test", "http://book.clinic.test/a", "/\\evil"]) assert.equal(normaliseBooking({ url: u }, ["book.clinic.test"]).ok, false, u);
  });
  it("digital card carries the organisation, a plain phone and the page URL only, and escapes injection", () => {
    const v = vcard({ displayName: "Al Noor, Clinic;\nEND:VCARD", phone: "+20 100 123 4567", url: "https://x.test/p/noor" });
    assert.match(v, /^BEGIN:VCARD/); assert.equal(v.split("\r\n").filter((l) => l === "END:VCARD").length, 1); assert.match(v, /TEL;TYPE=WORK:\+201001234567/);
    assert.equal(vcard({ displayName: "A", phone: "call me", url: "https://x.test" }).includes("TEL"), false);
  });
  it("entitlements: patient-facing and basic portal features are free; advanced ones are configurable and default off", () => {
    for (const f of ["basic_page", "print_qr", "digital_card", "booking_button", "physicians"] as const) assert.equal(isEntitled(f), true);
    for (const f of ["custom_domain", "embedded_widget", "remove_powered_by", "advanced_branding"] as const) assert.equal(isEntitled(f), false);
    assert.equal(isEntitled("custom_domain", ["custom_domain"]), true);
    assert.equal(entitlementMatrix().length, PORTAL_FEATURES.length);
    assert.ok(Object.values(PORTAL_TIERS).every((t) => t === "FREE" || t === "CONFIGURABLE"));
  });
});
