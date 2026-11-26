#!/usr/bin/env node
import { readSessionState, readStdinJson, writeJson } from './_common.mjs';

try {
  const payload = await readStdinJson();

  if (
    payload.terminationReason !== 'NO_TOOL_CALL' ||
    payload.continuationActive === true ||
    payload.fullyIdle === false
  ) {
    writeJson({ decision: 'allow' });
    process.exit(0);
  }

  const conversationId = payload?.conversationId || 'default';
  const state = readSessionState(conversationId);
  const dirty = Array.isArray(state.dirtyAreas) ? state.dirtyAreas : [];

  if (dirty.length === 0) {
    writeJson({ decision: 'allow' });
    process.exit(0);
  }

  const isWin = process.platform === 'win32';
  const mvn = isWin ? '.\\mvnw.cmd' : './mvnw';
  const cmds = [];
  if (dirty.includes('backend')) {
    cmds.push(`backend: \`${mvn} spotless:check test\``);
  }
  if (dirty.includes('frontend')) {
    cmds.push('frontend: `npm run lint && npm run build`');
  }

  writeJson({
    decision: 'continue',
    reason: `Quedaron cambios sin verificar en: ${dirty.join(', ')}. Antes de finalizar, ejecutá ${cmds.join(' y ')} (o \`node .agents/skills/verify-build/scripts/verify.mjs\`).`,
  });
} catch {
  writeJson({ decision: 'allow' });
}
