# Kiến trúc, dữ liệu và phân quyền

Tài liệu cho người tiếp quản mã nguồn. Bản gốc của phương án nằm ở [`giai-doan-0/phuong-an.md`](../giai-doan-0/phuong-an.md); dưới đây ghi những gì đã làm thật và các điểm khác so với phương án.

## Truy cập

- Thành viên mở link `/p/<mã>`. Giao diện gọi `POST /api/link`, máy chủ kiểm tra mã trong bảng `access_links` rồi cấp cookie `qlda_link` (HttpOnly, ký HMAC bằng `SESSION_SECRET`) chứa danh sách `{dự án, mã link, phiên bản}`.
- Mỗi request kiểm tra lại phiên bản link trong D1, nên "Đổi link" (tăng `version`) làm cookie cũ hết hiệu lực ngay.
- Người vào bằng link chọn tên; giao diện gửi mã người qua header `X-Actor`, máy chủ kiểm tra người đó là thành viên đang hoạt động của dự án rồi mới ghi lịch sử.
- Người quản lý và chủ web đăng nhập bằng tài khoản riêng (bảng `accounts`, mật khẩu PBKDF2-SHA256 100.000 vòng), phiên lưu trong bảng `sessions`, cookie `qlda_sess`. Khi đã đăng nhập, thao tác được ghi bằng tên tài khoản.
- Request thay đổi dữ liệu phải là JSON và cùng nguồn (kiểm tra `Origin`) để chống CSRF.

## Phân quyền ở máy chủ

Hàm `levelFor` trong `server/context.ts` trả về `owner`, `manager`, `member` hoặc không có quyền. Các quy tắc chính (đã có bài kiểm tra trong `scripts/smoke-test.mjs`):

- Thành viên: xem dự án, thêm việc và việc con (một cấp), nhận việc, chuyển việc cho thành viên cùng dự án, đổi trạng thái, báo hoàn thành, lưu trữ việc, thêm mục tiếp nhận, gửi góp ý.
- Chỉ người quản lý dự án (hoặc chủ web): duyệt và trả lại việc, khôi phục việc lưu trữ, sửa Thông tin, Quy ước, Danh mục, thành viên, xem và đổi link.
- Chỉ chủ web: tạo dự án, cấp quyền người quản lý, tạo tài khoản, đổi trạng thái góp ý, xuất dữ liệu, nhập CSV.

## Chống ghi đè

Mỗi việc có cột `version`. `PATCH` phải gửi kèm `version` đang thấy; lệch thì máy chủ trả 409 kèm bản mới nhất, giao diện thay bản cũ và báo cho người dùng. Lịch sử chỉ được ghi khi lệnh cập nhật thành công.

## Trạng thái và tiến độ

Tính ở giao diện trong `src/logic.ts`, dựa trên trường `meaning` của danh mục (không dựa vào tên hiển thị):

| Trạng thái | Người kiểm | Hiển thị |
|---|---|---|
| done | done | Hoàn thành |
| done | trống | Chờ duyệt |
| done | rework | Cần cập nhật |
| paused | | Tạm dừng (không tính quá hạn) |
| doing | | Đang thực hiện |
| trống | | Chưa xác định |

Tiến độ dự án = việc gốc Hoàn thành / tổng việc gốc chưa lưu trữ.

## Khác với phương án Giai đoạn 0

- Giao diện dùng CSS thuần (lấy từ bản thiết kế đã duyệt) thay cho Tailwind, để giữ đúng giao diện đã duyệt và bớt một thư viện.
- Mã link được lưu nguyên văn trong D1 (phương án ghi lưu bản băm) để người quản lý xem và sao chép lại link bất cứ lúc nào. Ai đọc được D1 thì cũng đã đọc được toàn bộ dữ liệu, nên việc băm không thêm bảo vệ đáng kể.
- Chưa có sao lưu định kỳ qua GitHub Actions (cần kho GitHub trước).
- "Mới được giao" được nhớ theo từng thiết bị (localStorage), không lưu ở máy chủ.
- Không làm giao diện riêng cho điện thoại (chủ web quyết định); web dùng trên trình duyệt máy tính.

## Nhập từ Google Sheets

Quản trị → Nhập CSV. Đọc file CSV của tab "Danh sách công việc", tìm dòng tiêu đề có cột "Tên công việc", ánh xạ theo tên cột. Mỗi dòng có `external_ref = <tên file>:<số dòng>`; nhập lại cùng file sẽ cập nhật thay vì tạo mới. Người phụ trách chưa có sẽ được thêm vào dự án; giá trị ngoài Danh mục để trống và có trong báo cáo.
