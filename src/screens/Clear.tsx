import { useEffect, useState } from 'react';
import { useNav } from '../App';
import { Icon, useUi } from '../components/ui';
import { ECONOMY, levelProgress } from '../lib/economy';
import { adAvailable, showAd } from '../lib/platform';
import { remainingPuzzles, useGame } from '../lib/store';

const CONFETTI: [number, number, number][] = [
  [8, 60, -20], [18, 150, 30], [85, 70, 15], [77, 170, -35], [90, 120, 60], [5, 230, 45], [91, 260, -15],
  [28, 40, 70], [64, 36, -50], [10, 330, 20], [87, 360, 35], [49, 30, 10], [4, 140, -60], [69, 120, 80],
];
const COLORS = ['var(--lime)', 'var(--blue)', 'var(--coin)', '#11141a'];

function mmss(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

export default function Clear() {
  const nav = useNav();
  const ui = useUi();
  const { state, actions } = useGame();
  const [busy, setBusy] = useState(false);
  const c = state.lastClear;
  useEffect(() => {
    if (!c) nav.reset({ name: 'home' });
  }, [c, nav]);
  if (!c) return null;
  const p = levelProgress(c.scoreAfter);
  const adsLeft = ECONOMY.rewardedAdDailyMax - state.daily.adsWatched;
  const canDouble = !c.doubled && adsLeft > 0 && adAvailable('rewarded');

  const double = async () => {
    if (!canDouble || busy) return;
    setBusy(true);
    const r = await showAd('rewarded');
    setBusy(false);
    if (!r.rewarded) return ui.toast('광고를 끝까지 봐야 보상을 받아요', true);
    const res = actions.doubleLastClear();
    if (res.ok) ui.toast(`코인 2배! +${c.coins}`);
    else ui.toast(res.reason, true);
  };

  const next = async () => {
    if (busy) return;
    if (remainingPuzzles(state) <= 0) {
      const y = await ui.confirm({ title: '오늘 문제를 다 풀었어요', body: `코인 ${ECONOMY.extraPuzzleCost}개로 1문제를 더 풀 수 있어요.`, ok: '상점 가기' });
      if (y) nav.replace({ name: 'shop' });
      return;
    }
    setBusy(true);
    await showAd('interstitial');
    setBusy(false);
    nav.replace({ name: 'play', lang: c.lang });
  };

  return (
    <div className="screen light" style={{ alignItems: 'center', overflow: 'hidden' }}>
      {CONFETTI.map(([x, y, r], i) => (
        <i key={i} aria-hidden="true" style={{ position: 'absolute', left: `${x}%`, top: y, width: i % 3 ? 10 : 14, height: i % 3 ? 18 : 8, borderRadius: 3, background: COLORS[i % 4], transform: `rotate(${r}deg)`, boxShadow: '0 3px 0 rgba(0,0,0,.18)', zIndex: -1 }} />
      ))}

      <div className="display extrude-light" style={{ marginTop: 84, fontSize: 56, fontWeight: 900, letterSpacing: -2, transform: 'skewX(-9deg)' }}>
        Great!
      </div>
      <div style={{ marginTop: 6, fontSize: 18, fontWeight: 700 }}>퍼즐을 완성했어요! · {mmss(c.seconds)}</div>

      <div className="card" style={{ marginTop: 26, width: 300, transform: 'rotate(-3deg)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
        <div className="muted" style={{ fontSize: 14, fontWeight: 600 }}>이번 판 점수</div>
        <div className="display extrude-light" style={{ fontSize: 52, fontWeight: 900, letterSpacing: -2 }}>
          +{c.points}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="coin lg" />
          <span className="display" style={{ fontSize: 26, fontWeight: 800, color: 'var(--blue)' }}>
            +{c.doubled ? c.coins * 2 : c.coins}
          </span>
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
          {c.hintsUsed === 0 ? `힌트 없이 풀어서 +${ECONOMY.noHintBonusCoins} 포함` : `힌트 ${c.hintsUsed}번 사용`}
          {c.doubled ? ' · 광고로 2배' : ''}
        </div>
      </div>

      <div style={{ marginTop: 26, width: 300, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="display" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, fontSize: 20, fontWeight: 800 }}>
          {c.levelAfter > c.levelBefore ? (
            <>
              Lv.{c.levelBefore} <span style={{ color: '#7fa514' }}>{Icon.arrow(22)}</span> Lv.{c.levelAfter}
            </>
          ) : (
            <>Lv.{p.level}</>
          )}
        </div>
        <div className="bar" style={{ height: 12 }}>
          <i style={{ width: `${(p.into / p.need) * 100}%` }} />
        </div>
        <div className="display muted" style={{ textAlign: 'center', fontSize: 13, fontWeight: 600 }}>
          {p.into} / {p.need}
        </div>
        {c.levelAfter > c.levelBefore ? <div style={{ textAlign: 'center', fontSize: 14, fontWeight: 700 }}>레벨 업! 이제 더 어려운 문제가 나와요</div> : null}
      </div>

      <div style={{ flex: 1, minHeight: 24 }} />
      <div style={{ width: '100%', padding: '0 24px 32px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {!c.doubled ? (
          <button type="button" className={`btn block ${canDouble ? 'btn-blue' : 'btn-off'}`} disabled={!canDouble || busy} onClick={double} style={{ height: 54, fontSize: 16 }}>
            {Icon.play(20)} {adsLeft > 0 ? `광고 보고 코인 2배 (오늘 ${adsLeft}번 남음)` : '오늘 광고 보상을 다 받았어요'}
          </button>
        ) : null}
        <button type="button" className="btn btn-lime block" style={{ height: 58, fontSize: 18 }} onClick={next} disabled={busy}>
          다음 문제 {Icon.arrow()}
        </button>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
          <button type="button" className="btn btn-light" style={{ height: 50, fontSize: 15 }} onClick={() => nav.replace({ name: 'ranking' })}>
            랭킹 보기
          </button>
          <button type="button" className="btn btn-light" style={{ height: 50, fontSize: 15 }} onClick={() => nav.reset({ name: 'home' })}>
            홈으로
          </button>
        </div>
      </div>
    </div>
  );
}
