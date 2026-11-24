# Phương án web quản lý dự án (Giai đoạn 0)

Tài liệu này trả lời mục "Việc cần làm trong phản hồi đầu tiên" của prompt. Bản thiết kế giao diện đi kèm nằm ở [mockup.html](mockup.html), mở bằng trình duyệt là xem được, không cần cài đặt.

Các quyết định đã chốt được dùng trực tiếp: link chung theo dự án, người quản lý gắn với từng dự án do chủ web cấp, chỉ chủ web tạo dự án, người kiểm là người quản lý dự án, Tạm dừng không tính quá hạn, chưa có file đính kèm và thông báo, chạy trên Cloudflare Pages + D1 tại `qlda.pages.dev`.

## 1. Màn hình và luồng thao tác

### Danh sách màn hình

| Màn hình | Ai thấy | Nội dung chính |
|---|---|---|
| Chọn tên | Người vào bằng link lần đầu | Danh sách thành viên dự án, bấm chọn tên mình. Web nhớ tên trên thiết bị đó, đổi được ở góc trên |
| Tổng quan (dashboard) | Mọi người | Thẻ số liệu, tỷ lệ hoàn thành, biểu đồ theo trạng thái, bảng theo nhân sự, danh sách quá hạn và sắp đến hạn. Lọc theo người phụ trách |
| Công việc | Mọi người | Bảng việc có lọc nhanh (Chưa nhận, Quá hạn, Chờ duyệt, Tạm dừng, Hoàn thành), tìm kiếm, nút Thêm việc. Bấm một việc mở bảng chi tiết |
| Chi tiết việc | Mọi người | Thông tin, việc con, mục tiếp nhận liên quan, link tài liệu, lịch sử thay đổi. Nút Nhận việc, Chuyển việc, Báo hoàn thành; người quản lý có thêm Duyệt và Cần cập nhật tiếp |
| Việc của tôi | Mọi người | Việc mới được giao, cần sửa lại, quá hạn và sắp hạn, đang làm, đang chờ duyệt |
| Tiếp nhận | Mọi người | Ô dán nội dung Zalo, chọn loại, ghi nguồn. Danh sách mục tiếp nhận với trạng thái Chưa xử lý / Đã tạo việc / Đã ghi nhận |
| Thông tin & Quy ước | Mọi người xem, người quản lý sửa | Thông tin dự án (nội dung + đường dẫn) và quy ước (nội dung + hình ảnh qua link) |
| Góp ý cho web | Mọi người | Gửi góp ý, xem danh sách. Chủ web đổi trạng thái Mới / Đang xem xét / Đã xử lý |
| Quản lý dự án | Người quản lý của dự án, chủ web | Thành viên, Danh mục, link truy cập (xem, đổi link), việc đã lưu trữ |
| Quản trị | Chủ web | Tạo dự án, cấp quyền người quản lý, xuất toàn bộ dữ liệu |

Chỉ thiết kế cho máy tính. Giao diện điện thoại trong bản thiết kế đã bỏ theo quyết định của chủ web (25/11/2026).

### Luồng từ Zalo đến hoàn thành

```
Zalo ──dán──> [Tiếp nhận]  loại: Yêu cầu KH / Phản hồi KH / Nội bộ
                  │
                  ├─ Đánh dấu "Đã ghi nhận" (không cần tạo việc)
                  └─ "Tạo việc" (1 hoặc nhiều) ──> việc giữ liên kết với mục tiếp nhận
                                                   │
                              ┌────────────────────┘
                              v
                     [Chưa nhận] ──Nhận việc / được giao──> [Đang thực hiện] <──┐
                                                               │   ↕ Tạm dừng   │
                                                Chuyển việc ───┤                 │
                                       (ghi lịch sử, cùng dự án)                 │
                                                               v                 │
                                              Báo hoàn thành ──> [Chờ duyệt]     │
                                                                   │             │
                                       Người quản lý: Duyệt ───────┤             │
                                                                   │  Cần cập nhật tiếp
                                                                   v  (kèm lý do)┘
                                                             [Hoàn thành]
```

### Cách tính tiến độ

