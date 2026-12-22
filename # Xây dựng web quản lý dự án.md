# Xây dựng web quản lý dự án và công việc cho nhóm

## Mục tiêu

Xây dựng một web app tiếng Việt do tôi sở hữu để thay thế bảng Google Sheets quản lý dự án hiện tại. Sau khi chuyển dữ liệu, cả nhóm sẽ trực tiếp sử dụng web để tạo dự án, tiếp nhận yêu cầu, thêm và nhận việc, chuyển việc cho nhau, cập nhật tiến độ và xem dashboard.

Google Sheets hiện tại là nguồn đối chiếu và chuyển dữ liệu một lần. Web sẽ là nơi lưu trữ và cập nhật chính sau khi chuyển đổi.

Bảng nguồn:
https://docs.google.com/spreadsheets/d/13s1LNNcMQNV1vqrdM4EvVxv2EqLSHvO6FLLxoHIP-Jg/edit?gid=2063895412#gid=2063895412

Nguồn tham khảo giao diện:
https://superdesign.dev/

## Quy mô hiện tại

Dùng các con số này để đánh giá giới hạn hạ tầng và chi phí:

- Số người dùng: khoảng ___ người, trong đó ___ người quản lý. (Bảng nguồn hiện có 6 tên nhân sự.)
- Số dự án đang chạy: ___; số dự án đã đóng còn cần lưu: ___. (Bảng nguồn hiện chỉ chứa 1 dự án.)
- Số dòng công việc hiện có trong Google Sheets: 17 dòng dữ liệu thử (đọc ngày 25/11/2026). Ước tính số việc thật mỗi dự án: khoảng ___.
- Số mục tiếp nhận từ Zalo dự kiến mỗi tuần: khoảng ___.

## Hiện trạng bảng nguồn (đọc ngày 25/11/2026)

Ghi lại để AI triển khai đối chiếu, không thay cho việc tự đọc lại bảng:

- Bảng có đúng 6 tab như liệt kê ở mục 1, không có tab ẩn.
- Bảng chỉ quản lý **một dự án**, không có cột dự án. Web nhiều dự án là phần mở rộng mới; dữ liệu hiện có nhập vào thành một dự án.
- **Thông tin dự án** (cột Nội dung, Đường dẫn) và **Quy ước dự án** (cột Nội dung, Hình ảnh) mới có tiêu đề, chưa có dữ liệu. Cột Hình ảnh cho thấy quy ước cần chứa ảnh.
- **Danh sách công việc** có các cột: Tên công việc, Người phụ trách, Mức ưu tiên, Trạng thái, Trạng thái người kiểm, Ngày bắt đầu, Hạn hoàn thành, Cảnh báo (công thức), Lưu ý. Chưa có việc con, phần trăm tiến độ, loại công việc hay mã công việc. Tên công việc hiện là số và có tên trùng (hai dòng "88"), nên dữ liệu có vẻ là dữ liệu thử.
- **Danh mục** gồm: Trạng thái (Đang thực hiện, Hoàn thành, Tạm dừng), Mức ưu tiên (Ưu tiên trước, Cao, Trung bình, Thấp), Nhân sự phụ trách (danh sách chung, không theo dự án), Trạng thái người kiểm (Cần cập nhật tiếp, Hoàn thành). Các cột ở Danh sách công việc lấy giá trị từ Danh mục bằng data validation.
- Công thức **Cảnh báo**: "Đã hoàn thành" khi Trạng thái là Hoàn thành và Trạng thái người kiểm trống hoặc Hoàn thành; nếu không thì so Hạn hoàn thành với hôm nay để ra "Quá hạn N ngày", "Đến hạn hôm nay", "Sắp đến hạn (≤ 2 ngày)" hoặc "Còn N ngày". Việc Tạm dừng vẫn bị tính quá hạn.
- **Tổng quan tiến độ**: tỷ lệ hoàn thành = số việc Hoàn thành / tổng số việc; bảng theo trạng thái, theo mức ưu tiên, theo nhân sự (quá hạn, sắp hết hạn, đến hạn hôm nay). Các dòng Tổng cộng đang lệch nhau (17, 13, 16, 15) vì dòng thiếu trạng thái, mức ưu tiên hoặc người phụ trách không được đếm.
- **Dashboard** lọc theo một nhân sự, có thẻ số liệu, biểu đồ và danh sách 10 việc quá hạn hoặc sắp đến hạn; vùng số liệu trung gian nằm ngay trong tab.

