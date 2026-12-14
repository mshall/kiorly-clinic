import { clinicVerticalAdapter } from "./clinic.adapter";
import { dentalVerticalAdapter } from "./dental.adapter";
import { labVerticalAdapter } from "./lab.adapter";
import { nursingVerticalAdapter } from "./nursing.adapter";
import { pharmacyVerticalAdapter } from "./pharmacy.adapter";
import { radiologyVerticalAdapter } from "./radiology.adapter";
import {
  ON05_IMPORT_ENTITIES,
  type MhVerticalId,
  type On05ImportEntity,
  type VerticalAdapterStub,
} from "./vertical-adapter.types";

export type { MhVerticalId, On05ImportEntity, SampleMappingHint, VerticalAdapterStub } from "./vertical-adapter.types";
export { ON05_IMPORT_ENTITIES } from "./vertical-adapter.types";

export const MH_VERTICAL_ADAPTERS: readonly VerticalAdapterStub[] = [
  clinicVerticalAdapter,
  pharmacyVerticalAdapter,
  labVerticalAdapter,
  dentalVerticalAdapter,
  radiologyVerticalAdapter,
  nursingVerticalAdapter,
] as const;

export function getVerticalAdapter(vertical: MhVerticalId): VerticalAdapterStub | undefined {
  return MH_VERTICAL_ADAPTERS.find((a) => a.vertical === vertical);
}

export function listScaffoldVerticals(): MhVerticalId[] {
  return MH_VERTICAL_ADAPTERS.filter((a) => a.status === "SCAFFOLD").map((a) => a.vertical);
}

/** Every importJobEntityHint must be a known ON-05 ImportEntity. */
export function assertOn05Vocabulary(adapters: readonly VerticalAdapterStub[] = MH_VERTICAL_ADAPTERS): void {
  const allowed = new Set<string>(ON05_IMPORT_ENTITIES);
  for (const a of adapters) {
    if (a.status !== "SCAFFOLD") {
      throw new Error(`unexpected_adapter_status:${a.vertical}:${a.status}`);
    }
    if (a.requiredEntities.length === 0) {
      throw new Error(`missing_required_entities:${a.vertical}`);
    }
    if (a.sampleMappingHints.length === 0) {
      throw new Error(`missing_mapping_hints:${a.vertical}`);
    }
    for (const hint of a.importJobEntityHints) {
      if (!allowed.has(hint)) {
        throw new Error(`invalid_on05_entity:${a.vertical}:${hint}`);
      }
    }
  }
}
