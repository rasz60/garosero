import { useEffect, useState } from 'react';
import { useNav } from '../App';
import { HomeButton } from '../components/HomeButton';
import { Decor, Icon } from '../components/ui';
import { api, type RankKind, type RankRow, type RankScope } from '../lib/api';

const MEDAL = ['var(--lime)', '#c9cfd9', '#e0a15a'];
const AVATAR = ['#ffc21a', '#7cf2c4', '#9db4ff', '#ffb4c8', '#c9cfd9'];

export default function Ranking() {
  const nav = useNav();
  const [kind, setKind] = useState<RankKind>('score');
  const [scope, setScope] = useState<RankScope>('all');
  const [rows, setRows] = useState<RankRow[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    setRows(null);
    setError(false);
    api
      .rankings(kind, scope, nav.userKey)
      .then((r) => alive && setRows(r))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [kind, scope, nav.userKey]);

  const unit = kind === 'score' ? '점' : '문제';
  const me = rows?.find((r) => r.isMe);
  const top = rows?.filter((r) => r.rank <= 50) ?? [];

  return (
    <div className="screen dark" style={{ height: '100dvh' }}>
      <Decor />
      <div style={{ padding: '20px 20px 0', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <HomeButton />
          <h1 className="h1 extrude-dark" style={{ flex: 1, textAlign: 'center' }}>
            랭킹
          </h1>
          <span style={{ width: 44 }} />
        </div>
        <div className="seg">
          <button type="button" aria-pressed={kind === 'score'} onClick={() => setKind('score')}>
            점수 랭킹
          </button>
          <button type="button" aria-pressed={kind === 'today'} onClick={() => setKind('today')}>
            오늘 최다 풀이
          </button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          {(
            [
              ['all', '전체'],
              ['ko', '한국어'],
              ['en', 'English'],
            ] as [RankScope, string][]
          ).map(([id, label]) => (
            <button key={id} type="button" className="chip" aria-pressed={scope === id} onClick={() => setScope(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          {kind === 'score' ? '누적 점수 기준' : '오늘 0시(한국 시간)부터 푼 문제 수 · 같으면 먼저 푼 사람이 위'}
          {!api.online ? ' · 서버 연결 전이라 내 기록만 보여요' : ''}
        </div>
      </div>

      <div className="scroll" style={{ padding: '12px 20px 4px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {error ? <div className="muted" style={{ textAlign: 'center', padding: 30 }}>랭킹을 불러오지 못했어요</div> : null}
        {!rows && !error ? <div className="muted" style={{ textAlign: 'center', padding: 30 }}>불러오는 중…</div> : null}
        {rows && rows.length === 0 ? <div className="muted" style={{ textAlign: 'center', padding: 30 }}>아직 기록이 없어요. 첫 번째 주인공이 되어 보세요!</div> : null}
        {top.map((r) => (
          <div key={`${r.rank}-${r.nickname}`} className="row-card" style={r.isMe ? { boxShadow: '0 4px 0 #4e6210, inset 0 0 0 2px var(--lime)' } : undefined}>
            <span className="avatar display" style={{ width: 30, height: 30, fontSize: 12, background: r.rank <= 3 ? MEDAL[r.rank - 1] : 'transparent', color: r.rank <= 3 ? 'var(--ink)' : 'var(--muted)', boxShadow: r.rank <= 3 ? undefined : 'none' }}>
              {r.rank}
            </span>
            <span className="avatar" style={{ background: AVATAR[r.rank % 5] }}>
              {r.nickname.slice(0, 1)}
            </span>
            <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {r.nickname}
              {r.isMe ? ' (나)' : ''}
            </span>
            <span className="display" style={{ fontSize: 15, fontWeight: 800 }}>
              {r.value.toLocaleString('ko-KR')}
              {unit}
            </span>
          </div>
        ))}
      </div>

      <div style={{ padding: '10px 20px 0' }}>
        <div className="row-card" style={{ minHeight: 60, background: '#1e2410', boxShadow: '0 5px 0 #4e6210, 0 12px 26px rgba(200,240,49,.18)', border: '2px solid var(--lime)' }}>
          <span className="display" style={{ minWidth: 48, fontSize: 13, fontWeight: 800, color: 'var(--lime)' }}>
            {me ? `${me.rank.toLocaleString('ko-KR')}위` : '-'}
          </span>
          <span style={{ flex: 1, fontSize: 15, fontWeight: 700 }}>내 순위</span>
          <span className="display" style={{ fontSize: 15, fontWeight: 800, color: 'var(--lime)' }}>
            {me ? `${me.value.toLocaleString('ko-KR')}${unit}` : `0${unit}`}
          </span>
        </div>
      </div>

      <div style={{ padding: '14px 20px 22px' }}>
        <button type="button" className="btn btn-blue block" style={{ height: 'auto', padding: '16px 18px', borderRadius: 20, justifyContent: 'flex-start', gap: 14, textAlign: 'left' }} onClick={() => nav.reset({ name: 'home' })}>
          <span style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 34 }} aria-hidden="true">
            <i style={{ width: 9, height: 16, borderRadius: 3, background: 'var(--lime)' }} />
            <i style={{ width: 9, height: 34, borderRadius: 3, background: '#fff' }} />
            <i style={{ width: 9, height: 24, borderRadius: 3, background: 'var(--coin)' }} />
          </span>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 16 }}>{kind === 'score' ? '오늘의 랭킹 도전!' : '오늘 최다 풀이 도전!'}</span>
            <span style={{ fontSize: 13, fontWeight: 500, color: '#dce4ff' }}>지금 한 판 풀고 순위 올리기</span>
          </span>
          {Icon.chevron()}
        </button>
      </div>
    </div>
  );
}