Khi tái tạo trên web: giữ logic Cảnh báo, đếm việc thiếu giá trị vào nhóm "Chưa xác định" để các tổng khớp nhau, và đề xuất có tính việc Tạm dừng là quá hạn hay không.

## Vai trò

- **Chủ web**: tôi. Quản lý danh sách người quản lý, tạo và thu hồi link truy cập, xuất toàn bộ dữ liệu, duyệt và đưa bản sửa lên web đang dùng.
- **Người quản lý**: đăng nhập riêng, gắn với từng dự án và do chủ web cấp quyền. Một người có thể quản lý nhiều dự án. Trong dự án mình quản lý: quản lý thành viên, sửa Danh mục và Quy ước, duyệt công việc.
- Chỉ **chủ web** được tạo dự án mới.
- **Thành viên**: truy cập bằng link, thao tác với công việc và mục tiếp nhận của dự án mình tham gia.

## Cách phối hợp với tôi

Trước khi viết hoặc chỉnh sửa mã nguồn, hãy trình bày phương án để tôi duyệt, gồm cấu trúc màn hình, quyền truy cập, luồng công việc, hạ tầng và cách chuyển dữ liệu.

Hãy nêu rõ những điểm cần tôi quyết định và các giới hạn kỹ thuật đã xác minh. Với những quyết định đã ghi rõ trong prompt này, hãy dùng trực tiếp. Chỉ bắt đầu triển khai sau khi tôi duyệt phương án. Cho tôi xem và duyệt bản thử bằng dữ liệu mẫu trước khi nhập dữ liệu thật hoặc mở quyền truy cập bằng link cho cả nhóm.

Triển khai theo các giai đoạn ở mục **Lộ trình**. Mỗi giai đoạn kết thúc bằng một bản tôi dùng thử được và chỉ sang giai đoạn sau khi tôi duyệt.

## 1. Dự án và chuyển dữ liệu từ Google Sheets

- Đọc toàn bộ bảng nguồn, bao gồm các tab **Thông tin dự án**, **Quy ước dự án**, **Dashboard**, **Tổng quan tiến độ**, **Danh sách công việc** và **Danh mục**. Kiểm tra xem bảng còn tab hoặc dữ liệu liên quan nào khác.
- Lập bản ánh xạ từ các tab, cột, danh mục, quy ước và công thức đang dùng sang các màn hình và cơ sở dữ liệu trên web. Nếu thiếu quyền đọc, báo rõ phần chưa đọc được và đề nghị tôi cung cấp bản xuất của bảng.
- Chuyển toàn bộ dữ liệu hiện có. Giữ các thông tin và mối liên hệ cần thiết giữa dự án, người tham gia và công việc. Tái tạo cách tính dashboard và tiến độ dựa trên dữ liệu trên web.
- Đối chiếu số bản ghi, các trường quan trọng và kết quả tính tiến độ với bảng gốc. Báo rõ các dòng lỗi hoặc các trường cần tôi xác nhận, nhất là tên người phụ trách viết không thống nhất và giá trị không có trong Danh mục. Nếu chạy lại quá trình nhập, tránh tạo bản ghi trùng; nêu cách nhận diện một dòng đã nhập (mã có sẵn trong bảng hay mã do quá trình nhập gán).
- Ngày mở web: vì không có dữ liệu thật cần chuyển, chọn một ngày bắt đầu dùng web. Từ ngày đó nhóm tạo và cập nhật việc trên web, không dùng Google Sheets song song.
- Đã xác nhận: dữ liệu trong bảng nguồn là **dữ liệu thử**. Dùng nó làm dữ liệu mẫu cho bản thử và để kiểm tra chức năng nhập từ Google Sheets. Web chính thức khởi đầu với dữ liệu trống; dự án thật do nhóm tạo trực tiếp trên web. Giữ chức năng nhập từ Google Sheets để dùng khi có dự án đang theo dõi trên một bảng cùng cấu trúc.
- Chủ web tạo dự án mới và cấp quyền người quản lý cho dự án đó. Mỗi dự án có thông tin, quy ước, thành viên, mục tiếp nhận, danh sách công việc và tiến độ riêng.

