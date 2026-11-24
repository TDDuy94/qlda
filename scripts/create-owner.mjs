// In ra câu lệnh SQL tạo tài khoản chủ web đầu tiên cho D1 thật.
// Mật khẩu đọc từ biến môi trường để không nằm trong lịch sử lệnh hay mã nguồn.
//
//   $env:QLDA_OWNER_PASSWORD = "<mật khẩu>"     (PowerShell)
//   node scripts/create-owner.mjs --name "Trần Đạt Duy" --username chuweb > owner.sql
//   npx wrangler d1 execute qlda --remote --file=owner.sql
//   Remove-Item owner.sql
import { hashPassword, sql } from './lib.mjs';

const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : undefined; };
const name = arg('name'), username = arg('username'), password = process.env.QLDA_OWNER_PASSWORD;
if (!name || !username || !password || password.length < 10) {
  console.error('Cần --name, --username và biến QLDA_OWNER_PASSWORD (tối thiểu 10 ký tự).');
  process.exit(1);
}
console.log(`INSERT OR IGNORE INTO people (name) VALUES (${sql(name)});`);
console.log(`INSERT INTO accounts (person_id, username, password_hash, is_owner) SELECT id, ${sql(username)}, ${sql(hashPassword(password))}, 1 FROM people WHERE name = ${sql(name)};`);
