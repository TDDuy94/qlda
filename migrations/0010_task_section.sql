-- Hạng mục của công việc (ví dụ C1, C2, C3). Hạng mục là một loại danh mục (categories.kind = 'section')
-- do người quản lý dự án tự đặt. Việc con luôn theo hạng mục của việc cha.
-- Việc cũ chưa có hạng mục: người quản lý gán hàng loạt trong trang Quản lý dự án.
ALTER TABLE tasks ADD COLUMN section_id INTEGER REFERENCES categories(id);
