import { useEffect, useState } from 'react';
import { useBackInterceptor, useNav } from '../App';
import { Decor, useUi } from '../components/ui';
import { GRID_SIZE, layoutUserPuzzle, toChars } from '../game/generator';
import type { Entry, Lang } from '../game/types';
import { api, type MyPuzzle, type PublicPuzzle } from '../lib/api';
import { hasBannedWord } from '../lib/nickname';

type Step = 'intro' | 'form' | 'mine' | 'browse';
interface Row extends Entry {
  id: number;
}
let seq = 0;
const blank = (): Row => ({ id: ++seq, word: '', clue: '' });

const BADGE: Record<MyPuzzle['status'], [string, string, string]> = {
  approved: ['공개됨', '#232a12', 'var(--lime)'],
  pending: ['검수 중', '#2a2410', 'var(--coin)'],
  rejected: ['반려', '#2e1614', '#ff8a80'],
};

function validate(lang: Lang, rows: Row[]) {
  const errs: Record<number, string> = {};
  const seen = new Set<string>();
  const max = GRID_SIZE[lang];
  for (const r of rows) {
    const w = lang === 'en' ? r.word.trim().toUpperCase() : r.word.replace(/\s+/g, '');
    if (!w) continue;
    const len = toChars(w).length;
    if (lang === 'ko' && !/^[가-힣]+$/.test(w)) errs[r.id] = '완성된 한글만 쓸 수 있어요';
    else if (lang === 'en' && !/^[A-Z]+$/.test(w)) errs[r.id] = '영문 알파벳만 쓸 수 있어요';
    else if (len < 2 || len > max) errs[r.id] = `2~${max}글자로 써 주세요`;
    else if (seen.has(w)) errs[r.id] = '같은 단어가 이미 있어요';
    else if (r.clue.toUpperCase().includes(w)) errs[r.id] = '단서에 정답이 들어 있어요';
    else if (hasBannedWord(w) || hasBannedWord(r.clue)) errs[r.id] = '쓸 수 없는 표현이 있어요';
    seen.add(w);
  }
  const filled = rows.filter((r) => r.word.trim());
  return {
    errs,
    count: filled.length >= 3,
    words: filled.length > 0 && Object.keys(errs).length === 0,
    clues: filled.length > 0 && filled.every((r) => r.clue.trim().length >= 4),
    filled,
  };
}

