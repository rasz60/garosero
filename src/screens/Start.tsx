import { useNav } from '../App';
import { Icon } from '../components/ui';

const TILES: { bg: string; ch?: string; fg?: string; deep?: string }[] = [
  { bg: '#262B35' }, { bg: '#1B1F27' }, { bg: '#3A4150' }, { bg: '#1B1F27' },
  { bg: '#1B1F27' }, { bg: '#FFFFFF', ch: '가', fg: '#0E1014', deep: '#B9C0CC' }, { bg: '#C8F031', ch: '로', fg: '#0E1014', deep: '#86A616' }, { bg: '#262B35' },
  { bg: '#3A4150' }, { bg: '#1B1F27' }, { bg: '#2F5BFF', ch: '세', fg: '#FFFFFF', deep: '#1A36A8' }, { bg: '#1B1F27' },
  { bg: '#1B1F27' }, { bg: '#262B35' }, { bg: '#1B1F27' }, { bg: '#3A4150' },
];

export default function Start() {
  const nav = useNav();
  return (
    <div className="screen dark" style={{ overflow: 'hidden' }}>
      <div aria-hidden="true" style={{ position: 'absolute', left: -40, bottom: 120, width: 520, height: 420, background: 'var(--lime)', clipPath: 'polygon(0 38%, 78% 0, 100% 12%, 100% 30%, 0 100%)', zIndex: -1 }} />
      <div aria-hidden="true" style={{ position: 'absolute', right: -10, top: 150, width: 160, height: 150, background: 'var(--lime)', clipPath: 'polygon(100% 0, 100% 100%, 0 52%)', zIndex: -1 }} />
      <div aria-hidden="true" style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: 330, background: 'var(--ink)', clipPath: 'polygon(0 40%, 100% 0, 100% 100%, 0 100%)', zIndex: -1 }} />
      <div aria-hidden="true" style={{ position: 'absolute', right: -40, top: 330, width: 300, height: 300, transform: 'rotate(-28deg) skewX(8deg)', display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10, zIndex: -1 }}>
        {TILES.map((t, i) => (
          <div
            key={i}
            style={{
              borderRadius: t.ch ? 14 : 12,
              background: t.bg,
              color: t.fg,
              fontWeight: 900,
              fontSize: 44,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: t.ch ? `0 8px 0 ${t.deep}, 0 18px 30px rgba(0,0,0,.5)` : '0 5px 0 #07080B, inset 0 1px 0 rgba(255,255,255,.06)',
            }}
          >
            {t.ch}
          </div>
        ))}
      </div>

      <div style={{ padding: '96px 28px 0', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="display" style={{ fontSize: 13, fontWeight: 600, letterSpacing: 4, color: 'var(--lime)' }}>GAROSERO</div>
        <h1 className="extrude-dark" style={{ margin: 0, fontSize: 92, lineHeight: 0.92, fontWeight: 900, letterSpacing: -4, transform: 'skewX(-9deg)' }}>
          가로
          <br />
          세로
        </h1>
        <div style={{ fontSize: 18, fontWeight: 600, lineHeight: 1.4, color: '#E6E9EF' }}>
          오늘의 낱말을
          <br />
          정복할 시간!
        </div>
      </div>

      <div style={{ flex: 1 }} />
      <div style={{ padding: '0 28px 56px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        <button type="button" className="btn btn-ink block" style={{ height: 62, fontSize: 19, border: '2px solid var(--lime)' }} onClick={() => nav.push({ name: 'nickname' })}>
          게임 시작하기 {Icon.arrow()}
        </button>
      </div>
    </div>
  );
}
