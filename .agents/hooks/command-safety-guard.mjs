#!/usr/bin/env node
import { extractCommandLine, readStdinJson, writeJson } from './_common.mjs';

const DENY_RULES = [
  {
    pattern: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(?:\/|~|\.\s*$|\.$|\*\s*$)/i,
    reason: 'Bloqueado por seguridad: eliminación recursiva destructiva sobre raíz/workspace.',
  },
  {
    pattern: /\bRemove-Item\b[^\n]*-Recurse[^\n]*(?:C:\\|\\$|\s\.\s*$)/i,
    reason: 'Bloqueado por seguridad: Remove-Item -Recurse sobre ruta crítica.',
  },
  {
    pattern: /\bgit\s+push\b[^\n]*(?:--force|-f)\b[^\n]*\b(?:main|master)\b/i,
    reason: 'Bloqueado por seguridad: force-push prohibido sobre ramas principales (main/master).',
  },
  {
    pattern: /\bgit\s+reset\s+--hard\b/i,
    reason: 'Bloqueado por seguridad: `git reset --hard` descarta cambios locales de forma irreversible.',
  },
  {
    pattern: /\bgit\s+clean\s+-[a-zA-Z]*f[a-zA-Z]*d/i,
    reason: 'Bloqueado por seguridad: `git clean -fd` elimina archivos locales no trackeados (como correcciones/, bin/ o .env).',
  },
  {
    pattern: /\b(?:curl|wget|iwr|Invoke-WebRequest)\b[^\n]*\|\s*(?:sh|bash|zsh|pwsh|powershell|iex|Invoke-Expression)\b/i,
    reason: 'Bloqueado por seguridad: ejecución remota directa pipeada a shell.',
  },
  {
    pattern: /\bgit\s+add\b[^\n]*(?:^|[\s"'/\\])(?:\.env(?:\.(?!example\b)[a-zA-Z0-9_-]+)?|token\.json)(?=$|[\s"'])/i,
    reason: 'Bloqueado por seguridad: prohibido agregar archivos `.env` o `token.json` al índice de Git.',
  },
  {
    pattern: /\b(?:cat|type|Get-Content|gc|more|less)\b[^\n]*(?:^|[\s"'/\\])(?:\.env(?:\.(?!example\b)[a-zA-Z0-9_-]+)?|token\.json)(?=$|[\s"';|])/i,
    reason: 'Bloqueado por seguridad: prohibido volcar el contenido de `.env` o `token.json` por consola.',
  },
];

const ASK_RULES = [
  {
    pattern: /\bdocker(?:\s+compose|-compose)\s+down\b[^\n]*(?:-v\b|--volumes\b)/i,
    reason: '`docker compose down -v` eliminará los volúmenes persistentes de MongoDB y observabilidad. Confirmá si querés reiniciar los datos desde cero.',
  },
  {
    pattern: /\bdocker\s+(?:volume\s+rm|system\s+prune|volume\s+prune)\b/i,
    reason: 'Operación Docker destructiva sobre volúmenes/imágenes. Requiere confirmación del usuario.',
  },
  {
    pattern: /\bgit\s+(?:push|tag)\b/i,
    reason: 'Publicar cambios o tags en Git requiere confirmación explícita del usuario.',
  },
  {
    pattern: /\b(?:dropDatabase|drop\(\))\b/i,
    reason: 'Operación destructiva en MongoDB (dropDatabase/drop). Confirmá antes de ejecutar.',
  },
];

try {
  const payload = await readStdinJson();
  const cmd = extractCommandLine(payload?.toolCall?.args);

  if (!cmd) {
    writeJson({ decision: 'allow' });
    process.exit(0);
  }

  for (const rule of DENY_RULES) {
    if (rule.pattern.test(cmd)) {
      writeJson({ decision: 'deny', reason: rule.reason });
      process.exit(0);
    }
  }

  for (const rule of ASK_RULES) {
    if (rule.pattern.test(cmd)) {
      writeJson({ decision: 'ask', reason: rule.reason });
      process.exit(0);
    }
  }

  writeJson({ decision: 'allow' });
} catch {
  writeJson({ decision: 'allow' });
}