## 2. Truy cập và phân quyền

- Tôi gửi đường dẫn để người dùng vào xem và thao tác trên web. Thành viên thông thường truy cập qua link mà không cần tài khoản email hay mật khẩu.
- Đã quyết định: dùng **link chung cho từng dự án**. Mỗi dự án một link riêng chứa mã khó đoán, không dùng một link cho toàn web. Người dùng chọn tên mình từ danh sách thành viên của dự án để ghi nhận thao tác; web nhớ tên đã chọn trên thiết bị đó. Tên tự chọn chỉ hỗ trợ tra cứu lịch sử, không xác thực danh tính.
- Thiết kế mã truy cập sao cho sau này có thể thêm link cá nhân cho từng thành viên mà không phải đổi cấu trúc dữ liệu.
- Người quản lý tạo và cập nhật danh sách thành viên tham gia từng dự án, dùng đúng tên của họ.
- Người quản lý đăng nhập riêng để sửa **Danh mục**, **Quy ước** và quản lý danh sách thành viên. Máy chủ phải kiểm tra quyền đối với các thao tác quản lý. Đánh giá việc dùng Cloudflare Access cho đăng nhập quản lý thay vì tự viết hệ thống đăng nhập.
- Thành viên có thể tự thêm công việc, tự nhận việc và chuyển việc giữa các thành viên trong cùng dự án. Máy chủ kiểm tra người nhận có thuộc dự án và ghi lịch sử chuyển việc.
- Người truy cập bằng link không được xóa cứng dữ liệu. Xóa chỉ là chuyển vào lưu trữ; ai trong dự án cũng khôi phục được.
- Hiển thị rõ phạm vi truy cập bằng link trước khi mở cho nhóm. Người được chuyển tiếp link cũng thao tác được theo quyền của link, và xem được nội dung tiếp nhận từ Zalo (có thể chứa thông tin khách hàng). Có nút đổi hoặc thu hồi link trong màn hình quản lý.

## 3. Quản lý công việc và tiến độ

- Hỗ trợ tạo việc, chia thành việc con, đặt hạn, cập nhật trạng thái, tiến độ và vướng mắc. Bản đầu giới hạn việc con một cấp; nếu dữ liệu trong Sheets có nhiều cấp hơn thì báo lại.
- Hiển thị rõ việc chưa có người phụ trách để thành viên chủ động nhận. Cho phép chuyển việc cho người khác trong cùng dự án.
- Có màn hình **Việc của tôi**: việc đang phụ trách, việc mới được giao kể từ lần xem trước, việc sắp đến hạn và quá hạn.
- Lưu lịch sử thay đổi cho các trường quan trọng: người phụ trách, trạng thái, hạn, tiến độ và vướng mắc. Với chuyển việc, ghi người phụ trách cũ, người phụ trách mới, người thao tác và thời điểm chuyển.
- Luồng duyệt dựa trên cột **Trạng thái người kiểm** hiện có: khi người phụ trách chuyển sang Hoàn thành mà người kiểm chưa xác nhận, việc hiện là **Chờ duyệt**. Người kiểm chọn Hoàn thành thì việc được tính là đã hoàn thành; chọn Cần cập nhật tiếp thì việc quay lại cho người phụ trách kèm ghi chú lý do. Đã quyết định: người kiểm là **người quản lý của dự án**. Chỉ người quản lý (đã đăng nhập) mới đổi được Trạng thái người kiểm; máy chủ kiểm tra quyền này.
- Việc ở trạng thái **Tạm dừng** không tính là quá hạn. Dashboard hiển thị việc tạm dừng thành nhóm riêng.
- Đối chiếu trạng thái, mức ưu tiên, nhân sự, trạng thái người kiểm và các giá trị liên quan với tab **Danh mục**. Loại công việc chưa có trong Danh mục; đề xuất có thêm hay không. Dùng quy ước và cách tính hiện có làm căn cứ khi thiết kế.
- Danh sách nhân sự trong Danh mục hiện dùng chung cho cả bảng. Trên web, nhân sự là danh sách chung của nhóm, mỗi dự án chọn thành viên từ danh sách đó.
- Dashboard tự cập nhật từ dữ liệu công việc. Có thể lọc theo dự án và người phụ trách, xem việc chưa nhận, sắp đến hạn, quá hạn, đang chờ duyệt và đã hoàn thành. Giải thích cách tính tiến độ việc cha và tiến độ dự án trong phương án để tôi duyệt.
- Đã quyết định: **file đính kèm** và **thông báo** chưa đưa vào bản đầu, để ở giai đoạn 3. Trong bản đầu, cho phép dán đường dẫn (Google Drive, link ảnh) vào việc và mục tiếp nhận để thay tạm file đính kèm.

