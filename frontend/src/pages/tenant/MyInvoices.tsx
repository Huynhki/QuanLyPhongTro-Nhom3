import { List } from 'antd';
import { Link } from 'react-router-dom';
import { QueryState, PageHeader, StatusTag, Money, DateText } from '../../components';
import { usePaged } from '../shared34';

export default function MyInvoices() {
  const { q, rows, pagination } = usePaged('/my/invoices');
  return (
    <>
      <PageHeader title="Hóa đơn của tôi" />
      <QueryState query={q}>
        <List dataSource={rows} pagination={{ ...pagination, align: 'center' }} renderItem={(i: any) => (
          <List.Item extra={<StatusTag kind="invoice" value={i.status} />}>
            <Link to={`/me/invoices/${i.id}`} style={{ display: 'block', width: '100%' }}>
              <div><b>{i.code}</b> · kỳ <DateText value={i.period_start} /></div>
              <div><Money value={i.total_amount} /> · hạn <DateText value={i.due_date} /></div>
            </Link>
          </List.Item>)} />
      </QueryState>
    </>
  );
}
