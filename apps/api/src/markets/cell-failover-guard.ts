/**
 * Cross-market failover guard for protected records (G01 regional-portability lane).
 * Default is DENY: a protected record (tenant clinical, patient, billing or audit data) never moves to another deployment cell unless a
 * recorded authorization names exactly this source and target cell, carries a decision id, an approver and a legal basis reference, and is
 * inside its validity window. This module only EVALUATES; it never creates an authorization, never calls a cloud API and never moves data.
 * Nothing in the repo performs a runtime cell failover today (see `scanForCellReassignment` and its test); any future failover path must call
 * `evaluateCellFailover` first. Authorizations themselves are founder or legal decisions and are never produced by code.
 */
import type { DataCellsRegistry } from "./data-cells";

export type CellFailoverAuthorization = {
  decisionId: string;
  approvedBy: string;
  legalBasisRef: string;
  fromCell: string;
  toCell: string;
  approvedAtUtc: string;
  expiresAtUtc: string;
};
export type CellFailoverRequest = {
  fromCell: string;
  toCell: string;
  /** PROTECTED = tenant, patient, clinical, billing or audit records. NON_PROTECTED = public static assets. */
  recordClass: "PROTECTED" | "NON_PROTECTED";
  authorization?: CellFailoverAuthorization | null;
  now?: Date;
};

const nonEmpty = (s: unknown): s is string => typeof s === "string" && s.trim().length > 0;

export function evaluateCellFailover(req: CellFailoverRequest, registry: Pick<DataCellsRegistry, "cells">): { allowed: boolean; reason: string } {
  const deny = (reason: string) => ({ allowed: false, reason });
  if (!registry.cells[req.fromCell]) return deny(`unknown source cell ${req.fromCell}`);
  if (!registry.cells[req.toCell]) return deny(`unknown target cell ${req.toCell}`);
  if (req.fromCell === req.toCell) return { allowed: true, reason: "same cell, not a failover" };
  if (req.recordClass === "NON_PROTECTED") return { allowed: true, reason: "non-protected assets are not covered by this guard" };
  const a = req.authorization;
  if (!a) return deny("protected records need a recorded cross-cell authorization");
  if (a.fromCell !== req.fromCell || a.toCell !== req.toCell) return deny("authorization does not name this exact source and target cell");
  if (!nonEmpty(a.decisionId) || !nonEmpty(a.approvedBy) || !nonEmpty(a.legalBasisRef)) return deny("authorization is missing decision id, approver or legal basis");
  const from = Date.parse(a.approvedAtUtc);
  const to = Date.parse(a.expiresAtUtc);
  const now = (req.now ?? new Date()).getTime();
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return deny("authorization window is invalid");
  if (now < from || now >= to) return deny("authorization is outside its validity window");
  return { allowed: true, reason: "recorded, scoped, unexpired authorization" };
}

/** Static check for the only runtime failover path in this codebase: updating a tenant's deployment cell after creation. Returns one entry per offending call. */
export function scanForCellReassignment(source: string): string[] {
  const hits: string[] = [];
  const re = /\.tenant\.(update|updateMany|upsert)\s*\(/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    const window = source.slice(m.index, m.index + 600);
    if (/deploymentCell/.test(window)) hits.push(`tenant.${m[1]} touches deploymentCell`);
  }
  return hits;
}
