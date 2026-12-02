# Triển khai và cập nhật phiên bản

Các bước dưới đây cần tài khoản Cloudflare và GitHub của chủ web. Những bước đăng ký, đăng nhập và nhập mật khẩu do chủ web tự làm.

Bản đang chạy: `https://qlda-28d.pages.dev` (tên `qlda` đã có người dùng nên Cloudflare thêm hậu tố `-28d`), D1 `qlda` ở vùng APAC. Bước 1 đến 4 và bước 7 đã làm ngày 25/11/2026.

Nếu PowerShell báo `npx.ps1 cannot be loaded` (máy chặn chạy script), gõ `npx.cmd` thay cho `npx`.

## Lần đầu

1. Đăng nhập Cloudflare trên máy:
   ```powershell
   npx wrangler login
   ```
2. Tạo cơ sở dữ liệu D1 ở vùng châu Á Thái Bình Dương, rồi chép `database_id` in ra vào `wrangler.toml`:
   ```powershell
   npx wrangler d1 create qlda --location apac
   ```
3. Tạo cấu trúc dữ liệu trên D1 thật:
   ```powershell
   npm run db:migrate:remote
   ```
4. Tạo dự án Pages tên `qlda` (địa chỉ `qlda.pages.dev`; nếu tên đã có người dùng, Cloudflare thêm hậu tố):
   ```powershell
   npx wrangler pages project create qlda --production-branch main
   ```
5. Đặt khóa ký cookie (chuỗi ngẫu nhiên dài, không lưu vào mã nguồn):
   ```powershell
   npx wrangler pages secret put SESSION_SECRET --project-name qlda
   ```
6. Tạo tài khoản chủ web. Mật khẩu gõ ẩn (`-AsSecureString`) và chỉ nằm trong biến môi trường của cửa sổ PowerShell này:
   ```powershell
   $s = Read-Host "Mật khẩu chủ web (tối thiểu 10 ký tự)" -AsSecureString; $env:QLDA_OWNER_PASSWORD = [Net.NetworkCredential]::new("", $s).Password
   node scripts/create-owner.mjs --name "Trần Đạt Duy" --username chuweb --out owner.sql
   npx wrangler d1 execute qlda --remote --file=owner.sql
   Remove-Item owner.sql; Remove-Item Env:QLDA_OWNER_PASSWORD
   ```
7. Build và đưa lên:
   ```powershell
   npm run build
   npx wrangler pages deploy
   ```
8. Đăng nhập web bằng tài khoản chủ web, vào Quản trị để tạo dự án, tạo tài khoản người quản lý, cấp quyền quản lý; người quản lý thêm thành viên và gửi link dự án vào nhóm Zalo.

## Kết nối GitHub (tự build khi đẩy mã)

Dự án `qlda` được tạo bằng `wrangler pages deploy` (kiểu tải lên trực tiếp), Cloudflare không cho nối kiểu này với GitHub trong mục Settings → Builds. Vì vậy việc tự build chạy bằng GitHub Actions: [.github/workflows/deploy.yml](../.github/workflows/deploy.yml), kho `TDDuy94/qlda`.

Thiết lập một lần (chủ web tự làm, token là thông tin bí mật):

1. Cloudflare Dashboard → My Profile → API Tokens → Create Token → Create Custom Token. Quyền: Account → Cloudflare Pages → Edit, chỉ cho tài khoản của chủ web. Sao chép token.
2. GitHub → kho `qlda` → Settings → Secrets and variables → Actions → New repository secret. Tên `CLOUDFLARE_API_TOKEN`, dán token.

Sau đó:

- Đẩy lên nhánh `main`: web thật được cập nhật.
- Đẩy lên nhánh khác: bản xem trước ở `<nhánh>.qlda-28d.pages.dev` để duyệt trước.
- Xem kết quả ở tab Actions của kho; chạy lại bằng nút Run workflow.

## Cập nhật phiên bản

1. Sửa mã trên nhánh mới, chạy thử trên máy (`npm run db:reset:local`, `npm run dev`, `npm test`).
2. Nếu đổi cấu trúc dữ liệu: thêm file mới trong `migrations/` (không sửa file cũ), chạy `npm run db:migrate:remote` trước khi đưa mã lên.
3. Chủ web duyệt bản xem trước rồi gộp vào `main`.

## Sao lưu và khôi phục

- D1 Time Travel khôi phục được về thời điểm bất kỳ trong thời hạn của gói đang dùng:
  ```powershell
  npx wrangler d1 time-travel info qlda
  npx wrangler d1 time-travel restore qlda --timestamp <thời điểm ISO>
  ```
- Bản sao lưu định kỳ ra kho GitHub riêng bằng GitHub Actions sẽ được thiết lập sau khi có kho mã (chưa làm trong bản này).
- Chủ web tải toàn bộ dữ liệu bất cứ lúc nào ở Quản trị → Xuất toàn bộ dữ liệu.

## Đổi hoặc thu hồi link

Người quản lý dự án vào Quản lý → Đổi link. Link cũ và mọi phiên đang mở bằng link cũ hết hiệu lực ngay.
