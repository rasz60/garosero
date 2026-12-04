import { useEffect, useMemo, useState } from 'react';
import { useBackInterceptor, useNav } from '../App';
import { HomeButton } from '../components/HomeButton';
import { Decor, useUi } from '../components/ui';
import { GRID_SIZE, puzzleFromPlacement, toChars } from '../game/generator';
import { checkPlace, gridOf, isConnected, type Placed } from '../game/placement';
import type { Dir, Entry, Lang } from '../game/types';
import { api, type MyPuzzle, type PublicPuzzle } from '../lib/api';
import { hasBannedWord } from '../lib/nickname';

type Step = 'intro' | 'form' | 'place' | 'mine' | 'browse';
const MAX_WORDS = 12;
interface Spot {
  sr: number;
  sc: number;
  dir: Dir;
}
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

const norm = (lang: Lang, w: string) => (lang === 'en' ? w.trim().toUpperCase() : w.replace(/\s+/g, ''));

function validate(lang: Lang, rows: Row[]) {
  const errs: Record<number, string> = {};
  const seen = new Set<string>();
  const max = GRID_SIZE[lang];
  for (const r of rows) {
    const w = norm(lang, r.word);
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
  // 배치: 단어(row id)별 놓은 자리, 지금 고른 단어와 미리보기 자리
  const [spots, setSpots] = useState<Record<number, Spot>>({});
  const [pick, setPick] = useState<number | null>(null);
  const [anchor, setAnchor] = useState<{ sr: number; sc: number } | null>(null);
  const [pdir, setPdir] = useState<Dir>('a');

  const dirty = !!title.trim() || rows.some((r) => r.word.trim() || r.clue.trim());
  const leaveConfirm = { title: '만들던 문제가 사라져요', body: '홈으로 가면 지금까지 쓴 단어와 배치가 저장되지 않아요.' };

  useBackInterceptor(() => {
    if (step === 'intro') return false;
    if (step === 'place') setStep('form');
    else if (step === 'form' && dirty) {
      void ui.confirm({ ...leaveConfirm, ok: '나가기', cancel: '계속 만들기' }).then((yes) => yes && setStep('intro'));
    } else setStep('intro');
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

  const size = GRID_SIZE[lang];
  const filled = v.filled;
  const wordOf = (r: Row) => norm(lang, r.word);
  /** 놓인 단어들 (row 순서). 입력이 바뀐 단어는 자리를 다시 정해야 해요 */
  const placed = useMemo(() => {
    const out: (Placed & { id: number })[] = [];
    for (const r of filled) {
      const sp = spots[r.id];
      if (!sp) continue;
      const chars = toChars(wordOf(r));
      const cells = chars.map((_, i) => (sp.sr + (sp.dir === 'd' ? i : 0)) * size + sp.sc + (sp.dir === 'a' ? i : 0));
      out.push({ id: r.id, word: wordOf(r), chars, clue: r.clue.trim(), dir: sp.dir, cells });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filled.map((r) => r.id + wordOf(r) + r.clue).join(), spots, size]);
  const pickRow = filled.find((r) => r.id === pick) ?? null;
  const others = placed.filter((w) => w.id !== pick);
  const preview = pickRow && anchor ? checkPlace(size, others, toChars(wordOf(pickRow)), anchor.sr, anchor.sc, pdir) : null;
  const allPlaced = filled.length > 0 && placed.length === filled.length;
  const connected = isConnected(placed);

  const goPlace = () => {
    if (!ok) return;
    // 단어가 바뀌어 규칙에 안 맞게 된 자리는 다시 놓도록 비워요
    const keep: Record<number, Spot> = {};
    const acc: Placed[] = [];
    for (const r of filled) {
      const sp = spots[r.id];
      if (!sp) continue;
      const c = checkPlace(size, acc, toChars(wordOf(r)), sp.sr, sp.sc, sp.dir);
      if (c.ok || (acc.length > 0 && c.reason === '다른 단어와 한 글자 이상 겹쳐야 해요')) {
        keep[r.id] = sp;
        acc.push({ word: wordOf(r), chars: toChars(wordOf(r)), clue: r.clue, dir: sp.dir, cells: c.cells });
      }
    }
    setSpots(keep);
    setPick(filled.find((r) => !keep[r.id])?.id ?? null);
    setAnchor(null);
    setStep('place');
  };

  const tapGrid = (k: number) => {
    if (!pickRow) return ui.toast('먼저 아래에서 놓을 단어를 골라 주세요', true);
    const sr = Math.floor(k / size);
    const sc = k % size;
    // 같은 칸을 다시 누르면 방향을 바꿔요
    if (anchor && anchor.sr === sr && anchor.sc === sc) setPdir((d) => (d === 'a' ? 'd' : 'a'));
    else setAnchor({ sr, sc });
  };

  const putDown = () => {
    if (!pickRow || !anchor || !preview?.ok) return;
    const next = { ...spots, [pickRow.id]: { ...anchor, dir: pdir } };
    setSpots(next);
    setAnchor(null);
    setPick(filled.find((r) => !next[r.id])?.id ?? null);
  };

  const takeOut = (id: number) => {
    const next = { ...spots };
    delete next[id];
    setSpots(next);
    setPick(id);
    setAnchor(null);
  };

  const submit = async () => {
    if (!ok || !allPlaced || !connected || busy) return;
    const entries: Entry[] = filled.map((r) => ({ word: wordOf(r), clue: r.clue.trim() }));
    const layout = puzzleFromPlacement(lang, size, placed.map(({ id: _id, ...w }) => w));
    setBusy(true);
    const r = await api.submitPuzzle(nav.userKey, lang, title.trim(), entries, layout);
    setBusy(false);
    if (!r.ok) return ui.toast(r.reason, true);
    ui.toast('검수를 요청했어요! 결과는 내 문제에서 볼 수 있어요');
    setRows([blank(), blank(), blank()]);
    setTitle('');
    setSpots({});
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
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '20px 20px 0', minHeight: 58 }}>
        <HomeButton confirm={(step === 'form' || step === 'place') && dirty ? leaveConfirm : undefined} />
        <h1 className="h1 extrude-dark" style={{ flex: 1 }}>
          {step === 'form' ? '문제 만들기' : step === 'place' ? '퍼즐 배치' : step === 'mine' ? '내가 만든 문제' : step === 'browse' ? '다른 사람 문제' : '풀어봐'}
        </h1>
        {step === 'mine' || step === 'browse' ? (
          <button type="button" className="btn btn-dark sm" style={{ height: 38 }} onClick={() => setStep('intro')}>
            처음으로
          </button>
        ) : null}
        {step === 'place' ? (
          <button type="button" className="btn btn-dark sm" style={{ height: 38 }} onClick={() => setStep('form')}>
            단어 고치기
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
            단어와 단서를 정하고, 격자에 직접 배치해요.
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
              단어 3~{MAX_WORDS}개 · {lang === 'ko' ? '한글 2~7자' : '영어 2~7자'} · 다음 단계에서 7×7 격자에 직접 배치해요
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
            {rows.length < MAX_WORDS ? (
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
            <button type="button" className={`btn block ${ok ? 'btn-lime' : 'btn-off'}`} style={{ height: 58 }} disabled={!ok} onClick={goPlace}>
              다음: 퍼즐 배치하기 →
            </button>
          </div>
        </>
      ) : null}

      {step === 'place' ? (
        <>
          <div className="scroll" style={{ padding: '12px 20px 8px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="board" style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, maxWidth: 340, width: '100%', margin: '0 auto' }}>
              {gridOf(size, others).g.map((ch, k) => {
                const pi = preview ? preview.cells.indexOf(k) : -1;
                const pv = pi >= 0 && pickRow ? toChars(wordOf(pickRow))[pi] : null;
                const isAnchor = anchor && anchor.sr * size + anchor.sc === k;
                const letter = pv ?? ch ?? '';
                const cls = pv ? (preview!.ok ? 'cell on' : 'cell bad') : ch ? 'cell' : 'cell blank';
                return (
                  <button key={k} type="button" className={`${cls}${isAnchor ? ' cur' : ''}`} style={{ fontSize: lang === 'ko' ? 'min(5vw, 20px)' : 'min(4.4vw, 17px)' }} aria-label={`${Math.floor(k / size) + 1}행 ${(k % size) + 1}열${letter ? ' ' + letter : ''}`} onClick={() => tapGrid(k)}>
                    {letter}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <div className="seg" style={{ flex: 1 }}>
                <button type="button" aria-pressed={pdir === 'a'} onClick={() => setPdir('a')} style={{ height: 40 }}>
                  가로 →
                </button>
                <button type="button" aria-pressed={pdir === 'd'} onClick={() => setPdir('d')} style={{ height: 40 }}>
                  세로 ↓
                </button>
              </div>
              <button type="button" className={`btn sm ${preview?.ok ? 'btn-lime' : 'btn-off'}`} style={{ height: 48, minWidth: 92 }} disabled={!preview?.ok} onClick={putDown}>
                놓기
              </button>
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, minHeight: 18, color: preview && !preview.ok ? '#ff8a80' : 'var(--muted)' }}>
              {!pickRow
                ? allPlaced
                  ? connected
                    ? '모든 단어를 놓았어요. 검수를 요청해 보세요!'
                    : '모든 단어가 겹치는 칸으로 하나로 이어져야 해요'
                  : '아래에서 놓을 단어를 골라 주세요'
                : !anchor
                  ? `'${wordOf(pickRow)}'의 첫 글자가 들어갈 칸을 눌러 주세요 (같은 칸을 또 누르면 방향이 바뀌어요)`
                  : preview && !preview.ok
                    ? preview.reason
                    : '이 자리에 놓을 수 있어요'}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filled.map((r) => {
                const isPlaced = !!spots[r.id] && placed.some((w) => w.id === r.id);
                const on = pick === r.id;
                return (
                  <div key={r.id} className="row-card" style={{ minHeight: 54, padding: '8px 12px', outline: on ? '2px solid var(--lime)' : 'none' }}>
                    <button type="button" style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2, background: 'none', border: 0, color: 'inherit', textAlign: 'left', padding: 0 }} onClick={() => !isPlaced && (setPick(r.id), setAnchor(null))} disabled={isPlaced}>
                      <span style={{ fontSize: 16, fontWeight: 800 }}>{wordOf(r)}</span>
                      <span className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {r.clue}
                      </span>
                    </button>
                    {isPlaced ? (
                      <button type="button" className="btn btn-dark sm" style={{ height: 36 }} onClick={() => takeOut(r.id)}>
                        빼기
                      </button>
                    ) : (
                      <span className="badge" style={{ background: on ? '#232a12' : '#1f232c', color: on ? 'var(--lime)' : 'var(--muted)' }}>
                        {on ? '놓는 중' : '대기'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div style={{ padding: '10px 20px 24px' }}>
            <button type="button" className={`btn block ${allPlaced && connected ? 'btn-lime' : 'btn-off'}`} style={{ height: 58 }} disabled={!allPlaced || !connected || busy} onClick={submit}>
              {busy ? '보내는 중…' : allPlaced ? '검수 요청하기' : `단어를 모두 놓아 주세요 (${placed.length}/${filled.length})`}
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
