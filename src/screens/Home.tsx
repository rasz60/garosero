import { useEffect } from 'react';
import { useNav } from '../App';
import { BannerAd, CoinPill, Decor, Icon, useUi } from '../components/ui';
import type { Lang } from '../game/types';
import { api } from '../lib/api';
import { ECONOMY, levelProgress } from '../lib/economy';
import { remainingPuzzles, useGame } from '../lib/store';

export default function Home() {
  const nav = useNav();
  const ui = useUi();
  const { state, actions } = useGame();
  const remaining = remainingPuzzles(state);
  const total = ECONOMY.dailyBasePuzzles + state.daily.extraBought;
  const checkedIn = state.attendance.last === state.daily.date;

  // 내 '풀어봐' 문제가 풀린 만큼 코인 받기
  useEffect(() => {
    api.claimCreatorCoins(nav.userKey).then((c) => {
      if (c > 0) {
        actions.addCoins(c);
        ui.toast(`내 문제가 풀렸어요! +${c}코인`);
      }
    });
  }, [nav.userKey, actions, ui]);

  const open = (lang: Lang) => {
    if (!state.active[lang] && remaining <= 0) {
      void ui
        .confirm({ title: '오늘 문제를 다 풀었어요', body: `코인 ${ECONOMY.extraPuzzleCost}개로 1문제를 더 풀 수 있어요 (하루 ${ECONOMY.extraPuzzleDailyMax}번).`, ok: '상점 가기' })
        .then((y) => y && nav.push({ name: 'shop' }));
      return;
    }
    if (state.settings.lang !== lang) actions.setSetting('lang', lang);
    nav.push({ name: 'play', lang });
  };

  const card = (lang: Lang) => {
    const p = levelProgress(state.score[lang]);
    const ko = lang === 'ko';
    return (
      <button
        type="button"
        className={`btn ${ko ? 'btn-lime' : 'btn-light'}`}
        onClick={() => open(lang)}
        style={{ height: 128, borderRadius: 28, justifyContent: 'flex-start', gap: 16, padding: '0 22px', textAlign: 'left' }}
      >
        <span
          className={ko ? '' : 'display'}
          aria-hidden="true"
          style={{ width: 88, fontSize: ko ? 82 : 76, fontWeight: 900, transform: 'skewX(-8deg)', color: ko ? '#A9D11A' : 'var(--blue)', textShadow: ko ? '0 4px 0 #8FB01C' : '0 4px 0 #1A36A8' }}
        >
          {ko ? '가' : 'A'}
        </span>
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: 25, fontWeight: 800 }}>{ko ? '한국어' : 'English'}</span>
          <span className="display" style={{ fontSize: 17, fontWeight: 800, color: ko ? 'inherit' : 'var(--blue)' }}>
            Lv.{p.level}
          </span>
          <span style={{ fontSize: 13, fontWeight: 600, color: ko ? '#2E3A0A' : 'var(--paper-muted)' }}>
            {state.active[lang] ? '풀던 퍼즐 이어 하기' : `다음 레벨까지 ${p.need - p.into}점`}
          </span>
        </span>
        {Icon.chevron(24)}
      </button>
    );
  };

  return (
    <div className="screen light">
      <Decor />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px 0' }}>
        <button type="button" className="coin-pill" onClick={() => nav.push({ name: 'settings' })} aria-label="설정" style={{ fontFamily: 'var(--font)', paddingLeft: 5 }}>
          <span className="avatar" style={{ width: 28, height: 28, fontSize: 13, background: 'var(--paper-ink)', color: 'var(--lime)' }}>
            {state.nickname?.slice(0, 1)}
          </span>
          {state.nickname}
        </button>
        <CoinPill coins={state.coins} onClick={() => nav.push({ name: 'shop' })} />
      </div>

      <div style={{ padding: '26px 20px 18px' }}>
        <h1 className="extrude-light" style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: -0.8 }}>
          언어를 선택하세요!
        </h1>
        <div className="muted" style={{ marginTop: 6, fontSize: 15 }}>원하는 언어로 퍼즐을 풀어보세요</div>
      </div>

      <div style={{ padding: '0 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {card('ko')}
        {card('en')}

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '16px 18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>오늘 남은 문제</span>
            <span className="display" style={{ fontSize: 15, fontWeight: 800 }}>
              {Math.max(0, remaining)}
              <span style={{ color: '#6b7280', fontWeight: 600 }}> / {total}</span>
            </span>
          </div>
          <div className="bar">
            <i style={{ width: `${(Math.max(0, remaining) / total) * 100}%` }} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <span className="muted" style={{ fontSize: 12 }}>
              출석 {state.attendance.streak}일째 · 7일 연속이면 +{ECONOMY.attendanceStreakBonus}
            </span>
            <button
              type="button"
              className={`btn sm ${checkedIn ? 'btn-off' : 'btn-lime'}`}
              disabled={checkedIn}
              onClick={() => {
                const r = actions.checkIn();
                if (r.ok) ui.toast(`출석 완료! +${r.coins}코인`);
              }}
            >
              {checkedIn ? '출석 완료' : `출석 +${ECONOMY.attendanceCoins}`}
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
          <button type="button" className="btn btn-ink" onClick={() => nav.push({ name: 'ranking' })} style={{ height: 'auto', borderRadius: 20, padding: 16, flexDirection: 'column', alignItems: 'flex-start', gap: 6, color: 'var(--text)' }}>
            <span style={{ color: 'var(--lime)' }}>{Icon.trophy(24)}</span>
            <span style={{ fontSize: 16 }}>랭킹</span>
            <span style={{ fontSize: 12, fontWeight: 500, color: '#a7afbd' }}>점수 · 오늘 최다 풀이</span>
          </button>
          <button type="button" className="btn btn-blue" onClick={() => nav.push({ name: 'create' })} style={{ height: 'auto', borderRadius: 20, padding: 16, flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
            {Icon.pen(24)}
            <span style={{ fontSize: 16 }}>풀어봐</span>
            <span style={{ fontSize: 12, fontWeight: 500, color: '#dce4ff' }}>문제 만들고 풀기</span>
          </button>
        </div>
      </div>

      <div style={{ flex: 1, minHeight: 20 }} />
      <BannerAd theme="light" />
    </div>
  );
}