- Trạng thái hiển thị của một việc lấy từ hai trường giống Sheet: Trạng thái và Trạng thái người kiểm.
  - Hoàn thành + người kiểm Hoàn thành: **Hoàn thành**.
  - Hoàn thành + người kiểm trống: **Chờ duyệt**.
  - Hoàn thành + Cần cập nhật tiếp: **Cần cập nhật**, quay lại người phụ trách.
  - Đang thực hiện, Tạm dừng giữ nguyên; trống là **Chưa xác định**.
- Cảnh báo hạn giữ đúng công thức của Sheet (Quá hạn N ngày, Đến hạn hôm nay, Sắp đến hạn khi còn 2 ngày trở xuống, Còn N ngày), trừ hai điểm: việc Tạm dừng không bị tính quá hạn, việc Chờ duyệt không bị tính quá hạn.
- Tiến độ việc cha = số việc con Hoàn thành / tổng số việc con. Việc cha không có việc con thì 0% hoặc 100% theo trạng thái.
- Tiến độ dự án = số việc gốc Hoàn thành / tổng số việc gốc (không đếm việc con, không đếm việc đã lưu trữ). Đây là cách Sheet đang tính ("Số việc xong / Tổng việc").
- Mọi việc thiếu trạng thái, mức ưu tiên hoặc người phụ trách được đếm vào nhóm "Chưa xác định" hoặc "Chưa phân công", nên các dòng tổng cộng luôn khớp nhau.

Khác biệt so với Sheet khi dùng dữ liệu thử ngày 25/11/2026: Sheet báo 4 việc hoàn thành và 12 việc quá hạn. Web báo 3 việc hoàn thành (việc "3" bị người kiểm trả lại nên chưa tính) và 10 việc quá hạn (bỏ 2 việc Tạm dừng).

## 2. Bảng quyền

| Thao tác | Người có link dự án | Người quản lý dự án | Chủ web |
|---|---|---|---|
| Xem dashboard, công việc, tiếp nhận, quy ước của dự án | Có | Có | Có (mọi dự án) |
| Thêm việc, việc con; nhận việc; chuyển việc trong dự án | Có | Có | Có |
| Cập nhật trạng thái, hạn, vướng mắc, link tài liệu | Có | Có | Có |
| Báo hoàn thành | Có | Có | Có |
| Duyệt / trả lại (Trạng thái người kiểm) | Không | Có | Có |
| Thêm mục tiếp nhận, tạo việc từ tiếp nhận | Có | Có | Có |
| Lưu trữ việc (ẩn khỏi danh sách) | Có | Có | Có |
| Khôi phục việc đã lưu trữ | Không | Có | Có |
| Xóa vĩnh viễn | Không | Không | Không (chỉ qua quy trình riêng nếu cần) |
| Sửa Thông tin, Quy ước, Danh mục | Không | Có | Có |
| Thêm, sửa, ngừng thành viên dự án | Không | Có | Có |
| Xem, đổi link truy cập dự án | Không | Có | Có |
| Gửi góp ý cho web | Có | Có | Có |
| Đổi trạng thái góp ý | Không | Không | Có |
| Tạo dự án, cấp quyền người quản lý | Không | Không | Có |
| Xuất toàn bộ dữ liệu | Không | Không | Có |

### Cách thực hiện truy cập bằng link

- Mỗi dự án có một mã truy cập ngẫu nhiên dài (khoảng 24 ký tự), link dạng `qlda.pages.dev/p/<mã>`. Máy chủ chỉ lưu bản băm của mã.
- Khi mở link, máy chủ kiểm tra mã rồi cấp cookie HttpOnly cho dự án đó, kèm số phiên bản link. Người dùng chọn tên; tên được lưu trên thiết bị và gửi kèm mỗi thao tác để ghi lịch sử.
- Đổi link: người quản lý bấm "Đổi link", máy chủ tạo mã mới và tăng số phiên bản. Link cũ và mọi cookie cũ hết hiệu lực ngay; người quản lý gửi link mới vào nhóm Zalo.
- Mọi API của dự án kiểm tra cookie ở máy chủ, nên có link dự án A không xem được dự án B.
- Phạm vi cần hiểu rõ trước khi mở: ai có link đều xem và thao tác được như thành viên, kể cả người được chuyển tiếp link. Tên tự chọn không xác thực danh tính. Nội dung dán từ Zalo có thể chứa thông tin khách hàng.
- Cấu trúc dữ liệu có sẵn chỗ cho mã truy cập riêng từng thành viên, để sau này bật link cá nhân mà không phải đổi cơ sở dữ liệu.

