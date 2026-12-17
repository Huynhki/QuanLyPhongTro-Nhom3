import { useState } from 'react';
import { Button, Card, Descriptions, Popconfirm, Select, Space, Table, Tabs, Upload, Image, Input, InputNumber, Switch } from 'antd';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { api, getAll } from '../../api/client';
import { PageHeader, QueryState, StatusTag, Money, DateText, DatePick, FormModal, Field, handleErr, opts } from './_kit';
import { roomSchema, roomFields, useBranches } from './Rooms';

const assetSchema = z.object({ name: z.string().trim().min(1, 'Nhập tên tài sản').max(100, 'Tối đa 100 ký tự'), quantity: z.number({ invalid_type_error: 'Nhập số lượng' }).int('Số nguyên').min(1, 'Tối thiểu 1'), condition_note: z.string().nullable().optional() });
const handSchema = z.object({ contract_id: z.number({ invalid_type_error: 'Chọn hợp đồng', required_error: 'Chọn hợp đồng' }), kind: z.enum(['nhan_phong', 'tra_phong']), handover_date: z.string({ invalid_type_error: 'Chọn ngày', required_error: 'Chọn ngày' }).min(1, 'Chọn ngày'), general_note: z.string().optional() });
const KIND = { nhan_phong: 'Nhận phòng', tra_phong: 'Trả phòng' };
const HSTATUS: Record<string, string> = { nhap: 'Nháp', da_xac_nhan: 'Đã xác nhận' };

