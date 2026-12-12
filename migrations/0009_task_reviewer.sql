-- Người kiểm được người quản lý đề xuất cho công việc. Ai trong dự án cũng đổi được trạng thái người kiểm.
ALTER TABLE tasks ADD COLUMN reviewer_id INTEGER REFERENCES people(id);
