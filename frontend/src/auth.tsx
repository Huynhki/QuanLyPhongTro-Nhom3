import { useQuery } from '@tanstack/react-query';
import { Navigate, useLocation } from 'react-router-dom';
import { Spin } from 'antd';
import type { ReactNode } from 'react';
import { fetchMe, type Me } from './api/client';
export function useMe() { return useQuery<Me>({ queryKey: ['me'], queryFn: fetchMe, retry: false, staleTime: 60_000 }); }
export function RequireRole({ role, children }: { role: 'OWNER' | 'TENANT'; children: ReactNode }) {
  const q = useMe(); const loc = useLocation();
  if (q.isLoading) return <div style={{ padding: 80, textAlign: 'center' }}><Spin size="large" /></div>;
  if (q.isError || !q.data) return <Navigate to={'/login?next=' + encodeURIComponent(loc.pathname + loc.search)} replace />;
  if (q.data.user.role !== role) return <Navigate to={q.data.user.role === 'OWNER' ? '/app' : '/me'} replace />;
  return <>{children}</>;
}
