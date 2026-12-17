import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
export function FeatureTile({ icon, color, title, desc, to }: { icon: ReactNode; color: string; title: string; desc?: string; to?: string }) {
  const body = (
    <div className="page-card" style={{ display: 'flex', gap: 14, alignItems: 'center', boxSizing: 'border-box' }}>
      <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: 15, backgroundColor: color, backgroundImage: 'linear-gradient(145deg, rgba(255,255,255,.22), rgba(255,255,255,0) 60%)', boxShadow: 'inset 0 -2px 0 rgba(0,0,0,.08)', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 22, flex: 'none' }}>{icon}</span>
      <span><b style={{ display: 'block', color: 'var(--c-text)' }}>{title}</b>{desc && <small style={{ color: 'var(--c-text-muted)' }}>{desc}</small>}</span>
    </div>
  );
  return to ? <Link to={to} style={{ display: 'block' }}>{body}</Link> : body;
}
export default FeatureTile;