### Đăng nhập người quản lý và chủ web

Dùng tài khoản riêng của web: tên đăng nhập + mật khẩu, mật khẩu băm bằng PBKDF2 (WebCrypto có sẵn trên Cloudflare), phiên đăng nhập bằng cookie HttpOnly. Tài khoản chủ web đầu tiên được tạo bằng một lệnh khởi tạo dùng mật khẩu đặt trong biến bí mật của Cloudflare, không nằm trong mã nguồn. Chủ web tạo tài khoản cho người quản lý và gán dự án.

Mình không chọn Cloudflare Access vì chưa xác minh được Access bảo vệ được đường dẫn con của `*.pages.dev` cho bản production; nếu sau này gắn tên miền riêng thì có thể chuyển sang Access.

## 3. Cấu trúc dữ liệu

```
projects        id, code, name, description, status, created_at, archived_at
access_links    id, project_id, token_hash, version, member_id (trống = link chung), created_at, revoked_at
people          id, name, active                       -- danh sách nhân sự chung của nhóm
project_members project_id, person_id, role (member | manager), active
accounts        id, person_id, username, password_hash, is_owner, active
categories      id, project_id, kind (status | priority | review), value, meaning, sort, color
                -- meaning: doing | done | paused (trạng thái); done | rework (người kiểm)
tasks           id, project_id, parent_id, title, description, assignee_id, priority_id,
                status_id, review_id, start_date, due_date, note, blocker, links,
                intake_id, external_ref, version, created_by, created_at, updated_at, archived_at
task_events     id, task_id, field, old_value, new_value, actor_name, actor_kind, at
                -- chuyển việc là sự kiện field = assignee
intakes         id, project_id, kind (yeu_cau_kh | phan_hoi_kh | noi_bo), content, source,
                zalo_group, sender, occurred_at, status, created_by, created_at
project_docs    id, project_id, kind (info | convention), content, url, sort
feedback        id, project_id (có thể trống), kind (loi | de_xuat), content, status,
                created_by, created_at, updated_at
```

- `version` trên tasks dùng để chống ghi đè: khi lưu, máy chủ chỉ cập nhật nếu version khớp; lệch thì báo "Việc này vừa được X sửa" và tải lại.
- `external_ref` lưu mã dòng nguồn khi nhập từ Sheet (mã bảng + số dòng + tên việc), nhập lại thì cập nhật dòng cũ thay vì tạo mới.
- Danh mục theo từng dự án, khởi tạo từ mẫu lấy từ tab Danh mục. Logic tính toán dựa vào `meaning`, nên người quản lý đổi tên hiển thị không làm hỏng dashboard.

### Ánh xạ từ Google Sheets

| Sheet | Web |
|---|---|
| Thông tin dự án (Nội dung, Đường dẫn) | project_docs kind = info |
| Quy ước dự án (Nội dung, Hình ảnh) | project_docs kind = convention, hình ảnh lưu dạng link |
| Danh mục: Trạng thái, Mức ưu tiên, Trạng thái người kiểm | categories theo dự án |
| Danh mục: Nhân sự phụ trách | people + project_members |
| Danh sách công việc: Tên, Người phụ trách, Mức ưu tiên, Trạng thái, Trạng thái người kiểm, Ngày bắt đầu, Hạn hoàn thành, Lưu ý | tasks (title, assignee_id, priority_id, status_id, review_id, start_date, due_date, note) |
| Danh sách công việc: Cảnh báo (công thức) | Tính khi hiển thị, không lưu |
| Tổng quan tiến độ, Dashboard | Màn hình Tổng quan, tính từ tasks |

### Kiểm tra chức năng nhập bằng dữ liệu thử

1. Nhập 17 dòng dữ liệu thử vào một dự án thử.
2. Báo cáo sau khi nhập: số dòng đọc, số dòng tạo mới, số dòng cập nhật, dòng có giá trị ngoài Danh mục, dòng trùng tên (hai dòng "88" được giữ là hai việc riêng vì khác ngày).
3. So số liệu dashboard web với tab Tổng quan tiến độ theo từng nhóm, ghi rõ các chỗ lệch có chủ đích (Tạm dừng, Cần cập nhật tiếp).
4. Chạy nhập lần hai, xác nhận không phát sinh bản ghi mới.