export default function Create() {
  const nav = useNav();
  const ui = useUi();
  const [step, setStep] = useState<Step>('intro');
  const [lang, setLang] = useState<Lang>('ko');
  const [title, setTitle] = useState('');
  const [rows, setRows] = useState<Row[]>(() => [blank(), blank(), blank()]);
  const [mine, setMine] = useState<MyPuzzle[] | null>(null);
  const [list, setList] = useState<PublicPuzzle[] | null>(null);
  const [busy, setBusy] = useState(false);

  useBackInterceptor(() => {
    if (step === 'intro') return false;
    setStep('intro');
    return true;
  });

  useEffect(() => {
    api.myPuzzles(nav.userKey).then(setMine).catch(() => setMine([]));
  }, [nav.userKey, step]);
  useEffect(() => {
    if (step !== 'browse') return;
    setList(null);
    api.listPuzzles(lang, nav.userKey).then(setList).catch(() => setList([]));
  }, [step, lang, nav.userKey]);

  const v = validate(lang, rows);
  const ok = v.count && v.words && v.clues && title.trim().length >= 2;
  const setRow = (id: number, k: keyof Entry, val: string) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [k]: val } : r)));

  const submit = async () => {
    if (!ok || busy) return;
    const entries: Entry[] = v.filled.map((r) => ({ word: lang === 'en' ? r.word.trim().toUpperCase() : r.word.replace(/\s+/g, ''), clue: r.clue.trim() }));
    const layout = layoutUserPuzzle(lang, entries);
    if (!layout) return ui.toast('단어들이 서로 겹치지 않아 격자에 다 들어가지 않아요. 같은 글자가 있는 단어로 바꿔 보세요', true);
    setBusy(true);
    const r = await api.submitPuzzle(nav.userKey, lang, title.trim(), entries, layout);
    setBusy(false);
    if (!r.ok) return ui.toast(r.reason, true);
    ui.toast('검수를 요청했어요! 결과는 내 문제에서 볼 수 있어요');
    setRows([blank(), blank(), blank()]);
    setTitle('');
    setStep('mine');
  };

  const langSeg = (
    <div className="seg">
      <button type="button" aria-pressed={lang === 'ko'} onClick={() => setLang('ko')}>
        한국어
      </button>
      <button type="button" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>
        English
      </button>
    </div>
  );

  return (
    <div className="screen dark" style={{ height: '100dvh' }}>
      <Decor />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '20px 20px 0', minHeight: 58 }}>
        <h1 className="h1 extrude-dark">{step === 'form' ? '문제 만들기' : step === 'mine' ? '내가 만든 문제' : step === 'browse' ? '다른 사람 문제' : '풀어봐'}</h1>
        {step !== 'intro' ? (
          <button type="button" className="btn btn-dark sm" style={{ height: 38 }} onClick={() => setStep('intro')}>
            처음으로
          </button>
        ) : null}
      </div>

      {step === 'intro' ? (
        <div className="scroll" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0 24px 24px' }}>
          <div aria-hidden="true" style={{ position: 'relative', width: 240, height: 220, marginTop: 20, flexShrink: 0 }}>
            <div style={{ position: 'absolute', left: 30, top: 30, width: 160, height: 160, transform: 'rotate(-14deg) skewX(6deg)', display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6, padding: 8, background: '#1f232c', borderRadius: 18, boxShadow: '0 8px 0 #07080b, 0 24px 40px rgba(0,0,0,.5)' }}>
              {['var(--lime)', '#fff', '#fff', '#0e1014', '#fff', '#0e1014', '#fff', '#fff', '#fff', '#fff', '#0e1014', 'var(--blue)', '#0e1014', '#fff', '#fff', '#fff'].map((c, i) => (
                <i key={i} style={{ borderRadius: 5, background: c, boxShadow: c === '#0e1014' ? 'inset 0 2px 3px rgba(0,0,0,.6)' : 'inset 0 -3px 0 rgba(0,0,0,.18)' }} />
              ))}
            </div>
            <i style={{ position: 'absolute', left: 150, top: 10, width: 26, height: 160, transform: 'rotate(38deg)', borderRadius: 6, background: 'var(--coin)', boxShadow: 'inset -6px 0 0 #e09a00, 0 6px 0 #a86e00' }} />
          </div>
          <div className="extrude-dark" style={{ marginTop: 12, fontSize: 30, fontWeight: 800, textAlign: 'center', lineHeight: 1.25, letterSpacing: -0.8 }}>
            내가 만드는
            <br />
            낱말퍼즐!
          </div>
          <div className="muted" style={{ marginTop: 10, fontSize: 15, textAlign: 'center', lineHeight: 1.5 }}>
            단어와 단서만 넣으면 격자는 자동으로 짜여요.
            <br />
            다른 사람이 풀 때마다 코인을 받아요.
          </div>
          <button type="button" className="btn btn-lime block" style={{ marginTop: 24, height: 60, fontSize: 18 }} onClick={() => setStep('form')}>
            문제 만들기 →
          </button>
          <div className="muted" style={{ marginTop: 12, fontSize: 13 }}>※ 만든 문제는 검수를 통과하면 공개돼요</div>
          <div style={{ flex: 1, minHeight: 20 }} />
          <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <button type="button" className="btn btn-dark block" style={{ height: 58, borderRadius: 18, justifyContent: 'space-between' }} onClick={() => setStep('browse')}>
              <span>다른 사람 문제 풀기</span>
              <span>›</span>
            </button>
            <button type="button" className="btn btn-dark block" style={{ height: 58, borderRadius: 18, justifyContent: 'space-between' }} onClick={() => setStep('mine')}>
              <span>내가 만든 문제</span>
              <span>{mine ? `${mine.length}개 ›` : '›'}</span>
            </button>
          </div>
        </div>
      ) : null}

      {step === 'form' ? (
        <>
          <div className="scroll" style={{ padding: '14px 20px 8px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            {langSeg}
            <label className="sr-only" htmlFor="ptitle">
              문제 제목
            </label>
            <input id="ptitle" className="input" placeholder="문제 제목 (예: 여름 낱말 모음)" maxLength={20} value={title} onChange={(e) => setTitle(e.target.value)} />
            <div className="muted" style={{ fontSize: 13 }}>
              단어 3~8개 · {lang === 'ko' ? '한글 2~7자' : '영어 2~9자'} · 서로 같은 글자가 있어야 격자에 교차돼요
            </div>
            {rows.map((r, i) => (
              <div key={r.id} className="card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8, outline: v.errs[r.id] ? '1.5px solid #ff8a80' : 'none' }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <b className="display" style={{ fontSize: 12, color: 'var(--lime)', width: 18 }}>
                    {i + 1}
                  </b>
                  <label className="sr-only" htmlFor={`w${r.id}`}>
                    {i + 1}번 정답
                  </label>
                  <input id={`w${r.id}`} className="input" style={{ fontWeight: 700 }} placeholder="정답 단어" value={r.word} onChange={(e) => setRow(r.id, 'word', e.target.value)} autoComplete="off" />
                  {rows.length > 3 ? (
                    <button type="button" className="btn btn-dark sm" style={{ width: 44, padding: 0 }} aria-label={`${i + 1}번 삭제`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>
                      ✕
                    </button>
                  ) : null}
                </div>
                <label className="sr-only" htmlFor={`c${r.id}`}>
                  {i + 1}번 단서
                </label>
                <input id={`c${r.id}`} className="input" style={{ fontSize: 14 }} placeholder="단서 (4자 이상)" value={r.clue} onChange={(e) => setRow(r.id, 'clue', e.target.value)} autoComplete="off" />
                {v.errs[r.id] ? <div style={{ fontSize: 12, fontWeight: 600, color: '#ff8a80' }}>{v.errs[r.id]}</div> : null}
              </div>
            ))}
            {rows.length < 8 ? (
              <button type="button" className="btn btn-dark block" style={{ height: 48, borderRadius: 14 }} onClick={() => setRows((rs) => [...rs, blank()])}>
                + 단어 추가
              </button>
            ) : null}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {(
                [
                  [title.trim().length >= 2, '제목'],
                  [v.count, '단어 3개 이상'],
                  [v.words, '글자 · 중복'],
                  [v.clues, '단서 4자 이상'],
                ] as [boolean, string][]
              ).map(([pass, t]) => (
                <span key={t} className="badge" style={{ background: pass ? '#232a12' : '#1f232c', color: pass ? 'var(--lime)' : 'var(--muted)' }}>
                  {pass ? '✓ ' : ''}
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div style={{ padding: '10px 20px 24px' }}>
            <button type="button" className={`btn block ${ok ? 'btn-lime' : 'btn-off'}`} style={{ height: 58 }} disabled={!ok || busy} onClick={submit}>
              {busy ? '보내는 중…' : '검수 요청하기'}
            </button>
          </div>
        </>
      ) : null}

      {step === 'mine' ? (
        <div className="scroll" style={{ padding: '14px 20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {!api.online ? <div className="muted" style={{ fontSize: 13 }}>서버 연결 전이라 검수 요청이 기기에만 저장돼요.</div> : null}
          {mine && mine.length === 0 ? <div className="muted" style={{ textAlign: 'center', padding: 30 }}>아직 만든 문제가 없어요</div> : null}
          {mine?.map((m) => (
            <div key={m.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 16, fontWeight: 800 }}>{m.title}</span>
                <span className="badge" style={{ background: BADGE[m.status][1], color: BADGE[m.status][2] }}>
                  {BADGE[m.status][0]}
                </span>
              </div>
              <span className="muted" style={{ fontSize: 13 }}>
                {m.lang === 'ko' ? '한국어' : 'English'} · 단어 {m.wordCount}개{m.status === 'approved' ? ` · ${m.plays}명이 풀었어요` : ''}
              </span>
              {m.rejectReason ? <span style={{ fontSize: 13, background: '#262b35', borderRadius: 10, padding: '8px 10px', lineHeight: 1.45 }}>{m.rejectReason}</span> : null}
            </div>
          ))}
        </div>
      ) : null}

      {step === 'browse' ? (
        <div className="scroll" style={{ padding: '14px 20px 24px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {langSeg}
          {!api.online ? <div className="muted" style={{ textAlign: 'center', padding: 30 }}>서버에 연결되면 다른 사람이 만든 문제를 풀 수 있어요</div> : null}
          {api.online && !list ? <div className="muted" style={{ textAlign: 'center', padding: 30 }}>불러오는 중…</div> : null}
          {api.online && list && list.length === 0 ? <div className="muted" style={{ textAlign: 'center', padding: 30 }}>아직 공개된 문제가 없어요</div> : null}
          {list?.map((p) => (
            <button key={p.id} type="button" className="row-card" style={{ border: 0, color: 'inherit', textAlign: 'left', padding: '14px 16px' }} onClick={() => nav.push({ name: 'play', lang, userPuzzleId: p.id })}>
              <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span style={{ fontSize: 16, fontWeight: 800 }}>{p.title}</span>
                <span className="muted" style={{ fontSize: 13 }}>
                  {p.author} · 단어 {p.wordCount}개 · {p.plays}명이 풀었어요
                </span>
              </span>
              {p.played ? (
                <span className="badge" style={{ background: '#232a12', color: 'var(--lime)' }}>
                  풀었음
                </span>
              ) : (
                <span style={{ color: 'var(--lime)', fontSize: 20 }}>›</span>
              )}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
