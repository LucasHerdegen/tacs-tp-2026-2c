#!/usr/bin/env node
import path from 'node:path';
import {
  extractTargetPath,
  extractWrittenContent,
  readStdinJson,
  writeJson,
} from './_common.mjs';

const SECRET_PATTERNS = [
  { name: 'Google OAuth Access Token', regex: /\bya29\.[A-Za-z0-9._-]{20,}/ },
  { name: 'Google OAuth Refresh Token', regex: /\b1\/\/[0-9A-Za-z_-]{20,}/ },
  { name: 'Telegram Bot Token', regex: /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/ },
  { name: 'MongoDB Atlas URI con credenciales', regex: /mongodb\+srv:\/\/[^:\s${}]+:[^@\s${}]+@/i },
  { name: 'AWS Access Key', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'GitHub PAT', regex: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { name: 'Private Key PEM', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
];

const EXEMPT_SECRET_FILES = [
  /\.env\.example$/i,
  /scan-secrets\.mjs$/i,
  /file-guard\.mjs$/i,
];

function isProtectedSecretFile(filePath) {
  const base = path.basename(filePath).toLowerCase();
  if (base === '.env' || base === 'token.json') return true;
  if (base.startsWith('.env.') && !base.endsWith('.example') && !base.endsWith('.sample')) {
    return true;
  }
  return false;
}

function isGeneratedPath(filePath) {
  const normalized = filePath.replace(/\\/g, '/').toLowerCase();
  return (
    normalized.includes('/backend/target/') ||
    normalized.includes('/frontend/dist/') ||
    normalized.includes('/node_modules/')
  );
}

try {
  const payload = await readStdinJson();
  const args = payload?.toolCall?.args || {};
  const targetPath = extractTargetPath(args);
  const content = extractWrittenContent(args);

  if (targetPath && isProtectedSecretFile(targetPath)) {
    writeJson({
      decision: 'deny',
      reason: `Bloqueado por seguridad: no se permite modificar archivos con secretos o sesiones OAuth (${path.basename(targetPath)}). Usá .env.example o variables de entorno.`,
    });
    process.exit(0);
  }

  if (targetPath && isGeneratedPath(targetPath)) {
    writeJson({
      decision: 'deny',
      reason: `Bloqueado: ${targetPath} pertenece a un directorio autogenerado (target/dist/node_modules). Editá el archivo fuente correspondiente.`,
    });
    process.exit(0);
  }

  const isExempt = targetPath && EXEMPT_SECRET_FILES.some((re) => re.test(targetPath));
  if (content && !isExempt) {
    for (const pat of SECRET_PATTERNS) {
      if (pat.regex.test(content)) {
        writeJson({
          decision: 'deny',
          reason: `Bloqueado por higiene de secretos: se detectó un posible ${pat.name} hardcodeado al escribir ${path.basename(targetPath || 'archivo')}. Leé siempre desde variables de entorno (\${ENV_VAR}).`,
        });
        process.exit(0);
      }
    }
  }

  writeJson({ decision: 'allow' });
} catch {
  writeJson({ decision: 'allow' });
}