## 4. Hạ tầng

| Hạng mục | Lựa chọn |
|---|---|
| Giao diện | Vite + React + TypeScript + Tailwind, build tĩnh lên Cloudflare Pages |
| API | Pages Functions (TypeScript, Hono), cùng dự án Pages |
| Cơ sở dữ liệu | Cloudflare D1, migration SQL lưu trong repo |
| Địa chỉ | `qlda.pages.dev` (Cloudflare thêm hậu tố nếu tên đã có người dùng) |
| Mã nguồn | Kho GitHub riêng tư do bạn sở hữu |
| Triển khai | Đẩy lên nhánh `main` thì Pages tự build; nhánh khác có bản xem trước riêng |
| Sao lưu | D1 Time Travel + GitHub Actions xuất D1 hằng tuần vào một kho riêng tư khác |

Các con số dưới đây lấy theo tài liệu Cloudflare mình biết, sẽ kiểm tra lại trên trang chính thức ở bước triển khai:

- Gói miễn phí: D1 5 GB lưu trữ, 5 triệu dòng đọc và 100 nghìn dòng ghi mỗi ngày; Functions 100 nghìn request mỗi ngày. Nhóm vài chục người dùng ở mức rất thấp so với giới hạn này. Chi phí dự kiến: 0 đồng.
- Vị trí dữ liệu: D1 cho chọn vùng gợi ý; chọn `apac` (châu Á Thái Bình Dương). Không có vùng tại Việt Nam và không chỉ định được nước cụ thể.
- Khôi phục: D1 Time Travel khôi phục về thời điểm bất kỳ trong 7 ngày ở gói miễn phí (30 ngày ở gói trả phí). Bản xuất hằng tuần qua GitHub Actions giữ 12 bản gần nhất, không cần thẻ thanh toán như khi dùng R2.
- Xuất dữ liệu: chủ web bấm "Xuất dữ liệu" để tải một file ZIP gồm `data.json` (mọi bảng, giữ mã định danh và quan hệ) và một file CSV cho mỗi bảng (UTF-8 có BOM để Excel đọc đúng tiếng Việt).

### Bàn giao

Repo gồm: `README.md` (chạy thử trên máy bằng dữ liệu mẫu với một lệnh), `docs/` (cấu trúc dữ liệu, quyền, quy trình triển khai và cập nhật phiên bản), `migrations/`, `seed/` (dữ liệu thử lấy từ Sheet). Thông tin xác thực chỉ nằm trong biến bí mật của Cloudflare và GitHub. Người tiếp quản chạy thử trên máy với D1 giả lập, không cần quyền vào dữ liệu thật.

## 5. So sánh với hướng không tự xây

| Hướng | Ưu điểm | Lý do không chọn |
|---|---|---|
| AppSheet trên Google Sheets hiện tại | Làm nhanh, có app điện thoại | Người dùng phải đăng nhập Google; không hỗ trợ truy cập bằng link chung; giao diện và luồng Tiếp nhận khó tùy biến |
| Plane / Vikunja tự host | Có sẵn việc con, bảng, dashboard | Cần máy chủ riêng để chạy; mỗi người cần tài khoản; khó làm Tiếp nhận Zalo, cách tính theo Sheet và giao diện tiếng Việt hoàn chỉnh |
| Tự xây trên Cloudflare | Đúng yêu cầu, miễn phí, bạn sở hữu mã và dữ liệu | Tốn công xây và bảo trì; bù lại bằng mã nguồn và tài liệu bàn giao đầy đủ |

## 6. Điểm cần bạn quyết định

1. Duyệt bản thiết kế giao diện trong [mockup.html](mockup.html): bố cục, màu, các màn hình, thứ tự thanh điều hướng.
2. Duyệt cách tính tiến độ và hai khác biệt có chủ đích so với Sheet (mục 1).
3. Duyệt bảng quyền, nhất là việc người có link được lưu trữ việc và chuyển việc.
4. Chuẩn bị cho Giai đoạn 1: cài Node.js LTS, tạo tài khoản Cloudflare và GitHub (bạn tự đăng ký).
5. Ngày bắt đầu dùng web (chưa cần chốt ngay).
