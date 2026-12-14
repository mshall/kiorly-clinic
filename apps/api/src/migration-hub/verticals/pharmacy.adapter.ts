import type { VerticalAdapterStub } from "./vertical-adapter.types";

/** PHARMACY vertical adapter — SCAFFOLD. */
export const pharmacyVerticalAdapter: VerticalAdapterStub = {
  vertical: "PHARMACY",
  status: "SCAFFOLD",
  requiredEntities: [
    "patients",
    "products",
    "lots",
    "suppliers",
    "sales",
    "returns",
    "opening_balances",
    "staff",
  ],
  sampleMappingHints: [
    { sourceAlias: "sku", targetField: "productCode" },
    { sourceAlias: "barcode", targetField: "gtin" },
    { sourceAlias: "batch_no", targetField: "lotNumber" },
    { sourceAlias: "expiry", targetField: "expiryDate", notesEn: "Never invent expiry" },
    { sourceAlias: "qty_on_hand", targetField: "quantityOnHand" },
  ],
  importJobEntityHints: ["PATIENTS", "PRICE_LIST", "STAFF"],
};