## 4. Tiếp nhận yêu cầu, phản hồi và trao đổi từ Zalo

- Bản đầu dùng **dán thủ công từ Zalo thường**. Người dùng chọn dự án, dán nội dung cần xử lý và có thể ghi nguồn, tên nhóm Zalo, người gửi hoặc thời điểm trao đổi.
- Phân loại được yêu cầu từ CĐT, yêu cầu từ các đơn vị tư vấn và trao đổi nội bộ.
- Cho phép chuyển một mục tiếp nhận thành một hoặc nhiều công việc. Công việc giữ liên kết với nội dung tiếp nhận để người phụ trách tra cứu. Mục tiếp nhận hiển thị đã được xử lý thành việc nào.
- Bản đầu dùng nội dung người dùng chủ động đưa vào web. Tích hợp tự động với Zalo nằm ngoài phạm vi bản đầu.

## 5. Tab Góp ý cho web

- Thêm tab **Góp ý cho web** riêng trong thanh điều hướng để thành viên báo lỗi hoặc đề xuất cải tiến.
- Hỗ trợ các trạng thái **Mới**, **Đang xem xét** và **Đã xử lý**.
- Góp ý về web được theo dõi riêng và nằm ngoài số liệu tiến độ dự án.

## 6. Giao diện

- Tham khảo SuperDesign để phát triển giao diện riêng cho dashboard, danh sách công việc, Việc của tôi và màn hình Tiếp nhận.
- Dùng tiếng Việt, chỉ thiết kế cho trình duyệt trên máy tính (không làm giao diện riêng cho điện thoại). Ưu tiên để người dùng dễ tìm dự án, biết việc nào cần xử lý và thao tác nhanh khi thêm, nhận hoặc chuyển việc.
- Ngày giờ hiển thị theo giờ Việt Nam (UTC+7), định dạng ngày/tháng/năm.
- Trình bày bản thiết kế có dữ liệu mẫu để tôi duyệt trước khi chuyển dữ liệu thật.

## 7. Hạ tầng, bảo mật và bàn giao

