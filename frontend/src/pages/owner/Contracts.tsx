import { useState } from 'react';
import { Button, Input, Select, Space, Table } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api, qs } from '../../api/client';
import { PageHeader, QueryState, StatusTag, Money, DateText, CONTRACT_STATUS, opts } from './_kit';

export default function Contracts() {
  const nav = useNavigate();
  const [f, setF] = useState<{ q?: string; status?: string }>({}); const [page, setPage] = useState(1);
  const list = useQuery({ queryKey: ['contracts', f, page], queryFn: () => api.get(`/contracts${qs({ ...f, page, size: 20 })}`) });
  return (
    <>
      <PageHeader title="Hợp đồng" extra={<Button type="primary" onClick={() => nav('/app/contracts/new')}>Lập hợp đồng</Button>} />
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search allowClear placeholder="Mã hợp đồng, phòng, người thuê" style={{ width: 280 }} onSearch={q => { setF({ ...f, q }); setPage(1); }} />
        <Select allowClear placeholder="Mọi trạng thái" style={{ width: 180 }} options={opts(CONTRACT_STATUS)} onChange={status => { setF({ ...f, status }); setPage(1); }} />
      </Space>
      <QueryState query={list} empty={list.data && !list.data.items?.length}>
        <Table scroll={{ x: 'max-content' }} rowKey="id" dataSource={list.data?.items} onRow={(r: any) => ({ onClick: () => nav(`/app/contracts/${r.id}`), style: { cursor: 'pointer' } })}
          pagination={{ current: page, pageSize: 20, total: list.data?.total, onChange: setPage, showSizeChanger: false }} columns={[
            { title: 'Mã', dataIndex: 'code' }, { title: 'Phòng', render: (_, r: any) => `${r.branch_name ?? ''} / ${r.room_code ?? ''}` }, { title: 'Đại diện', dataIndex: 'representative_name' },
            { title: 'Bắt đầu', dataIndex: 'start_date', render: v => <DateText value={v} /> }, { title: 'Hết hạn', dataIndex: 'end_date', render: v => <DateText value={v} /> },
            { title: 'Giá thuê', dataIndex: 'monthly_rent', render: v => v != null && <Money value={v} /> }, { title: 'Trạng thái', dataIndex: 'status', render: v => <StatusTag kind="contract" value={v} /> },
          ]} />
      </QueryState>
    </>
  );
}
