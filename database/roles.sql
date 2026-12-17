-- Dựng lại từ tài liệu Thiết kế dữ liệu, không phải tệp gốc. Ba vai trò CSDL (mục 7.1).
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='app_ro') THEN CREATE ROLE app_ro LOGIN PASSWORD 'app_ro'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='app_rw') THEN CREATE ROLE app_rw LOGIN PASSWORD 'app_rw'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='app_worker') THEN CREATE ROLE app_worker LOGIN PASSWORD 'app_worker'; END IF;
END $$;
GRANT USAGE ON SCHEMA public TO app_ro, app_rw, app_worker;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO app_ro, app_rw, app_worker;
-- app_rw: ghi bảng nghiệp vụ
GRANT INSERT, UPDATE ON ALL TABLES IN SCHEMA public TO app_rw;
-- chín bảng chỉ INSERT (kythue, hangdoi_email gồm trong danh sách INSERT-only)
REVOKE UPDATE ON nhatky, thanhtoan, giaodich_coc, phanhoi_yeucau, lichsu_yeucau, lichsu_hopdong, dieukhoan_hopdong, dieukhoan_dichvu, kythue FROM app_rw;
REVOKE UPDATE ON hangdoi_email FROM app_rw;
GRANT DELETE ON chitiet_hoadon, chitiet_bangiao TO app_rw;
-- app_worker
GRANT INSERT ON thongbao, nguoinhan_thongbao, hangdoi_email, lichchay_nhac, nhatky TO app_worker;
GRANT UPDATE ON hangdoi_email, lichchay_nhac, nguoinhan_thongbao TO app_worker;
GRANT DELETE ON khoa_chongtrung, phien, tep_dinhkem TO app_worker;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO app_rw, app_worker;
