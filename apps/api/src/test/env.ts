// Importar PRIMEIRO nos testes: ajusta o ambiente antes de config/env.ts ser avaliado.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

process.env.NODE_ENV = 'test';
process.env.MAIL_DRIVER = 'console';
process.env.UPLOAD_DIR = mkdtempSync(join(tmpdir(), 'agenda-uploads-'));
process.env.DATABASE_URL ??= 'postgres://agenda:agenda@127.0.0.1:5433/agenda';
process.env.JWT_ACCESS_SECRET ??= 'test-secret-test-secret-test-secret-123';
