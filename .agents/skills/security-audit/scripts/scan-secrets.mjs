#!/usr/bin/env node
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const FORBIDDEN_TRACKED_FILES = [
  /(?:^|\/)\.env(?:\.(?!example$|sample$)[^/]+)?$/i,
  /(?:^|\/)token\.json$/i,
];

const PATTERNS = [
  { name: 'Google OAuth Access Token', regex: /\bya29\.[A-Za-z0-9._-]{20,}/g },
  { name: 'Google OAuth Refresh Token', regex: /\b1\/\/[0-9A-Za-z_-]{20,}/g },
  { name: 'Telegram Bot Token', regex: /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/g },
  { name: 'MongoDB Atlas URI con credenciales', regex: /mongodb\+srv:\/\/[^:\s${}<>"']+?:[^@\s${}<>"']+?@/gi },
  { name: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'GitHub PAT', regex: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g },
  { name: 'Private Key PEM', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  {
    name: 'Hardcoded JWT Secret (sin placeholder env)',
    regex: /^(?:security\.)?jwt\.secret\s*=\s*(?!\$\{)([A-Za-z0-9+/=_-]{32,})/gm,
  },
  {
    name: 'Hardcoded WeatherAPI Key (sin placeholder env)',
    regex: /^weatherapi\.api-key\s*=\s*(?!\$\{)([a-f0-9]{20,})/gim,
  },
];

const IGNORE_CONTENT_FILES = [
  /\.env\.example$/i,
  /scan-secrets\.mjs$/i,
  /file-guard\.mjs$/i,
  /\.svg$/i,
  /\.png$/i,
  /\.jpg$/i,
  /\.jpeg$/i,
  /\.ico$/i,
  /\.gz$/i,
  /\.jar$/i,
  /\.lock$/i,
  /package-lock\.json$/i,
];

function getTrackedFiles() {
  const out = execSync('git ls-files', { encoding: 'utf8' });
  return out
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((f) => f && fs.existsSync(f));
}

function redact(match) {
  if (match.length <= 10) return '***REDACTED***';
  return `${match.slice(0, 6)}...${match.slice(-4)}`;
}

const trackedFiles = getTrackedFiles();
const findings = [];

for (const file of trackedFiles) {
  const normalized = file.replace(/\\/g, '/');

  for (const forbidden of FORBIDDEN_TRACKED_FILES) {
    if (forbidden.test(normalized)) {
      findings.push({
        file: normalized,
        line: 0,
        type: 'Archivo sensible trackeado en Git',
        sample: path.basename(normalized),
      });
    }
  }

  if (IGNORE_CONTENT_FILES.some((re) => re.test(normalized))) {
    continue;
  }

  let content;
  try {
    content = fs.readFileSync(file, 'utf8');
  } catch {
    continue;
  }

  const lines = content.split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const pat of PATTERNS) {
      pat.regex.lastIndex = 0;
      const m = pat.regex.exec(line);
      if (m) {
        findings.push({
          file: normalized,
          line: idx + 1,
          type: pat.name,
          sample: redact(m[0]),
        });
      }
    }
  });
}

if (findings.length === 0) {
  console.log(`OK: ${trackedFiles.length} archivos trackeados escaneados sin secretos ni archivos prohibidos.`);
  process.exit(0);
}

console.log(`ALERTA: Se detectaron ${findings.length} hallazgo(s) de seguridad en archivos trackeados:\n`);
for (const f of findings) {
  const loc = f.line > 0 ? `${f.file}:${f.line}` : f.file;
  console.log(`  - ${loc} [${f.type}] (${f.sample})`);
}
console.log('\nRecomendación: remover de Git, usar variables de entorno (${ENV_VAR}) o Render Secret Files y rotar credenciales.');
process.exit(1);
