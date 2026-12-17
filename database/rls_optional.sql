-- DỰNG LẠI từ tài liệu Thiết kế dữ liệu (mục 7.2), không phải tệp gốc. TÙY CHỌN: lớp cô lập thứ hai theo chủ trọ.
-- API đặt  SET LOCAL app.owner_id = '<id>'  ở đầu mỗi giao dịch. nhatky cho phép dòng owner_id NULL (đăng nhập).
CREATE OR REPLACE FUNCTION fn_chu_hien_tai() RETURNS bigint LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('app.owner_id', true), '')::bigint $$;
DO $$ DECLARE t text; BEGIN
  FOR t IN SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables x
             ON x.table_name = c.table_name AND x.table_schema = c.table_schema AND x.table_type = 'BASE TABLE'
           WHERE c.table_schema = 'public' AND c.column_name = 'owner_id' LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS pc_chu_tro ON %I', t);
    IF t = 'nhatky' THEN
      EXECUTE format('CREATE POLICY pc_chu_tro ON %I USING (owner_id = fn_chu_hien_tai() OR owner_id IS NULL) WITH CHECK (owner_id = fn_chu_hien_tai() OR owner_id IS NULL)', t);
    ELSE
      EXECUTE format('CREATE POLICY pc_chu_tro ON %I USING (owner_id = fn_chu_hien_tai()) WITH CHECK (owner_id = fn_chu_hien_tai())', t);
    END IF;
  END LOOP;
END $$;
