import categories from './default-categories.json';

// Danh mục mặc định cho dự án mới, lấy theo tab "Danh mục" của Google Sheets.
export const DEFAULT_CATEGORIES = categories as { kind: 'status' | 'priority' | 'review'; value: string; meaning: string }[];

export const INTAKE_KINDS = {
  yeu_cau_kh: 'Yêu cầu từ CĐT',
  phan_hoi_kh: 'Yêu cầu từ đơn vị tư vấn',
  noi_bo: 'Trao đổi nội bộ',
} as const;
export type IntakeKind = keyof typeof INTAKE_KINDS;

export const FEEDBACK_STATUSES = ['Mới', 'Đang xem xét', 'Đã xử lý'] as const;
