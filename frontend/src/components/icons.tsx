// Bộ icon riêng của TrọGọn: nét bo tròn + lớp tô nhạt. Giữ tên như @ant-design/icons để thay thế trực tiếp;
// bọc trong span.anticon để Menu, Button, Input, Segmented của antd canh lề như icon gốc.
import type { CSSProperties, ReactNode } from 'react';

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const F = { fill: 'currentColor', fillOpacity: 0.24, stroke: 'none' } as const;
const dot = (cx: number, cy: number, r = 1.1) => <circle cx={cx} cy={cy} r={r} fill="currentColor" />;

type P = { style?: CSSProperties; className?: string };
const make = (name: string, body: ReactNode) => {
  const C = ({ style, className }: P) => (
    <span role="img" aria-label={name} className={'anticon' + (className ? ' ' + className : '')} style={style}>
      <svg viewBox="0 0 24 24" width="1.25em" height="1.25em" focusable="false" aria-hidden="true">{body}</svg>
    </span>
  );
  C.displayName = name;
  return C;
};

const fileD = 'M7.5 3.5h6l5 5v10a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z';
const boltD = 'M13.2 3.5 6.6 12.9a.8.8 0 0 0 .7 1.3h3.9l-1 6.3 6.6-9.4a.8.8 0 0 0-.7-1.3h-3.9z';
const rcptD = 'M7 3.5h10A1.5 1.5 0 0 1 18.5 5v15l-2.6-1.6L13.3 20l-2.6-1.6L8.1 20l-2.6-1.6V5A1.5 1.5 0 0 1 7 3.5z';
const walD = 'M4 8a2.5 2.5 0 0 1 2.5-2.5h11A2.5 2.5 0 0 1 20 8v9.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z';
const bellD = 'M6.5 16.3V11a5.5 5.5 0 0 1 11 0v5.3l1.4 1.9a.6.6 0 0 1-.5 1H5.6a.6.6 0 0 1-.5-1z';
const wrD = 'M15.8 3.6a4.6 4.6 0 0 0-4.5 5.9l-6.6 6.6a2.1 2.1 0 0 0 3 3l6.6-6.6a4.6 4.6 0 0 0 5.9-4.5l-2.6 2.2-2.6-.7-.7-2.6z';
const warnD = 'M10.3 4.9a2 2 0 0 1 3.4 0l7 12.1a2 2 0 0 1-1.7 3H5a2 2 0 0 1-1.7-3z';
const bars: [number, number, number][] = [[4.5, 12, 7.5], [10.2, 6, 13.5], [15.9, 9.5, 10]];
const sq: [number, number][] = [[4, 4], [13.2, 4], [4, 13.2], [13.2, 13.2]];

const building = <>
  <rect {...F} x="4.5" y="3.5" width="10" height="17" rx="2" /><path {...S} d="M6.5 3.5h6a2 2 0 0 1 2 2v15h-10v-15a2 2 0 0 1 2-2z" />
  <path {...S} d="M14.5 9.5h3a2 2 0 0 1 2 2v9h-5M3.5 20.5h17" />
  {[[7, 7], [10.2, 7], [7, 11], [10.2, 11]].map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="2" height="2" rx=".7" fill="currentColor" />)}
  <path {...S} d="M8.6 20.5v-3h1.8v3" />
</>;
const grid = <>{sq.map(([x, y], i) => <g key={i}>{(i === 0 || i === 3) && <rect {...F} x={x} y={y} width="6.8" height="6.8" rx="2.2" />}<rect {...S} x={x} y={y} width="6.8" height="6.8" rx="2.2" /></g>)}</>;

