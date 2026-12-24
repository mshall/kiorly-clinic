// Per-device configuration lives OUTSIDE every repository (default ~/.kiorly-local-ci/config.json): repo slugs, local clone paths and
// worktree root are private to the device. The repository ships only config.example.json with placeholders.
import fs from 'node:fs';
import path from 'node:path';
import { canonical, sha256, home, KCI_VERSION } from './util.mjs';

export const loadConfig = (h = home()) => { try { return JSON.parse(fs.readFileSync(path.join(h, 'config.json'), 'utf8')); } catch (e) { throw new Error(`config unreadable at ${path.join(h, 'config.json')}: ${e.message}`); } };
export function profileFor(cfg, repo) { const p = cfg.repos?.[repo]; if (!p) throw new Error(`repo not configured: ${repo}`); return p; }
/** Version of the rules a result was produced under: profile + runner version. A change invalidates every earlier evidence record. */
export const configVersion = (profile) => sha256(canonical({ kci: KCI_VERSION.split('.')[0], profile })).slice(0, 16);
