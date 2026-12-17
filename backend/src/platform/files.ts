import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Injectable } from '@nestjs/common';
import { Db, Tx } from './db';
import { Principal } from './auth';
import { BadRequest, NotFound, Unprocessable } from './errors';
const MAGIC: [string, number[]][] = [['image/jpeg', [0xff, 0xd8, 0xff]], ['image/png', [0x89, 0x50, 0x4e, 0x47]], ['application/pdf', [0x25, 0x50, 0x44, 0x46]]];
function sniff(b: Buffer): string | null {
  for (const [m, sig] of MAGIC) if (sig.every((x, i) => b[i] === x)) return m;
  if (b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
const PURPOSES = ['anh_phong', 'chan_dung', 'giay_to_dinh_danh', 'anh_yeu_cau', 'chung_tu_chi'];
@Injectable()
export class FileStore {
  dir = process.env.FILE_DIR ?? join(process.cwd(), 'storage');
  constructor(private db: Db) {}
  async save(c: Tx, me: Principal, file: Express.Multer.File, purpose: string): Promise<{ id: number }> {
    if (!file?.buffer) throw new BadRequest('Thiếu tệp');
    if (!PURPOSES.includes(purpose)) throw new BadRequest('Mục đích tệp không hợp lệ');
    if (file.size > 5242880 || file.buffer.length > 5242880) throw new Unprocessable('FILE_TOO_LARGE', 'Tệp tối đa 5 MB', 'file');
    const mime = sniff(file.buffer);
    if (!mime) throw new Unprocessable('FILE_TYPE', 'Chỉ nhận JPG, PNG, WebP hoặc PDF', 'file');
    if (mime === 'application/pdf' && ['anh_phong', 'chan_dung', 'anh_yeu_cau'].includes(purpose)) throw new Unprocessable('FILE_TYPE', 'Mục đích này chỉ nhận ảnh', 'file');
    const key = randomUUID();
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, key), file.buffer);
    const row = await c.one<{ id: number }>(
      `INSERT INTO tep_dinhkem(owner_id,storage_key,original_name,media_type,size_bytes,sha256,purpose,access_class,uploaded_by)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [me.ownerId, key, (file.originalname || 'tep').slice(0, 255), mime, file.buffer.length, createHash('sha256').update(file.buffer).digest(), purpose,
        purpose === 'anh_phong' ? 'nguoi_thue_lien_ket' : 'rieng_tu', me.accountId]);
    return { id: row!.id };
  }
  /** Chỉ trả tệp thuộc chủ của `me` (người thuê: chỉ tệp công bố). Không thấy -> 404. */
  async stream(id: number, me?: Principal) {
    const r = (await this.db.query(`SELECT storage_key,media_type,original_name,owner_id,access_class FROM tep_dinhkem WHERE id=$1 AND archived_at IS NULL`, [id]))[0];
    if (!r || (me && (r.owner_id !== me.ownerId || (me.role === 'TENANT' && r.access_class !== 'nguoi_thue_lien_ket')))) throw new NotFound();
    // người thuê chỉ xem ảnh của phòng thuộc hợp đồng mình (kiểm quyền bước 3)
    if (me?.role === 'TENANT' && !(await this.db.query(`SELECT 1 FROM anh_phong a JOIN hopdong h ON h.room_id=a.room_id AND h.owner_id=a.owner_id
      JOIN thanhvien_hopdong m ON m.contract_id=h.id WHERE a.file_id=$1 AND a.owner_id=$2 AND m.tenant_id=$3`, [id, me.ownerId, me.tenantId])).length) throw new NotFound();
    return { stream: createReadStream(join(this.dir, r.storage_key)), mime: r.media_type as string, name: r.original_name as string };
  }
}
