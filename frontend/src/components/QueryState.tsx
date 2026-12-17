import { Mascot } from './brand/Mascot';
import { Alert, Button, Skeleton } from 'antd';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
export function QueryState({ query, empty, children }: { query: UseQueryResult<any, any>; empty?: boolean | ReactNode; children: ReactNode }) {
  if (query.isLoading) return <Skeleton active paragraph={{ rows: 5 }} />;
  if (query.isError) return <Alert type="error" showIcon message={(query.error as Error)?.message || 'Không tải được dữ liệu'} action={<Button size="small" onClick={() => query.refetch()}>Thử lại</Button>} />;
  const d = query.data;
  const list = Array.isArray(d) ? d : d?.items;
  if (Array.isArray(list) && list.length === 0 && empty !== false) return <>{empty && empty !== true ? empty : <div style={{ textAlign: 'center', padding: 24 }}><Mascot pose="empty" size={110} /><div style={{ color: 'var(--c-text-muted)' }}>Chưa có dữ liệu</div></div>}</>;
  return <>{children}</>;
}
export default QueryState;
