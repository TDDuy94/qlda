// Cách tính trạng thái và cảnh báo hạn, theo phương án đã duyệt (giai-doan-0/phuong-an.md, mục 1).
import type { Cat, Task } from './types';

export type StateKey = 'done' | 'review' | 'rework' | 'paused' | 'doing' | 'unknown';
export const STATE_LABEL: Record<StateKey, string> = {
  done: 'Hoàn thành', review: 'Chờ duyệt', rework: 'Cần cập nhật', paused: 'Tạm dừng', doing: 'Đang thực hiện', unknown: 'Chưa xác định',
};

export function todayVN(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
}

export function makeLogic(cats: Cat[]) {
  const byId = new Map(cats.map(c => [c.id, c]));
  const meaning = (id: number | null) => (id ? byId.get(id)?.meaning ?? '' : '');
  const value = (id: number | null) => (id ? byId.get(id)?.value ?? '' : '');
  const today = todayVN();

  const state = (t: Task): StateKey => {
    const st = meaning(t.status_id);
    if (st === 'done') {
      const rv = meaning(t.review_id);
      return rv === 'done' ? 'done' : rv === 'rework' ? 'rework' : 'review';
    }
    if (st === 'paused') return 'paused';
    if (st === 'doing') return 'doing';
    return 'unknown';
  };
  const days = (t: Task) => (t.due_date ? Math.round((Date.parse(t.due_date) - Date.parse(today)) / 864e5) : null);
  const warn = (t: Task): { c: 'ok' | 'late' | 'today' | 'soon'; l: string } => {
    const k = state(t);
    if (k === 'done') return { c: 'ok', l: 'Đã hoàn thành' };
    if (k === 'paused') return { c: 'ok', l: 'Tạm dừng' };
    if (k === 'review') return { c: 'ok', l: 'Đang chờ duyệt' };
    const n = days(t);
    if (n === null) return { c: 'ok', l: '' };
    if (n < 0) return { c: 'late', l: `Quá hạn ${-n} ngày` };
    if (n === 0) return { c: 'today', l: 'Đến hạn hôm nay' };
    if (n <= 2) return { c: 'soon', l: `Sắp đến hạn (${n} ngày)` };
    return { c: 'ok', l: `Còn ${n} ngày` };
  };
  const isLate = (t: Task) => warn(t).c === 'late';
  const isSoon = (t: Task) => ['today', 'soon'].includes(warn(t).c);
  const catOf = (kind: Cat['kind'], m: string) => cats.find(c => c.kind === kind && c.meaning === m);
  return { state, warn, isLate, isSoon, value, meaning, catOf, today };
}
export type Logic = ReturnType<typeof makeLogic>;

export const fmtDate = (s: string | null | undefined) => {
  if (!s) return '';
  const [y, m, d] = s.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};
export const fmtTime = (iso: string | null | undefined) => {
  if (!iso) return '';
  return new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};