export default function RoomDetail() {
  const { id } = useParams(); const qc = useQueryClient();
  const [edit, setEdit] = useState(false); const [asset, setAsset] = useState<any | null | undefined>(undefined); const [hand, setHand] = useState(false); const [busy, setBusy] = useState(false);
  const room = useQuery({ queryKey: ['room', id], queryFn: () => api.get(`/rooms/${id}`) });
  const assets = useQuery({ queryKey: ['room', id, 'assets'], queryFn: () => api.get(`/rooms/${id}/assets`) });
  const photos = useQuery({ queryKey: ['room', id, 'photos'], queryFn: () => api.get(`/rooms/${id}/photos`) });
  const handovers = useQuery({ queryKey: ['room', id, 'handovers'], queryFn: () => api.get(`/rooms/${id}/handovers`) });
  const contracts = useQuery({ queryKey: ['room', id, 'contracts'], enabled: hand, queryFn: () => getAll('/contracts', { room_id: id }).then(r => (r.items as any[]).filter(c => c.status !== 'CANCELLED')) });
  const branches = useBranches();
  const reload = () => qc.invalidateQueries({ queryKey: ['room', id] });
  const r = room.data;
  const arr = (d: any) => (Array.isArray(d) ? d : d?.items) ?? [];
  const archive = async () => { setBusy(true); try { await api.post(`/rooms/${id}/archive`, { version: r.version }); reload(); } catch (e) { handleErr(e, undefined, reload); } finally { setBusy(false); } };
  const toggleMaint = async (v: boolean) => { try { await api.patch(`/rooms/${id}`, { under_maintenance: v, version: r.version }); reload(); } catch (e) { handleErr(e, undefined, reload); } };
  const stopAsset = async (a: any) => { try { await api.patch(`/assets/${a.id}`, { discontinued: true, version: a.version }); assets.refetch(); } catch (e) { handleErr(e, undefined, () => assets.refetch()); } };
  const upload = async (file: File) => { const fd = new FormData(); fd.append('file', file); try { await api.upload(`/rooms/${id}/photos`, fd); photos.refetch(); } catch (e) { handleErr(e); } return false; };
  const removePhoto = async (pid: number) => { try { await api.post(`/photos/${pid}/remove`, {}); photos.refetch(); } catch (e) { handleErr(e); } };
  return (
    <QueryState query={room}>
      <PageHeader title={r ? `Phòng ${r.code}` : 'Phòng'} subtitle={r?.branch_name} extra={r && !r.archived_at && <Space wrap>
        <Button onClick={() => setEdit(true)}>Sửa</Button>
        <Popconfirm title="Lưu trữ phòng?" onConfirm={archive}><Button danger loading={busy}>Lưu trữ</Button></Popconfirm></Space>} />
      {r && <Card style={{ marginBottom: 16 }}><Descriptions column={{ xs: 1, sm: 3 }} size="small">
        <Descriptions.Item label="Trạng thái"><StatusTag kind="room" value={r.status} /></Descriptions.Item>
        <Descriptions.Item label="Tầng">{r.floor_no}</Descriptions.Item><Descriptions.Item label="Loại">{r.room_type}</Descriptions.Item>
        <Descriptions.Item label="Diện tích">{r.area_m2} m²</Descriptions.Item><Descriptions.Item label="Giá niêm yết"><Money value={r.list_price} /></Descriptions.Item>
        <Descriptions.Item label="Sức chứa">{r.capacity}</Descriptions.Item>
        <Descriptions.Item label="Bảo trì"><Switch checked={!!r.under_maintenance} onChange={toggleMaint} /></Descriptions.Item>
        <Descriptions.Item label="Mô tả" span={2}>{r.description}</Descriptions.Item>
      </Descriptions></Card>}
      <Tabs items={[
        { key: 'a', label: 'Tài sản', children: <>{!r?.archived_at && <Button style={{ marginBottom: 12 }} onClick={() => setAsset(null)}>Thêm tài sản</Button>}<Table scroll={{ x: 'max-content' }} rowKey="id" size="small" dataSource={arr(assets.data)} loading={assets.isLoading} pagination={false} columns={[{ title: 'Tên', dataIndex: 'name' }, { title: 'Số lượng', dataIndex: 'quantity' }, { title: 'Tình trạng', dataIndex: 'condition_note' },
          { title: '', render: (_, a: any) => <Space><Button size="small" onClick={() => setAsset(a)}>Sửa</Button><Popconfirm title="Ngừng dùng tài sản này?" onConfirm={() => stopAsset(a)}><Button size="small">Ngừng dùng</Button></Popconfirm></Space> }]} /></> },
        { key: 'p', label: 'Ảnh', children: <><Upload accept="image/*" showUploadList={false} beforeUpload={upload}><Button>Tải ảnh lên (≤ 5MB)</Button></Upload>
          <Space wrap style={{ marginTop: 12 }} align="start">{arr(photos.data).map((p: any) => <Space key={p.id} direction="vertical"><Image width={120} src={`/api/v1/files/${p.file_id ?? p.id}`} /><Button size="small" onClick={() => removePhoto(p.id)}>Gỡ</Button></Space>)}</Space></> },
        { key: 'h', label: 'Bàn giao', children: <>{!r?.archived_at && <Button style={{ marginBottom: 12 }} onClick={() => setHand(true)}>Lập biên bản</Button>}<Table scroll={{ x: 'max-content' }} rowKey="id" expandable={{ expandedRowRender: (h: any) => <Table scroll={{ x: 'max-content' }} rowKey="line_no" size="small" pagination={false} dataSource={h.items} columns={[{ title: 'Tài sản', dataIndex: 'asset_name' }, { title: 'Số lượng', dataIndex: 'quantity' }, { title: 'Tình trạng', dataIndex: 'condition_text' }]} /> }} size="small" dataSource={arr(handovers.data)} loading={handovers.isLoading} pagination={false} columns={[{ title: 'Ngày', dataIndex: 'handover_date', render: v => <DateText value={v} /> }, { title: 'Hợp đồng', dataIndex: 'contract_code' }, { title: 'Loại', dataIndex: 'kind', render: (v: string) => (KIND as any)[v] ?? v }, { title: 'Ghi chú', dataIndex: 'general_note' }, { title: 'Trạng thái', dataIndex: 'status', render: (v: string) => HSTATUS[v] ?? v }]} /></> },
      ]} />
      <FormModal<any> title={asset ? 'Sửa tài sản' : 'Thêm tài sản'} open={asset !== undefined} onClose={() => setAsset(undefined)} schema={assetSchema} defaults={asset ? { name: asset.name, quantity: asset.quantity, condition_note: asset.condition_note ?? '' } : { name: '', quantity: 1, condition_note: '' }} onReload={() => assets.refetch()}
        submit={async v => { const body = { ...v, condition_note: v.condition_note || undefined }; if (asset) await api.patch(`/assets/${asset.id}`, { ...body, version: asset.version }); else await api.post(`/rooms/${id}/assets`, body); assets.refetch(); }}
        render={c => <><Field control={c} name="name" label="Tên tài sản" required><Input /></Field><Field control={c} name="quantity" label="Số lượng" required><InputNumber min={1} /></Field><Field control={c} name="condition_note" label="Tình trạng"><Input /></Field></>} />
      <FormModal<any> title="Lập biên bản bàn giao" open={hand} onClose={() => setHand(false)} schema={handSchema} defaults={{ contract_id: undefined, kind: 'nhan_phong', handover_date: undefined, general_note: '' }}
        submit={async v => { await api.post(`/rooms/${id}/handovers`, { ...v, status: 'da_xac_nhan' }); handovers.refetch(); }}
        render={c => <><p style={{ marginTop: 0 }}>Biên bản ghi lại danh mục tài sản đang dùng của phòng. Sau khi xác nhận thì không sửa được.</p>
          <Field control={c} name="contract_id" label="Hợp đồng" required><Select loading={contracts.isLoading} options={(contracts.data ?? []).map(x => ({ value: x.id, label: `${x.code} · ${x.representative_name ?? ''}` }))} /></Field>
          <Field control={c} name="kind" label="Loại biên bản" required><Select options={opts(KIND)} /></Field><Field control={c} name="handover_date" label="Ngày bàn giao" required><DatePick /></Field><Field control={c} name="general_note" label="Ghi chú"><Input.TextArea rows={2} /></Field></>} />
      <FormModal<any> title="Sửa phòng" open={edit} onClose={() => setEdit(false)} schema={roomSchema} defaults={{ ...r, area_m2: r && Number(r.area_m2) }} onReload={reload}
        submit={async v => { await api.patch(`/rooms/${id}`, { ...v, version: r.version }); reload(); }} render={c => roomFields(c, branches.data ?? [], false)} />
    </QueryState>
  );
}
