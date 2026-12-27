import { readFileSync } from 'node:fs';
import { runReadOnlyPsql } from './scratch-db-guard.mjs';

export const TOOL_VERSION = '1.0.0';
export const EXIT = Object.freeze({ OK: 0, FAIL: 1, USAGE: 2 });
export const OWNERS = ['PLATFORM', 'MARKETPLACE', 'PROVIDER', 'ALL'];

const stub = () => { throw new Error('not implemented'); };
export function canonical(v) { stub(); }
export function sha256hex(s) { stub(); }
export function isValidReport(m) { stub(); }
export function stripSqlComments(s) { stub(); }
export function parseSqlCatalog(s) { stub(); }
export function parseSchemaCatalog(s) { stub(); }
export function parseTableListText(s) { stub(); }
export function loadOwners(o) { stub(); }
export function validateExceptions(j, o, d) { stub(); }
export function runDiff(o, deps = {}) { return { code: EXIT.FAIL, error: 'not implemented' }; }
export function main(argv = process.argv.slice(2), io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }, deps = {}) { return EXIT.USAGE; }
void readFileSync; void runReadOnlyPsql;
