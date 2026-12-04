import { useState } from 'react';
import { useNav } from '../App';
import { HomeButton } from '../components/HomeButton';
import { Decor, useUi } from '../components/ui';
import { api } from '../lib/api';
import { levelOf } from '../lib/economy';
import { NICK_CHANGE_DAYS, NICK_MAX, checkNickname } from '../lib/nickname';
import { useGame } from '../lib/store';

const DAY = 24 * 60 * 60 * 1000;

function fmt(ts: number) {
  const d = new Date(ts);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

export default function Settings() {
  const nav = useNav();
  const ui = useUi();
  const { state, actions } = useGame();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const nextChange = state.nickChangedAt ? state.nickChangedAt + NICK_CHANGE_DAYS * DAY : 0;
  const canChange = Date.now() >= nextChange;
  const d = draft.trim();
  const check = checkNickname(d);
  const same = d === state.nickname;
  const ok = check.ok && !same;

  const save = async () => {
    if (!ok || busy) return;
    const yes = await ui.confirm({ title: `'${d}'(으)로 바꿀까요?`, body: `바꾸면 ${NICK_CHANGE_DAYS}일 동안 다시 바꿀 수 없어요.`, ok: '바꾸기' });
    if (!yes) return;
    setBusy(true);
    const r = await api.setNickname(nav.userKey, d);
    setBusy(false);
    if (r === 'taken') return ui.toast('이미 누가 쓰고 있어요', true);
    if (r === 'cooldown') return ui.toast(`닉네임은 ${NICK_CHANGE_DAYS}일에 한 번 바꿀 수 있어요`, true);
    if (r !== 'ok') return ui.toast('지금은 바꿀 수 없어요. 잠시 뒤 다시 시도해 주세요', true);
    actions.setNickname(d, false);
    setEditing(false);
    ui.toast('닉네임을 바꿨어요');
  };

  return (
    <div className="screen dark">
      <Decor />
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 0' }}>
        <HomeButton />
        <h1 className="h1 extrude-dark" style={{ flex: 1, textAlign: 'center' }}>
          설정
        </h1>
        <span style={{ width: 44 }} />
      </div>

      <div style={{ padding: '20px 20px 24px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="avatar" style={{ width: 52, height: 52, fontSize: 20, background: 'var(--lime)' }}>
              {state.nickname?.slice(0, 1)}
            </span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontSize: 18, fontWeight: 800 }}>{state.nickname}</span>
              <span className="display muted" style={{ fontSize: 12 }}>
                한국어 Lv.{levelOf(state.score.ko)} · English Lv.{levelOf(state.score.en)}
              </span>
            </span>
            {!editing && canChange ? (
              <button type="button" className="btn btn-dark sm" style={{ height: 40 }} onClick={() => setEditing(true)}>
                변경
              </button>
            ) : null}
          </div>
          {editing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label htmlFor="nn" className="muted" style={{ fontSize: 13, fontWeight: 700 }}>
                새 닉네임 (2~{NICK_MAX}자)
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input id="nn" className={`input ${!d ? '' : ok ? 'ok' : 'bad'}`} value={draft} maxLength={NICK_MAX} autoComplete="off" onChange={(e) => setDraft(e.target.value)} />
                <button type="button" className={`btn sm ${ok ? 'btn-lime' : 'btn-off'}`} style={{ height: 48 }} disabled={!ok || busy} onClick={save}>
                  저장
                </button>
              </div>
              <span style={{ fontSize: 12, fontWeight: 600, color: ok ? 'var(--lime)' : '#ff8a80' }}>{!d ? '' : same ? '지금 쓰는 닉네임이에요' : check.ok ? '쓸 수 있는지 저장할 때 확인해요' : check.reason}</span>
            </div>
          ) : null}
          <div className="muted" style={{ fontSize: 12 }}>
            {canChange ? `랭킹에 보이는 이름이에요 · ${NICK_CHANGE_DAYS}일에 한 번 바꿀 수 있어요` : `다음 변경은 ${fmt(nextChange)}부터 가능해요`}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 15, fontWeight: 800 }}>게임 설정</div>
          <div className="muted" style={{ fontSize: 13 }}>
            기본 언어
          </div>
          <div className="seg">
            <button type="button" aria-pressed={state.settings.lang === 'ko'} onClick={() => actions.setSetting('lang', 'ko')}>
              한국어
            </button>
            <button type="button" aria-pressed={state.settings.lang === 'en'} onClick={() => actions.setSetting('lang', 'en')}>
              English
            </button>
          </div>
        </div>

        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 15, fontWeight: 800 }}>내 기록</div>
          <div className="muted" style={{ fontSize: 13, lineHeight: 1.7 }}>
            한국어 누적 {state.score.ko.toLocaleString('ko-KR')}점 · English 누적 {state.score.en.toLocaleString('ko-KR')}점
            <br />
            오늘 푼 문제 {state.daily.solved}개 · 출석 {state.attendance.streak}일째
          </div>
        </div>

        <div className="display muted" style={{ textAlign: 'center', fontSize: 11 }}>
          v{__APP_VERSION__}
        </div>
      </div>
    </div>
  );
}
