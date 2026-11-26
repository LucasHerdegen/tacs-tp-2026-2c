#!/usr/bin/env node
import {
  readSessionState,
  readStdinJson,
  writeJson,
  writeSessionState,
} from './_common.mjs';

try {
  const payload = await readStdinJson();
  const conversationId = payload?.conversationId || 'default';
  const state = readSessionState(conversationId);

  if (!Array.isArray(state.pendingWarnings) || state.pendingWarnings.length === 0) {
    writeJson({});
    process.exit(0);
  }

  const warnings = state.pendingWarnings;
  state.pendingWarnings = [];
  writeSessionState(conversationId, state);

  const bulletList = warnings.map((w) => `- ${w}`).join('\n');
  writeJson({
    injectSteps: [
      {
        systemMessage: {
          systemMessage:
            `[Auditoría Post-Edición TACS] Se detectaron violaciones a las convenciones del proyecto (backend/AGENTS.md / frontend/AGENTS.md):\n${bulletList}\nCorregilas antes de dar la tarea por finalizada.`,
        },
      },
    ],
    terminationBehavior: '',
  });
} catch {
  writeJson({});
}
