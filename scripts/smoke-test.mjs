// Kiểm tra nhanh API trên máy (cần đang chạy `npm run dev` với dữ liệu thử vừa nạp lại).
// Chạy: npm test     (hoặc: node scripts/smoke-test.mjs http://localhost:8788)
const BASE = process.argv[2] || 'http://localhost:8788';
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? '  ✓' : '  ✗'} ${msg}`); if (!cond) failed++; };

function client() {
  const jar = new Map();
  return async (method, path, body, headers = {}) => {
    const res = await fetch(BASE + '/api' + path, {
      method, headers: { 'Content-Type': 'application/json', Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar.set(kv.slice(0, i), kv.slice(i + 1)); }
    const type = res.headers.get('content-type') || '';
    return { status: res.status, data: type.includes('json') ? await res.json() : await res.arrayBuffer() };
  };
}

const guest = client();
console.log('Truy cập bằng link');
ok((await guest('GET', '/p/1/bootstrap')).status === 403, 'Chưa mở link thì không vào được dự án');
ok((await guest('POST', '/link', { token: 'sai-ma' })).status === 404, 'Link sai bị từ chối');
const L = await guest('POST', '/link', { token: 'thu-td01-k7Qm2xR9vLpA4tWz' });
ok(L.status === 200 && L.data.projectId === 1, 'Mở link dự án TD01');
const B = await guest('GET', '/p/1/bootstrap');
ok(B.status === 200 && B.data.level === 'member', 'Vào dự án với quyền thành viên');
ok(B.data.tasks.filter(t => !t.parent_id).length === 17, 'Có 17 việc gốc như Sheet');
ok(B.data.linkToken === null, 'Thành viên không thấy mã link');
const T = title => B.data.tasks.find(t => t.title === title).id;
const LAN = T('Chi tiết lan can ban công'), MEP = T('Kiểm tra va chạm MEP'), MODEL = T('Dựng mô hình Revit kiến trúc');
ok((await guest('GET', '/p/2/bootstrap')).status === 403, 'Link TD01 không vào được dự án Q7-02');

console.log('Thao tác của thành viên');
ok((await guest('PATCH', `/p/1/tasks/${LAN}`, { assignee_id: 3, version: 1 })).status === 400, 'Chưa chọn tên thì không thao tác được');
const actor = { 'X-Actor': '3' };
const claim = await guest('PATCH', `/p/1/tasks/${LAN}`, { assignee_id: 3, version: 1 }, actor);
ok(claim.status === 200 && claim.data.assignee_id === 3 && claim.data.version === 2, 'Trần Thị B nhận việc chưa có người nhận');
ok((await guest('PATCH', `/p/1/tasks/${LAN}`, { assignee_id: 2, version: 1 }, actor)).status === 409, 'Sửa bằng phiên bản cũ bị báo xung đột');
ok((await guest('PATCH', `/p/1/tasks/${LAN}`, { assignee_id: 999, version: 2 }, actor)).status === 400, 'Không chuyển việc cho người ngoài dự án');
const tr = await guest('PATCH', `/p/1/tasks/${LAN}`, { assignee_id: 2, version: 2 }, actor);
ok(tr.status === 200 && tr.data.assignee_id === 2, 'Chuyển việc cho Nguyễn Văn A');
const ev = await guest('GET', `/p/1/tasks/${LAN}/events`);
ok(ev.data.some(e => e.field === 'assignee_id' && e.old_value === 'Trần Thị B' && e.new_value === 'Nguyễn Văn A' && e.actor_name === 'Trần Thị B'), 'Lịch sử ghi người cũ, người mới, người thao tác');
const cats = B.data.categories;
const done = cats.find(c => c.kind === 'status' && c.meaning === 'done').id;
const rvDone = cats.find(c => c.kind === 'review' && c.meaning === 'done').id;
const fin = await guest('PATCH', `/p/1/tasks/${LAN}`, { status_id: done, version: tr.data.version }, actor);
ok(fin.status === 200 && fin.data.review_id === null, 'Báo hoàn thành đưa việc về chờ duyệt');
ok((await guest('PATCH', `/p/1/tasks/${LAN}`, { reviewer_id: 2, version: fin.data.version }, actor)).status === 403, 'Thành viên không chọn người khác làm người kiểm');
const self = await guest('PATCH', `/p/1/tasks/${LAN}`, { reviewer_id: 3, version: fin.data.version }, actor);
ok(self.status === 200 && self.data.reviewer_id === 3, 'Thành viên tự chọn tên mình ở cột Người kiểm');
const rvRework = cats.find(c => c.kind === 'review' && c.meaning === 'rework').id;
const chk = await guest('PATCH', `/p/1/tasks/${LAN}`, { review_id: rvRework, review_note: 'Thiếu mặt cắt', version: self.data.version }, actor);
ok(chk.status === 200 && chk.data.review_id === rvRework && chk.data.review_note === 'Thiếu mặt cắt', 'Thành viên đổi được trạng thái người kiểm');
const arch = await guest('PATCH', `/p/1/tasks/${MEP}`, { archived: true, version: 1 }, actor);
ok(arch.status === 200 && arch.data.archived_at, 'Thành viên lưu trữ được việc');
ok((await guest('GET', '/p/1/bootstrap')).data.tasks.some(t => t.id === MEP && t.archived_at), 'Thành viên thấy việc đã lưu trữ');
const rest = await guest('PATCH', `/p/1/tasks/${MEP}`, { archived: false, version: 2 }, actor);
ok(rest.status === 200 && rest.data.archived_at === null, 'Thành viên khôi phục được việc');
const sub = await guest('POST', '/p/1/tasks', { title: 'Việc con thử', parent_id: MODEL, assignee_id: 2 }, actor);
ok(sub.status === 201 && sub.data.parent_id === MODEL, 'Thêm việc con');
// Việc con đi cùng việc cha khi lưu trữ và khôi phục.
const snap = async () => { const d = (await guest('GET', '/p/1/bootstrap')).data.tasks; return { p: d.find(t => t.id === MODEL), kids: d.filter(t => t.parent_id === MODEL) }; };
const setArc = (t, archived) => guest('PATCH', `/p/1/tasks/${t.id}`, { archived, version: t.version }, actor);
await setArc(sub.data, true);
let S = await snap();
ok(!S.p.archived_at && S.kids.filter(k => k.archived_at).length === 1, 'Lưu trữ riêng một việc con, việc cha giữ nguyên');
ok((await setArc({ ...S.p, version: S.p.version + 5 }, true)).status === 409 && (await snap()).kids.filter(k => k.archived_at).length === 1, 'Lưu trữ việc cha bằng phiên bản cũ thì việc con không đổi');
await setArc(S.p, true); S = await snap();
ok(S.p.archived_at && S.kids.length > 2 && S.kids.every(k => k.archived_at), 'Lưu trữ việc cha thì việc con đi theo');
const kidEv = await guest('GET', `/p/1/tasks/${S.kids.find(k => k.id !== sub.data.id).id}/events`);
ok(kidEv.data[0].field === 'archived_at' && kidEv.data[0].new_value === 'Đã lưu trữ' && kidEv.data[0].actor_name === 'Trần Thị B', 'Lịch sử việc con ghi lưu trữ theo việc cha');
ok((await guest('POST', '/p/1/tasks', { title: 'x', parent_id: MODEL }, actor)).status === 400, 'Không thêm việc con vào việc cha đã lưu trữ');
await setArc(S.p, false); S = await snap();
ok(!S.p.archived_at && S.kids.filter(k => k.archived_at).map(k => k.id).join() === String(sub.data.id), 'Khôi phục việc cha: việc con lưu trữ riêng từ trước vẫn ở Lưu trữ');
await setArc(S.p, true); S = await snap();
await setArc(S.kids.find(k => k.id === sub.data.id), false); S = await snap();
ok(!S.p.archived_at && !S.kids.find(k => k.id === sub.data.id).archived_at && S.kids.some(k => k.archived_at), 'Khôi phục việc con thì việc cha được khôi phục theo');
for (const k of S.kids.filter(k => k.archived_at)) await setArc(k, false);
ok((await snap()).kids.every(k => !k.archived_at), 'Khôi phục từng việc con còn lại');
ok((await guest('POST', '/p/1/tasks', { title: 'Cháu', parent_id: sub.data.id }, actor)).status === 400, 'Không cho việc con nhiều cấp');
const it = await guest('POST', '/p/1/intakes', { kind: 'yeu_cau_kh', content: 'Khách nhờ đổi màu sơn', sender: 'Anh Minh', links: ['Z:\\DuAn\\TD01\\Mau son', ' '] }, actor);
ok(it.status === 201 && it.data.links.length === 1, 'Thêm mục tiếp nhận kèm tài liệu liên quan');
const itl = await guest('PATCH', `/p/1/intakes/${it.data.id}`, { links: [...it.data.links, 'https://example.com/a'] }, actor);
ok(itl.status === 200 && itl.data.links.length === 2, 'Sửa tài liệu liên quan của mục tiếp nhận');
const fromIt = await guest('POST', '/p/1/tasks', { title: 'Đổi màu sơn', intake_id: it.data.id }, actor);
ok(fromIt.status === 201 && fromIt.data.intake_id === it.data.id, 'Tạo việc từ mục tiếp nhận');
ok(fromIt.data.links?.length === 2, 'Việc tạo từ mục tiếp nhận mang theo tài liệu liên quan');
ok((await guest('POST', '/p/1/docs', { kind: 'info', content: 'x' })).status === 400, 'Chưa chọn tên thì không thêm được quy ước');
const gdoc = await guest('POST', '/p/1/docs', { kind: 'convention', content: 'Quy ước do thành viên thêm' }, actor);
ok(gdoc.status === 201 && gdoc.data.created_by === 'Trần Thị B', 'Thành viên thêm được quy ước, ghi tên người thêm');
ok((await guest('PATCH', `/p/1/docs/${gdoc.data.id}`, { content: 'sửa' }, actor)).status === 403, 'Thành viên không sửa được quy ước');
ok((await guest('DELETE', `/p/1/docs/${gdoc.data.id}`, {}, actor)).status === 403, 'Thành viên không xóa được quy ước');
ok((await guest('POST', '/p/1/link/rotate', {})).status === 403, 'Thành viên không đổi được link');
ok((await guest('POST', '/feedback', { content: 'Góp ý thử', created_by: 'Trần Thị B' })).status === 201, 'Gửi góp ý');

console.log('Người quản lý và chủ web');
const mgr = client();
ok((await mgr('POST', '/auth/login', { username: 'quanly-b', password: 'sai' })).status === 401, 'Sai mật khẩu bị từ chối');
ok((await mgr('POST', '/auth/login', { username: 'quanly-b', password: 'quanly-thu-123' })).status === 200, 'Người quản lý Q7-02 đăng nhập');
const me = await mgr('GET', '/me');
ok(me.data.projects.find(p => p.id === 2)?.level === 'manager' && me.data.projects.find(p => p.id === 1)?.level === 'member', 'Quản lý Q7-02, chỉ là thành viên ở TD01');
ok((await mgr('PATCH', `/p/1/tasks/${LAN}`, { reviewer_id: 2, version: chk.data.version })).status === 403, 'Quản lý Q7-02 (thành viên ở TD01) không chọn người khác làm người kiểm');
ok((await mgr('GET', '/admin/overview')).status === 403, 'Người quản lý không vào được trang chủ web');

const owner = client();
ok((await owner('POST', '/auth/login', { username: 'chuweb', password: 'chuweb-thu-123' })).status === 200, 'Chủ web đăng nhập');
ok((await owner('PATCH', `/p/1/tasks/${LAN}`, { reviewer_id: 999, version: chk.data.version })).status === 400, 'Người kiểm phải là thành viên dự án');
const ap = await owner('PATCH', `/p/1/tasks/${LAN}`, { reviewer_id: 2, review_id: rvDone, version: chk.data.version });
ok(ap.status === 200 && ap.data.review_id === rvDone && ap.data.reviewer_id === 2, 'Chủ web (quản lý TD01) chọn người kiểm khác và duyệt hoàn thành');
const ev2 = await owner('GET', `/p/1/tasks/${LAN}/events`);
ok(ev2.data.some(e => e.field === 'reviewer_id' && e.new_value === 'Trần Thị B' && e.label === 'Người kiểm'), 'Lịch sử ghi người kiểm');
const B2 = await owner('GET', '/p/1/bootstrap');
ok(B2.data.linkToken === 'thu-td01-k7Qm2xR9vLpA4tWz' && B2.data.tasks.some(t => t.id === 17), 'Quản lý thấy mã link và việc đã lưu trữ');
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
ok((await guest('POST', '/p/1/images', { data: PNG })).status === 400, 'Chưa chọn tên thì không tải được ảnh');
const gup = await guest('POST', '/p/1/images', { data: PNG }, actor);
ok(gup.status === 201, 'Thành viên tải ảnh lên (ảnh chụp Zalo)');
const itImg = await guest('POST', '/p/1/intakes', { kind: 'noi_bo', content: `Ảnh chụp Zalo
[[img:${gup.data.id}]]` }, actor);
ok(itImg.status === 201 && itImg.data.content.includes('[[img:'), 'Mục tiếp nhận có ảnh');
ok((await owner('POST', '/p/1/images', { data: 'data:text/html;base64,PGI+' })).status === 400, 'Từ chối tệp không phải ảnh');
const img = await owner('POST', '/p/1/images', { data: PNG });
ok(img.status === 201 && img.data.id > 0, 'Quản lý tải ảnh lên');
const doc = await owner('POST', '/p/1/docs', { kind: 'convention', content: `Quy ước có ảnh\n[[img:${img.data.id}]]` });
ok(doc.status === 201, 'Thêm quy ước có ảnh');
ok((await owner('PATCH', `/p/1/docs/${gdoc.data.id}`, { content: 'Chủ web sửa' })).status === 200, 'Chủ web sửa được quy ước của thành viên');
ok((await owner('DELETE', `/p/1/docs/${gdoc.data.id}`, {})).status === 200, 'Chủ web xóa được quy ước');
const gimg = await guest('GET', `/p/1/images/${img.data.id}`);
ok(gimg.status === 200 && gimg.data.byteLength > 60, 'Thành viên xem được ảnh');
ok((await guest('GET', `/p/2/images/${img.data.id}`)).status === 403, 'Không xem ảnh qua dự án khác');
console.log('Hạng mục');
ok((await guest('POST', '/p/1/categories', { kind: 'section', value: 'C9' }, actor)).status === 403, 'Thành viên không thêm được hạng mục');
const c1 = await owner('POST', '/p/1/categories', { kind: 'section', value: 'C1' });
const c2 = await owner('POST', '/p/1/categories', { kind: 'section', value: 'C2' });
ok(c1.status === 201 && c2.status === 201 && c1.data.kind === 'section', 'Quản lý thêm hạng mục C1, C2');
const prio = cats.find(c => c.kind === 'priority').id;
ok((await guest('POST', '/p/1/tasks', { title: 'Sai hạng mục', section_id: prio }, actor)).status === 400, 'Không nhận giá trị danh mục khác làm hạng mục');
const sp = await guest('POST', '/p/1/tasks', { title: 'Việc thuộc C1', section_id: c1.data.id }, actor);
ok(sp.status === 201 && sp.data.section_id === c1.data.id, 'Thêm việc vào hạng mục C1');
const sk = await guest('POST', '/p/1/tasks', { title: 'Việc con C1', parent_id: sp.data.id, section_id: c2.data.id }, actor);
ok(sk.status === 201 && sk.data.section_id === c1.data.id, 'Việc con theo hạng mục của việc cha');
ok((await guest('PATCH', `/p/1/tasks/${sk.data.id}`, { section_id: c2.data.id, version: sk.data.version }, actor)).status === 400, 'Không đổi hạng mục riêng cho việc con');
const mv = await guest('PATCH', `/p/1/tasks/${sp.data.id}`, { section_id: c2.data.id, version: sp.data.version }, actor);
ok(mv.status === 200 && mv.data.section_id === c2.data.id, 'Đổi hạng mục của việc cha');
const Bs = await owner('GET', '/p/1/bootstrap');
ok(Bs.data.tasks.find(t => t.id === sk.data.id).section_id === c2.data.id, 'Việc con đổi hạng mục theo việc cha');
const evs = await owner('GET', `/p/1/tasks/${sp.data.id}/events`);
ok(evs.data.some(e => e.field === 'section_id' && e.label === 'Hạng mục' && e.old_value === 'C1' && e.new_value === 'C2'), 'Lịch sử ghi đổi hạng mục');
ok((await guest('POST', `/p/1/sections/${c2.data.id}/assign-unset`, {}, actor)).status === 403, 'Thành viên không gán hạng mục hàng loạt');
ok((await owner('POST', `/p/1/sections/${prio}/assign-unset`, {})).status === 400, 'Gán hàng loạt phải chọn đúng hạng mục');
const asg = await owner('POST', `/p/1/sections/${c2.data.id}/assign-unset`, {});
ok(asg.status === 200 && asg.data.changed > 10, 'Gán mọi việc chưa có hạng mục vào C2');
const Bs2 = await owner('GET', '/p/1/bootstrap');
ok(Bs2.data.tasks.every(t => t.section_id === c2.data.id), 'Mọi việc (kể cả việc con, việc lưu trữ) đã thuộc C2');
const ev3 = await owner('GET', `/p/1/tasks/${MODEL}/events`);
ok(ev3.data.some(e => e.field === 'section_id' && e.new_value === 'C2' && !e.old_value), 'Gán hàng loạt ghi lịch sử việc gốc');

const rot = await owner('POST', '/p/1/link/rotate', {});
ok(rot.status === 200 && rot.data.token !== 'thu-td01-k7Qm2xR9vLpA4tWz', 'Đổi link dự án');
ok((await guest('GET', '/p/1/bootstrap')).status === 403, 'Link cũ và cookie cũ hết hiệu lực ngay');
ok((await guest('POST', '/link', { token: rot.data.token })).status === 200, 'Link mới dùng được');
const np = await owner('POST', '/admin/projects', { code: 'THU', name: 'Dự án thử nhập' });
ok(np.status === 201, 'Chủ web tạo dự án mới');
const csv = '﻿BẢNG QUẢN LÝ TIẾN ĐỘ CÔNG VIỆC DỰ ÁN\nTheo dõi\nTên công việc,Người phụ trách,Mức ưu tiên,Trạng thái,Trạng thái người kiểm,Ngày bắt đầu,Hạn hoàn thành,Cảnh báo,Lưu ý\n1,Trần Đạt Duy,Cao,Hoàn thành,Hoàn thành,2026-11-01,2026-11-04,Đã hoàn thành,\n88,,Gấp,,,06/11/2026,27/11/2026,,"Ghi chú, có dấu phẩy"\n';
const im1 = await owner('POST', `/admin/projects/${np.data.id}/import`, { csv, source: 'sheet-thu' });
ok(im1.status === 200 && im1.data.created === 2 && im1.data.warnings.some(w => w.includes('Gấp')), 'Nhập CSV: tạo 2 việc, cảnh báo giá trị ngoài Danh mục');
const im2 = await owner('POST', `/admin/projects/${np.data.id}/import`, { csv, source: 'sheet-thu' });
ok(im2.data.created === 0 && im2.data.updated === 2, 'Nhập lại không tạo bản ghi trùng');
const hs = await owner('POST', `/p/${np.data.id}/categories`, { kind: 'section', value: 'C3' });
const csvSec = '﻿Tên công việc,Hạng mục,Người phụ trách\nViệc có hạng mục,C3,\nViệc sai hạng mục,C7,\n';
const im3 = await owner('POST', `/admin/projects/${np.data.id}/import`, { csv: csvSec, source: 'sheet-hm' });
const Bn = await owner('GET', `/p/${np.data.id}/bootstrap`);
ok(im3.status === 200 && Bn.data.tasks.find(t => t.title === 'Việc có hạng mục')?.section_id === hs.data.id && im3.data.warnings.some(w => w.includes('C7')), 'Nhập CSV đọc cột Hạng mục, cảnh báo hạng mục ngoài Danh mục');
const im4 = await owner('POST', `/admin/projects/${np.data.id}/import`, { csv, source: 'sheet-thu' });
ok(im4.data.updated === 2, 'Nhập lại Sheet không có cột Hạng mục vẫn chạy');
const ex = await owner('GET', '/admin/export');
ok(ex.status === 200 && ex.data.byteLength > 1000, 'Xuất toàn bộ dữ liệu (ZIP)');

console.log(failed ? `\n${failed} kiểm tra không đạt` : '\nTất cả kiểm tra đều đạt');
process.exit(failed ? 1 : 0);