- Đã quyết định: dùng **Cloudflare Pages** (giao diện và API qua Pages Functions) với **Cloudflare D1** làm cơ sở dữ liệu dùng chung, gom toàn bộ trong một tài khoản Cloudflare. Không dùng Codex Sites.
- Trong phương án, xác minh trên tài liệu hiện hành: truy cập qua link, đăng nhập riêng cho quản lý, giới hạn và chi phí của gói miễn phí và gói trả phí, vị trí lưu dữ liệu (D1 không có vùng tại Việt Nam; nêu vùng gần nhất), khả năng sao lưu và khôi phục. Nếu có giới hạn ảnh hưởng đến yêu cầu, nêu rõ và đề xuất phương án để tôi duyệt.
- Tên miền: tên dự án Pages là `qlda`, địa chỉ `qlda.pages.dev`. Nếu tên đã có người dùng, Cloudflare sẽ thêm chuỗi ngẫu nhiên vào sau; báo lại địa chỉ thực tế. Có thể gắn tên miền riêng sau này; cấu hình sao cho việc đó không phải sửa code.
- Sao lưu: ngoài tính năng khôi phục theo thời điểm của D1 (Time Travel), có bản sao lưu định kỳ tự động ra nơi lưu trữ khác (ví dụ R2) và nêu thời gian giữ bản sao lưu. Pages Functions không chạy lịch định kỳ (cron), nên việc sao lưu định kỳ dùng một Worker nhỏ có cron trigger hoặc GitHub Actions.
- Dữ liệu nghiệp vụ phải lưu trong cơ sở dữ liệu dùng chung để mọi thành viên thấy thay đổi. Xử lý trường hợp hai người sửa cùng một việc gần như đồng thời: không âm thầm ghi đè, báo cho người sửa sau.
- Bảo vệ các thao tác quản lý ở máy chủ và giữ thông tin xác thực ngoài mã nguồn.
- Lưu mã nguồn trong **kho Git do tôi sở hữu** (kho riêng tư). Bàn giao hướng dẫn chạy thử bằng dữ liệu mẫu, cấu trúc cơ sở dữ liệu, cấu hình triển khai và quy trình cập nhật phiên bản.
- Thiết kế để một AI khác hoặc lập trình viên có thể tiếp quản mã nguồn và chạy thử mà không cần quyền truy cập dữ liệu thật. Tôi giữ quyền duyệt và đưa bản sửa lên web đang dùng.
- Cho phép chủ web **xuất toàn bộ dữ liệu** ở định dạng có thể dùng để chuyển sang hệ thống khác (JSON đầy đủ quan hệ, kèm CSV từng bảng để mở bằng Excel). Bản xuất phải gồm dự án, quy ước, thành viên, danh mục, công việc và việc con, mục tiếp nhận, lịch sử thay đổi, lịch sử chuyển việc và góp ý. Giữ mã định danh và quan hệ giữa các bản ghi để có thể dựng lại dashboard.

## Lộ trình

1. **Giai đoạn 0**: đọc Google Sheets, bản ánh xạ dữ liệu, bản thiết kế giao diện với dữ liệu mẫu.
2. **Giai đoạn 1**: dự án, vai trò và truy cập bằng link, thành viên, công việc và việc con, nhận và chuyển việc, Việc của tôi, dashboard, tab Góp ý, xuất dữ liệu. Xóa dữ liệu mẫu, tạo dự án thật rồi mở cho nhóm từ ngày bắt đầu dùng web.
3. **Giai đoạn 2**: Tiếp nhận từ Zalo và chuyển mục tiếp nhận thành công việc.
4. **Giai đoạn 3**: thông báo, file đính kèm, link cá nhân (nếu cần) và các cải tiến từ tab Góp ý.

## Việc cần làm trong phản hồi đầu tiên

Hãy gửi tôi một phương án để duyệt, gồm:

1. Sơ đồ màn hình và luồng thao tác từ tiếp nhận nội dung Zalo đến tạo việc, nhận việc, chuyển việc, cập nhật tiến độ và duyệt việc.
2. Bảng quyền của thành viên (qua link chung của dự án), người quản lý và chủ web, kèm cách đổi, thu hồi link.
3. Cấu trúc dữ liệu dự kiến, cách ánh xạ cấu trúc Google Sheets sang web và cách kiểm tra chức năng nhập bằng dữ liệu thử.
4. Phương án hạ tầng, vị trí lưu dữ liệu nếu xác minh được, cách sao lưu và xuất dữ liệu, chi phí ước tính theo quy mô ở trên, cùng cách bàn giao kho mã nguồn.
5. So sánh ngắn với hai hướng không tự xây: AppSheet chạy trên Google Sheets hiện tại, và một công cụ quản lý công việc mã nguồn mở tự host (ví dụ Plane hoặc Vikunja). Nêu lý do chọn hoặc không chọn.
6. Các điểm cần tôi quyết định trước khi bắt đầu triển khai, tối thiểu gồm: ngày bắt đầu dùng web. Các điểm đã quyết định (link chung theo dự án, người quản lý gắn với từng dự án do chủ web cấp, chỉ chủ web tạo dự án, người kiểm là người quản lý dự án, Tạm dừng không tính quá hạn, chưa có file đính kèm và thông báo) thì dùng trực tiếp.
