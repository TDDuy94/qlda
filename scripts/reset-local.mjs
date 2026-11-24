// Xóa D1 giả lập trên máy, tạo lại cấu trúc và nạp dữ liệu thử.
// Chạy: npm run db:reset:local
import { rmSync } from 'node:fs';
import { execSync } from 'node:child_process';

const run = cmd => { console.log('> ' + cmd); execSync(cmd, { stdio: 'inherit' }); };
rmSync(new URL('../.wrangler/state/v3/d1', import.meta.url), { recursive: true, force: true });
run('node scripts/build-seed.mjs');
run('npx wrangler d1 migrations apply qlda --local');
run('npx wrangler d1 execute qlda --local --file=seed/seed.sql');
console.log('Xong. Chạy `npm run dev` rồi mở http://localhost:8788');
