export type Pose = 'hello' | 'empty' | 'error' | 'done';
const FX: Record<Pose, string> = { hello: 'none', empty: 'grayscale(.5) opacity(.85)', error: 'hue-rotate(-20deg) saturate(1.2)', done: 'drop-shadow(0 0 8px var(--c-brand))' };
const BADGE: Record<Pose, string> = { hello: '👋', empty: '…', error: '?!', done: '✓' };
// Ốc Gọn: ảnh Stitch trong suốt public/oc-gon.png; pose khác nhau bằng filter + huy hiệu nhỏ.
// disc: nền tròn sáng sau linh vật khi đặt trên nền màu (ốc xanh lẫn vào nền xanh)
export function Mascot({ pose = 'hello', size = 140, disc }: { pose?: Pose; size?: number; disc?: boolean }) {
  return (
    <span style={{ position: 'relative', display: 'inline-block', width: size, height: size, ...(disc && { background: 'radial-gradient(circle, #fff 62%, rgba(255,255,255,.55) 70%, transparent 71%)', borderRadius: '50%' }) }}>
      <img src="/oc-gon.png" alt={`Ốc Gọn (${pose})`} width={size} height={size} style={{ objectFit: 'contain', filter: FX[pose], boxSizing: 'border-box', padding: disc ? size * 0.1 : 0 }} />
      {pose !== 'hello' && <span aria-hidden="true" style={{ position: 'absolute', right: 0, top: 0, background: pose === 'done' ? 'var(--c-brand)' : pose === 'error' ? 'var(--c-danger)' : 'var(--c-accent)', color: '#fff', borderRadius: 999, minWidth: size * 0.22, textAlign: 'center', fontWeight: 700, fontSize: size * 0.13, padding: '2px 6px' }}>{BADGE[pose]}</span>}
    </span>
  );
}
export default Mascot;
