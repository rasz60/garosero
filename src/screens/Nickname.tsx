import { useEffect, useState } from 'react';
import { useNav } from '../App';
import { useUi } from '../components/ui';
import { api } from '../lib/api';
import { ECONOMY } from '../lib/economy';
import { NICK_CHANGE_DAYS, NICK_MAX, checkNickname, suggestNicknames } from '../lib/nickname';
import { useGame } from '../lib/store';

export default function Nickname() {
  const nav = useNav();
  const ui = useUi();
  const { actions } = useGame();
  const [nick, setNick] = useState('');
  const [sugs, setSugs] = useState(() => suggestNicknames());
  const [taken, setTaken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const n = nick.trim();
  const local = checkNickname(n);

  useEffect(() => {
    if (!local.ok) return;
    let alive = true;
    const t = window.setTimeout(() => {
      api.nicknameAvailable(nav.userKey, n).then((free) => {
        if (alive) setTaken(free ? null : n);
      });
    }, 350);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [n, local.ok, nav.userKey]);

  const isTaken = taken === n;
  const ok = local.ok && !isTaken;
  const msg = !local.ok ? local.reason : isTaken ? '이미 누가 쓰고 있어요' : '쓸 수 있는 닉네임이에요';

  const submit = async () => {
    if (!ok || busy) return;
    setBusy(true);
    const res = await api.setNickname(nav.userKey, n);
    setBusy(false);
    if (res === 'taken') return setTaken(n);
    if (res === 'invalid') return ui.toast('쓸 수 없는 닉네임이에요', true);
    if (res === 'error') return ui.toast('서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요', true);
    actions.setNickname(n, true);
    ui.toast(`반가워요, ${n}님! +${ECONOMY.welcomeCoins}코인`);
    nav.reset({ name: 'home' });
  };

  return (
    <div className="screen light" style={{ overflow: 'hidden' }}>
      <div aria-hidden="true" style={{ position: 'absolute', right: -30, bottom: -20, width: 300, height: 240, background: 'var(--blue)', clipPath: 'polygon(40% 0, 100% 20%, 100% 100%, 0 100%)', zIndex: -1 }} />
      <div aria-hidden="true" style={{ position: 'absolute', left: -20, bottom: -30, width: 220, height: 170, background: 'var(--lime)', clipPath: 'polygon(0 30%, 100% 70%, 90% 100%, 0 100%)', zIndex: -1 }} />

      <div style={{ padding: '56px 24px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h1 className="extrude-light" style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: -0.8, lineHeight: 1.25 }}>
          랭킹에 보일
          <br />
          닉네임을 정해 주세요
        </h1>
        <div className="muted" style={{ fontSize: 15 }}>로그인 없이 바로 시작해요. 나중에 설정에서 바꿀 수 있어요.</div>
      </div>

      <div className="card" style={{ margin: '26px 24px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label htmlFor="nick" style={{ fontSize: 13, fontWeight: 700, color: 'var(--paper-muted)' }}>
          닉네임
        </label>
        <div style={{ position: 'relative' }}>
          <input
            id="nick"
            className={`input ${!n ? '' : ok ? 'ok' : 'bad'}`}
            style={{ height: 56, fontSize: 19, fontWeight: 700, paddingRight: 56 }}
            value={nick}
            maxLength={NICK_MAX}
            autoComplete="off"
            placeholder="2~10자"
            onChange={(e) => setNick(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
          <span className="display" style={{ position: 'absolute', right: 14, top: 20, fontSize: 12, color: '#6b7280' }}>
            {n.length}/{NICK_MAX}
          </span>
        </div>
        <div style={{ fontSize: 13, fontWeight: 600, minHeight: 18, color: ok ? '#0b7a5a' : '#c0352b' }}>{n ? msg : ''}</div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--paper-muted)' }}>추천 닉네임</span>
          <button type="button" onClick={() => setSugs(suggestNicknames())} style={{ border: 0, background: 'none', color: 'var(--blue)', fontWeight: 700, fontSize: 13, padding: '8px 0' }}>
            다른 추천
          </button>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {sugs.map((s) => (
            <button key={s} type="button" className="btn btn-light sm" style={{ background: '#f0f3f8' }} onClick={() => setNick(s)}>
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="muted" style={{ margin: '18px 24px 0', fontSize: 13, lineHeight: 1.6 }}>
        · 한글, 영문, 숫자만 쓸 수 있어요
        <br />· 다른 사람과 같은 닉네임은 쓸 수 없어요
        <br />· 닉네임 변경은 {NICK_CHANGE_DAYS}일에 한 번
      </div>

      <div style={{ flex: 1, minHeight: 24 }} />
      <div style={{ padding: '0 24px 40px' }}>
        <button type="button" className={`btn block ${ok ? 'btn-ink' : 'btn-off'}`} style={{ height: 60, fontSize: 18 }} disabled={!ok || busy} onClick={submit}>
          {busy ? '확인 중…' : `시작하고 ${ECONOMY.welcomeCoins}코인 받기`}
        </button>
      </div>
    </div>
  );
}
