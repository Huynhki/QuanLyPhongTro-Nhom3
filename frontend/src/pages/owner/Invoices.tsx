import { Alert, Button, Form, Input, Modal, Select, Space, Table } from 'antd';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { api } from '../../api/client';
import { PageHeader, QueryState, StatusTag, Money, DateText } from '../../components';
import { useErr, useOptions, usePaged } from '../shared34';

const STATUS = [['DRAFT', 'Nháp'], ['ISSUED', 'Đã phát hành'], ['OVERDUE', 'Quá hạn'], ['PAID', 'Đã thanh toán'], ['CANCELLED', 'Đã hủy']].map(([value, label]) => ({ value, label }));

export default function Invoices() {
  const nav = useNavigate();
  const [status, setStatus] = useState<string>();
  const [branch, setBranch] = useState<number>();
  const [text, setText] = useState('');
  const [kw, setKw] = useState('');
  const { q, rows, pagination, setPage } = usePaged('/invoices', { status, branch_id: branch, q: kw });
  const branches = useOptions('/branches');
  const contracts = useOptions('/contracts');
  const [open, setOpen] = useState(false);
  const [cid, setCid] = useState<number>();
  const [period, setPeriod] = useState<string>();
  const onErr = useErr();
  const periods = useQuery({ queryKey: ['periods', cid], enabled: !!cid && open, queryFn: () => api.get<any>(`/contracts/${cid}/periods`) });
  const plist: any[] = Array.isArray(periods.data) ? periods.data : periods.data?.items ?? [];
  const preview = useQuery({ queryKey: ['preview', cid, period], enabled: !!cid && !!period,
    queryFn: () => api.post<any>('/invoices/preview', { contract_id: cid, period_start: period }) });
  const create = useMutation({
    mutationFn: () => api.post<any>('/invoices', { contract_id: cid, period_start: period }),
    onSuccess: (r) => nav(`/app/invoices/${r.id}`), onError: onErr,
  });
  return (
    <>
      <PageHeader title="Hóa đơn" extra={<Button type="primary" onClick={() => { setCid(undefined); setPeriod(undefined); setOpen(true); }}>Lập hóa đơn</Button>} />
      <Space wrap style={{ marginBottom: 12 }}>
        <Select allowClear placeholder="Trạng thái" style={{ width: 160 }} options={STATUS} value={status} onChange={v => { setStatus(v); setPage(1); }} />
        <Select allowClear placeholder="Dãy trọ" style={{ width: 180 }} value={branch} onChange={v => { setBranch(v); setPage(1); }}
          options={(branches.data?.items ?? []).map((b: any) => ({ value: b.id, label: b.name }))} />
        <Input.Search allowClear placeholder="Mã, phòng, người thuê" value={text} onChange={e => setText(e.target.value)}
          onSearch={v => { setKw(v); setPage(1); }} style={{ width: 240 }} />
      </Space>
      <QueryState query={q}>
        <Table rowKey="id" dataSource={rows} pagination={pagination} loading={q.isFetching} scroll={{ x: 820 }}
          onRow={r => ({ onClick: () => nav(`/app/invoices/${r.id}`), style: { cursor: 'pointer' } })}
          columns={[
            { title: 'Mã', dataIndex: 'code', render: (v: string) => v || '(nháp)' },
            { title: 'Phòng', dataIndex: 'room_code' },
            { title: 'Người thuê', dataIndex: 'tenant_name' },
            { title: 'Kỳ', dataIndex: 'period_start', render: (v: string) => <DateText value={v} /> },
            { title: 'Hạn đóng', dataIndex: 'due_date', render: (v: string) => <DateText value={v} /> },
            { title: 'Tổng tiền', dataIndex: 'total_amount', align: 'right', render: (v: number) => <Money value={v} /> },
            { title: 'Trạng thái', dataIndex: 'status', render: (v: string) => <StatusTag kind="invoice" value={v} /> },
          ]} />
      </QueryState>
      <Modal open={open} title="Lập hóa đơn nháp" onCancel={() => setOpen(false)} okText="Tạo nháp" cancelText="Đóng"
        okButtonProps={{ disabled: !preview.data }} confirmLoading={create.isPending} onOk={() => create.mutate()} destroyOnClose>
        <Form layout="vertical">
          <Form.Item label="Hợp đồng" required>
            <Select aria-label="Hợp đồng" showSearch optionFilterProp="label" value={cid} onChange={v => { setCid(v); setPeriod(undefined); }}
              options={(contracts.data?.items ?? []).map((c: any) => ({ value: c.id, label: `${c.code ?? c.id} · ${c.room_code ?? ''}` }))} />
          </Form.Item>
          <Form.Item label="Kỳ thu" required>
            <Select aria-label="Kỳ thu" value={period} onChange={setPeriod} loading={periods.isLoading} disabled={!cid}
              options={plist.map((p: any) => ({ value: p.period_start, label: <><DateText value={p.period_start} /> → <DateText value={p.period_end} /></> }))} />
          </Form.Item>
        </Form>
        {preview.isError && <Alert type="error" showIcon message={(preview.error as Error).message} />}
        {preview.data && (
          <Table size="small" rowKey={(r: any) => r.line_no ?? r.description} pagination={false} dataSource={preview.data.lines}
            columns={[{ title: 'Nội dung', dataIndex: 'description' }, { title: 'Thành tiền', dataIndex: 'amount', align: 'right', render: (v: number) => <Money value={v} /> }]}
            summary={() => <Table.Summary.Row><Table.Summary.Cell index={0}><b>Tổng</b></Table.Summary.Cell><Table.Summary.Cell index={1} align="right"><b><Money value={preview.data.total} /></b></Table.Summary.Cell></Table.Summary.Row>} />
        )}
      </Modal>
    </>
  );
}
