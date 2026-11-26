#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {
  detectAreaFromPath,
  extractCommandLine,
  extractTargetPath,
  getWorkspaceRoot,
  readSessionState,
  readStdinJson,
  writeJson,
  writeSessionState,
} from './_common.mjs';

const FQN_REGEX =
  /\b(?:java|javax|jakarta|org\.springframework|org\.junit|org\.mockito|org\.assertj|com\.tacs|io\.opentelemetry|io\.github\.resilience4j)\.[a-zA-Z_][a-zA-Z0-9_.]*\.[A-Z][a-zA-Z0-9_]*\b/;

function stripStringsAndLineComment(line) {
  return line
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")
    .replace(/\/\/.*$/, '');
}

function auditJavaFile(filePath, workspaceRoot) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const rel = path.relative(workspaceRoot, filePath).replace(/\\/g, '/');
  const warnings = [];
  let inBlockComment = false;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineNum = i + 1;
    const trimmed = rawLine.trim();

    if (inBlockComment) {
      if (trimmed.includes('*/')) inBlockComment = false;
      continue;
    }
    if (trimmed.startsWith('/*')) {
      if (!trimmed.includes('*/')) inBlockComment = true;
      continue;
    }
    if (trimmed.startsWith('//') || trimmed.startsWith('*')) continue;

    if (trimmed.startsWith('import ')) {
      if (/\.\*\s*;/.test(trimmed)) {
        warnings.push(`${rel}:${lineNum} — Wildcard import prohibido (\`${trimmed}\`). Declarar imports explícitos.`);
      }
      continue;
    }
    if (trimmed.startsWith('package ')) continue;

    const cleaned = stripStringsAndLineComment(rawLine);
    const fqn = cleaned.match(FQN_REGEX);
    if (fqn) {
      warnings.push(`${rel}:${lineNum} — FQN detectado en cuerpo de código (\`${fqn[0]}\`). Usar import explícito.`);
    }
    if (/\bSystem\.out\.print(?:ln)?\s*\(/.test(cleaned) && !rel.includes('/test/')) {
      warnings.push(`${rel}:${lineNum} — Evitar \`System.out.println\` en código productivo; usar SLF4J Logger.`);
    }
  }

  return warnings.slice(0, 8);
}

function auditFrontendFile(filePath, workspaceRoot) {
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const rel = path.relative(workspaceRoot, filePath).replace(/\\/g, '/');
  const warnings = [];

  for (let i = 0; i < lines.length; i++) {
    const cleaned = stripStringsAndLineComment(lines[i]);
    if (/\bconsole\.log\s*\(/.test(cleaned)) {
      warnings.push(`${rel}:${i + 1} — Evitar \`console.log\` residual en frontend (ver frontend/AGENTS.md).`);
    }
  }

  return warnings.slice(0, 5);
}

try {
  const payload = await readStdinJson();
  const toolName = payload?.toolCall?.name || '';
  const args = payload?.toolCall?.args || {};
  const conversationId = payload?.conversationId || 'default';
  const root = getWorkspaceRoot(payload);
  const state = readSessionState(conversationId);

  if (toolName === 'run_command') {
    const cmd = extractCommandLine(args);
    const succeeded = !payload.error;

    if (succeeded) {
      const dirty = new Set(state.dirtyAreas || []);
      const ranBackendVerify =
        /\bmvnw?(?:\.cmd)?\b/i.test(cmd) &&
        /\b(?:compile|test-compile|test|verify|package)\b/i.test(cmd);
      const ranFrontendVerify =
        /\bnpm\s+run\s+(?:build|lint)\b/i.test(cmd) || /\bverify\.mjs\b/i.test(cmd);

      if (ranBackendVerify || /\bverify\.mjs\b/i.test(cmd)) {
        dirty.delete('backend');
      }
      if (ranFrontendVerify) {
        dirty.delete('frontend');
      }

      if (dirty.size !== (state.dirtyAreas || []).length) {
        state.dirtyAreas = Array.from(dirty);
        state.lastVerifiedAt = Date.now();
        writeSessionState(conversationId, state);
      }
    }
    writeJson({});
    process.exit(0);
  }

  const targetPath = extractTargetPath(args);
  if (!targetPath || payload.error) {
    writeJson({});
    process.exit(0);
  }

  const normalized = targetPath.replace(/\\/g, '/');
  const area = detectAreaFromPath(targetPath, root);

  if (
    area === 'backend' &&
    !normalized.includes('/target/') &&
    (normalized.endsWith('.java') ||
      path.basename(normalized) === 'pom.xml' ||
      normalized.endsWith('.properties'))
  ) {
    const dirtySet = new Set(state.dirtyAreas || []);
    dirtySet.add('backend');
    state.dirtyAreas = Array.from(dirtySet);
    state.lastCodeEditAt = Date.now();

    if (normalized.endsWith('.java')) {
      const warnings = auditJavaFile(targetPath, root);
      if (warnings.length > 0) {
        state.pendingWarnings = Array.from(
          new Set([...(state.pendingWarnings || []), ...warnings]),
        ).slice(0, 12);
      }
    }
  } else if (
    area === 'frontend' &&
    !normalized.includes('/dist/') &&
    !normalized.includes('/node_modules/') &&
    /\.(?:ts|tsx|css)$/.test(normalized)
  ) {
    const dirtySet = new Set(state.dirtyAreas || []);
    dirtySet.add('frontend');
    state.dirtyAreas = Array.from(dirtySet);
    state.lastCodeEditAt = Date.now();

    if (/\.(?:ts|tsx)$/.test(normalized)) {
      const warnings = auditFrontendFile(targetPath, root);
      if (warnings.length > 0) {
        state.pendingWarnings = Array.from(
          new Set([...(state.pendingWarnings || []), ...warnings]),
        ).slice(0, 12);
      }
    }
  }

  writeSessionState(conversationId, state);
  writeJson({});
} catch {
  writeJson({});
}
