/**
 * G01 security-privacy lane: static scanners behind three testing prohibitions (normal interfaces only, no offensive testing, no real customer access).
 * Pure functions over file text; the repo walk and the shrink-only allowlists live in g01-security-guards.node.test.ts.
 * Synthetic and loopback only: nothing here sends traffic, and nothing names a customer, tenant or credential.
 */

/** Offensive-security tool names. A test, script, workflow or tool file that names one is a violation. Defensive static scanners (gitleaks, semgrep, npm audit) are not in this list. */
const OFFENSIVE_TOOLS = /\b(sqlmap|nmap|masscan|hydra|metasploit|msfconsole|msfvenom|nikto|gobuster|dirbuster|ffuf|wfuzz|nuclei|burpsuite|burp suite|zaproxy|zap-baseline|zap-full-scan|hashcat|john the ripper|slowloris|hping3|aircrack)\b/i;

export function scanOffensiveTooling(file: string, text: string): string[] {
  const out: string[] = [];
  text.split("\n").forEach((line, i) => { const m = OFFENSIVE_TOOLS.exec(line); if (m) out.push(`${file}:${i + 1}: offensive tool "${m[1]}"`); });
  return out;
}

/** A line that performs or builds a request. */
const REQUEST_VERB = /\b(curl|wget)\b|\bfetch\s*\(|\baxios\b|\bgot\s*\(|\bhttps?\.(get|request)\b|\bpage\.goto\b|\brequest\.(get|post|put|patch|delete)\b|\bsupertest\b/;
const URL_HOST = /https?:\/\/([a-z0-9.-]+)/gi;
/** Hosts that can carry real customer or patient data: Kiorly production hosts (any kiorly host that is not a test, staging, demo or sandbox host) and raw cloud front doors. */
export function isRealCustomerHost(host: string): boolean {
  const h = host.toLowerCase();
  if (/(^|\.)kiorly\.(com|app|io|eg)$/.test(h)) return !/(^|\.)(test|staging|demo|sandbox)\./.test(h);
  return /cloudfront\.net$|awsapprunner\.com$|(^|\.)execute-api\.[a-z0-9-]+\.amazonaws\.com$|\.elb\.amazonaws\.com$/.test(h);
}

export function scanRealCustomerAccess(file: string, text: string): string[] {
  const out: string[] = [];
  text.split("\n").forEach((line, i) => {
    if (!REQUEST_VERB.test(line)) return;
    for (const m of line.matchAll(URL_HOST)) if (isRealCustomerHost(m[1])) out.push(`${file}:${i + 1}: request to a real customer host ${m[1]}`);
  });
  return out;
}

const RAW_NETWORK_IMPORT = /(?:from\s*|require\(\s*)["'](?:node:)?(net|dgram|tls|http2)["']/;
const CHILD_PROCESS_IMPORT = /(?:from\s*|require\(\s*)["'](?:node:)?child_process["']/;
/** Which restricted capability a test file imports. Used with a shrink-only allowlist: a new test may drive the app only through its normal interfaces. */
export function restrictedImports(text: string): Array<"raw-network" | "child-process"> {
  const out: Array<"raw-network" | "child-process"> = [];
  if (RAW_NETWORK_IMPORT.test(text)) out.push("raw-network");
  if (CHILD_PROCESS_IMPORT.test(text)) out.push("child-process");
  return out;
}
