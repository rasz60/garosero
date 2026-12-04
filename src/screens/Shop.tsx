import { HomeButton } from '../components/HomeButton';
import { useState, type ReactNode } from 'react';
import { CoinPill, Decor, Icon, useUi } from '../components/ui';
import { ECONOMY } from '../lib/economy';
import { adAvailable, showAd } from '../lib/platform';
import { useGame, type Result } from '../lib/store';

interface Item {
  key: string;
  icon: ReactNode;
  tint: [string, string];
  title: string;
  desc: string;
  btn: string;
  off?: boolean;
  best?: boolean;
  act?: () => void;
}

export default function Shop() {
  const ui = useUi();
  const { state, actions } = useGame();
  const [tab, setTab] = useState<'use' | 'earn'>('use');
  const [busy, setBusy] = useState(false);
  const d = state.daily;
  const report = (r: Result, ok: string) => (r.ok ? ui.toast(ok) : ui.toast(r.reason, true));
  const checkedIn = state.attendance.last === d.date;
  const adsLeft = ECONOMY.rewardedAdDailyMax - d.adsWatched;

  const use: Item[] = [
    {
      key: 'hint1',
      icon: Icon.bulb(),
      tint: ['#fff4d6', '#e09a00'],
      title: '힌트 1회',
      desc: `한 글자 열기 · 오늘 ${d.hintsBought}/${ECONOMY.hintDailyMax} · 가진 이용권 ${state.hintCredits}`,
      btn: String(ECONOMY.hintCost),
      off: d.hintsBought >= ECONOMY.hintDailyMax,
      act: () => report(actions.buyHints(1), '힌트 이용권 1개를 받았어요'),
    },
    {
      key: 'hint3',
      icon: Icon.bulb(),
      tint: ['#fff4d6', '#e09a00'],
      title: `힌트 ${ECONOMY.hintBundleSize}회 묶음`,
      desc: `오늘 쓸 힌트를 한 번에 · ${ECONOMY.hintCost * ECONOMY.hintBundleSize - ECONOMY.hintBundleCost}코인 아낌`,
      btn: String(ECONOMY.hintBundleCost),
      best: true,
      off: d.hintsBought > 0,
      act: () => report(actions.buyHints(ECONOMY.hintBundleSize), `힌트 이용권 ${ECONOMY.hintBundleSize}개를 받았어요`),
    },
    {
      key: 'extra',
      icon: Icon.plusBox(),
      tint: ['#e5ebff', 'var(--blue)'],
      title: '추가 문제 1개',
      desc: `오늘 풀 수 있는 문제 +1 · 오늘 ${d.extraBought}/${ECONOMY.extraPuzzleDailyMax}`,
      btn: String(ECONOMY.extraPuzzleCost),
      off: d.extraBought >= ECONOMY.extraPuzzleDailyMax,
      act: () => report(actions.buyExtraPuzzle(), '오늘 풀 수 있는 문제가 1개 늘었어요'),
    },
  ];
  const earn: Item[] = [
    { key: 'clear', icon: Icon.flag(), tint: ['#f2fbd5', '#5e7a0a'], title: '퍼즐 완료', desc: `Lv.1~3 10 · Lv.4~6 15 · Lv.7+ 20 · 힌트 없이 +${ECONOMY.noHintBonusCoins}`, btn: '자동', off: true },
    {
      key: 'att',
      icon: Icon.calendar(),
      tint: ['#e5ebff', 'var(--blue)'],
      title: '오늘 출석',
      desc: `하루 1번 +${ECONOMY.attendanceCoins} · ${ECONOMY.attendanceStreakDays}일 연속이면 +${ECONOMY.attendanceStreakBonus} (현재 ${state.attendance.streak}일)`,
      btn: checkedIn ? '완료' : `+${ECONOMY.attendanceCoins}`,
      off: checkedIn,
      act: () => {
        const r = actions.checkIn();
        if (r.ok) ui.toast(`출석 완료! +${r.coins}코인`);
      },
    },
    { key: 'creator', icon: Icon.pen(26), tint: ['#f0f3f8', '#11141a'], title: '풀어봐 보상', desc: `내 문제가 풀릴 때마다 +${ECONOMY.creatorCoinPerPlay} · 하루 최대 ${ECONOMY.creatorCoinDailyMax}`, btn: '자동', off: true },
  ];

  const watchAd = async () => {
    if (busy) return;
    if (adsLeft <= 0) return ui.toast('오늘 광고 보상을 모두 받았어요', true);
    if (!adAvailable('rewarded')) return ui.toast('지금은 광고를 불러올 수 없어요', true);
    setBusy(true);
    const r = await showAd('rewarded');
    setBusy(false);
    if (!r.rewarded) return ui.toast('광고를 끝까지 봐야 보상을 받아요', true);
    report(actions.rewardAdWatched(), `광고 보상 +${ECONOMY.rewardedAdCoins}코인`);
  };

  return (
    <div className="screen light" style={{ height: '100dvh' }}>
      <Decor />
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 0' }}>
        <HomeButton tone="light" />
        <h1 className="h1 extrude-light" style={{ flex: 1 }}>상점</h1>
        <CoinPill coins={state.coins} />
      </div>
      <div className="seg" style={{ margin: '16px 20px 0' }}>
        <button type="button" aria-pressed={tab === 'use'} onClick={() => setTab('use')}>
          코인 쓰기
        </button>
        <button type="button" aria-pressed={tab === 'earn'} onClick={() => setTab('earn')}>
          코인 얻기
        </button>
      </div>

      <div className="scroll" style={{ padding: '16px 20px 8px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {(tab === 'use' ? use : earn).map((it) => (
          <div key={it.key} className="row-card" style={{ position: 'relative', padding: 16, borderRadius: 20, gap: 14 }}>
            {it.best ? (
              <span className="badge display" style={{ position: 'absolute', top: -8, right: 14, background: 'var(--lime)', fontSize: 10 }}>
                BEST
              </span>
            ) : null}
            <span className="icon-tile" style={{ background: it.tint[0], color: it.tint[1] }}>
              {it.icon}
            </span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
              <span style={{ fontSize: 16, fontWeight: 800 }}>{it.title}</span>
              <span className="muted" style={{ fontSize: 13, lineHeight: 1.35 }}>
                {it.desc}
              </span>
            </span>
            <button type="button" className={`btn sm ${it.off ? 'btn-off' : 'btn-coin'}`} style={{ minWidth: 72 }} disabled={it.off} onClick={it.act}>
              {tab === 'use' && !it.off ? <span className="coin" style={{ width: 16, height: 16 }} /> : null}
              {it.off && tab === 'use' ? '오늘 끝' : it.btn}
            </button>
          </div>
        ))}
        <div className="muted" style={{ fontSize: 12, lineHeight: 1.5, padding: '4px 2px' }}>
          코인은 퍼즐을 풀어서만 모을 수 있어요. 하루 한도는 자정에 초기화되고, 남은 힌트 이용권도 그날까지만 쓸 수 있어요.
        </div>
      </div>

      <div style={{ padding: '10px 20px 24px' }}>
        <button type="button" className={`btn block ${adsLeft > 0 ? 'btn-blue' : 'btn-off'}`} disabled={adsLeft <= 0 || busy} onClick={watchAd} style={{ height: 'auto', padding: '16px 18px', borderRadius: 20, justifyContent: 'flex-start', gap: 14, textAlign: 'left' }}>
          <span className="icon-tile" style={{ width: 44, height: 44, borderRadius: 14, background: '#11141a', color: 'var(--lime)' }}>
            {Icon.play(24)}
          </span>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 17 }}>{busy ? '광고 불러오는 중…' : `광고 보고 ${ECONOMY.rewardedAdCoins}코인 받기`}</span>
            <span style={{ fontSize: 13, fontWeight: 500, opacity: 0.85 }}>
              오늘 {d.adsWatched}/{ECONOMY.rewardedAdDailyMax} · 완료 보상 2배와 같이 계산
            </span>
          </span>
        </button>
      </div>
    </div>
  );
}
