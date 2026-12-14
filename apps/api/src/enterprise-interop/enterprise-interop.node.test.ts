import assert from "node:assert/strict"; import { describe, it } from "node:test";
import { buildAdtA04Message } from "./hl7-v2-synthetic.adapter";
import { listIntegrationContracts } from "./integration-contracts.core";
describe("interop", () => { it("ADT", () => { const m = buildAdtA04Message({ id:"p", mrn:"M", firstNameEn:"A", lastNameEn:"B", firstNameAr:null, lastNameAr:null, dob:null, gender:"F", phone:"", email:null }); assert.match(m,/ADT\^A04/); });
it("contracts not certified", () => { for (const c of listIntegrationContracts()) assert.equal(c.partnerCertified,false); }); });