export const HomeOutlined = make('home', <>
  <path {...F} d="M6 10.5 12 5.5l6 5V18.5A1.5 1.5 0 0 1 16.5 20h-9A1.5 1.5 0 0 1 6 18.5z" /><path {...S} d="M3.8 11.3 12 4.5l8.2 6.8" />
  <path {...S} d="M6 10v8.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V10" /><path {...S} d="M10 20v-3.8a2 2 0 0 1 4 0V20" />
</>);
export const FileTextOutlined = make('file-text', <><path {...F} d={fileD} /><path {...S} d={fileD} /><path {...S} d="M13.5 3.8V7a1.5 1.5 0 0 0 1.5 1.5h3.2" /><path {...S} d="M8.8 12.5h6.4M8.8 16h4" /></>);
export const ThunderboltOutlined = make('thunderbolt', <><path {...F} d={boltD} /><path {...S} d={boltD} /></>);
export const ProfileOutlined = make('profile', <><path {...F} d={rcptD} /><path {...S} d={rcptD} /><path {...S} d="M9 8.3h6M9 11.8h6M9 15.2h3.4" /></>);
export const CreditCardOutlined = make('credit-card', <><rect {...F} x="3" y="5.5" width="18" height="13" rx="3" /><rect {...S} x="3" y="5.5" width="18" height="13" rx="3" /><path {...S} d="M3.2 10h17.6M7 14.6h3.2" /></>);
export const WalletOutlined = make('wallet', <><path {...F} d={walD} /><path {...S} d={walD} /><path {...S} d="M20 11h-3.3a2.2 2.2 0 0 0 0 4.4H20" />{dot(16.8, 13.2, 1)}</>);
export const BarChartOutlined = make('bar-chart', <>{bars.map(([x, y, h]) => <g key={x}><rect {...F} x={x} y={y} width="3.6" height={h} rx="1.8" /><rect {...S} x={x} y={y} width="3.6" height={h} rx="1.8" /></g>)}</>);
export const BellOutlined = make('bell', <><path {...F} d={bellD} /><path {...S} d={bellD} /><path {...S} d="M10 21.2a2.3 2.3 0 0 0 4 0M12 3.6v1.9" /></>);
export const ToolOutlined = make('tool', <><path {...F} d={wrD} /><path {...S} d={wrD} /></>);
export const DashboardOutlined = make('dashboard', <>
  <path {...F} d="M4.5 16.5a7.5 7.5 0 1 1 15 0z" /><path {...S} d="M4.5 16.5a7.5 7.5 0 1 1 15 0" /><path {...S} d="M12 16.5l3.3-4.3" />{dot(12, 16.5, 1.5)}
  <path {...S} d="M7.2 12.2l.9.6M12 9v1M16.8 12.2l-.9.6" />
</>);
export const ShopOutlined = make('shop', building);
export const ApartmentOutlined = make('apartment', building);
export const TeamOutlined = make('team', <>
  <circle {...F} cx="9" cy="8.5" r="3.3" /><circle {...S} cx="9" cy="8.5" r="3.3" /><path {...S} d="M3.5 19.5a5.5 5.5 0 0 1 11 0" />
  <circle {...S} cx="16.6" cy="9.6" r="2.5" /><path {...S} d="M15.8 14.3a4.6 4.6 0 0 1 4.9 4.9" />
</>);
export const AppstoreOutlined = make('appstore', grid);
export const SettingOutlined = make('setting', <>
  <path {...S} d="M4.5 7h8.5M17.5 7h2M4.5 12h2.5M11.5 12h8M4.5 17h10M18.8 17h.7" />
  {[[15.2, 7], [9.2, 12], [16.6, 17]].map(([x, y]) => <g key={x}><circle {...F} cx={x} cy={y} r="2.2" /><circle {...S} cx={x} cy={y} r="2.2" /></g>)}
</>);
export const UserOutlined = make('user', <><circle {...F} cx="12" cy="8.3" r="3.8" /><circle {...S} cx="12" cy="8.3" r="3.8" /><path {...S} d="M5 20a7 7 0 0 1 14 0" /></>);
export const LogoutOutlined = make('logout', <><path {...S} d="M13.5 4.5h3.5a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-3.5" /><path {...S} d="M9.5 8 5.5 12l4 4M5.8 12h9" /></>);
export const InfoCircleOutlined = make('info-circle', <><circle {...F} cx="12" cy="12" r="8.5" /><circle {...S} cx="12" cy="12" r="8.5" /><path {...S} d="M12 11.2v5" />{dot(12, 7.9)}</>);
export const DollarOutlined = make('dollar', <>
  <circle {...F} cx="12" cy="12" r="8.5" /><circle {...S} cx="12" cy="12" r="8.5" />
  <path {...S} d="M14.6 9.4c-.4-.9-1.4-1.4-2.6-1.4-1.4 0-2.5.8-2.5 1.9s1.1 1.6 2.5 1.9 2.5.9 2.5 2.1-1.1 2-2.5 2c-1.2 0-2.2-.5-2.6-1.4M12 6.5V8M12 16v1.5" />
</>);
export const PercentageOutlined = make('percentage', <>
  <path {...S} d="M17.5 6.5 6.5 17.5" />
  {[7.6, 16.4].map(c => <g key={c}><circle {...F} cx={c} cy={c} r="2.4" /><circle {...S} cx={c} cy={c} r="2.4" /></g>)}
</>);
export const WarningOutlined = make('warning', <><path {...F} d={warnD} /><path {...S} d={warnD} /><path {...S} d="M12 9.8v4" />{dot(12, 16.8)}</>);
export const FallOutlined = make('fall', <><path {...S} d="M4 7.5l5.8 5.8 3.5-3.5 6.2 6.2" /><path {...S} d="M14.8 16.2h4.9v-4.9" /></>);
export const UnorderedListOutlined = make('unordered-list', <><path {...S} d="M9.5 7h10M9.5 12h10M9.5 17h10" />{dot(5.3, 7, 1.3)}{dot(5.3, 12, 1.3)}{dot(5.3, 17, 1.3)}</>);
export const BankOutlined = make('bank', <><path {...F} d="M4 9.3 12 4.8l8 4.5z" /><path {...S} d="M4 9.3 12 4.8l8 4.5z" /><path {...S} d="M6.5 12v5M10.2 12v5M13.8 12v5M17.5 12v5M4 20h16" /></>);
export const LockOutlined = make('lock', <>
  <rect {...F} x="5" y="10.5" width="14" height="10" rx="3" /><rect {...S} x="5" y="10.5" width="14" height="10" rx="3" />
  <path {...S} d="M8.3 10.5V8a3.7 3.7 0 0 1 7.4 0v2.5" />{dot(12, 15.5, 1.2)}
</>);
export const MenuOutlined = make('menu', <path {...S} d="M4.5 7h15M4.5 12h15M4.5 17h15" />);
export const LeftOutlined = make('left', <path {...S} strokeWidth={2.2} d="M14.5 6 8.5 12l6 6" />);
export const RightOutlined = make('right', <path {...S} strokeWidth={2.2} d="M9.5 6l6 6-6 6" />);
