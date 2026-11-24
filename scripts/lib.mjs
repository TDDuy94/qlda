// Hàm dùng chung cho các script Node (tạo seed, tạo tài khoản chủ web).
import { pbkdf2Sync, randomBytes } from 'node:crypto';

export const PBKDF2_ITER = 100000; // giới hạn tối đa của WebCrypto trên Cloudflare Workers

// Cùng định dạng với functions/api/lib/auth.ts: pbkdf2$<vòng lặp>$<salt b64>$<hash b64>
export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(password, salt, PBKDF2_ITER, 32, 'sha256');
  return `pbkdf2$${PBKDF2_ITER}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

export const sql = v => (v === null || v === undefined || v === '') ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`;
