import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNav } from '../App';
import { CoinPill, Icon, useUi } from '../components/ui';
import { generatePuzzle } from '../game/generator';
import { EN_ROWS, KO_ROWS, SHIFT, compose } from '../game/hangul';
import type { Dir, Lang, Puzzle } from '../game/types';
import { api } from '../lib/api';
import { ECONOMY, clearCoins, clearPoints, levelOf, levelProgress } from '../lib/economy';
import { haptic } from '../lib/platform';
import { remainingPuzzles, useGame, type ActivePlay } from '../lib/store';

interface Props {
  lang: Lang;
  userPuzzleId?: string;
}

function mmss(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
}

function nextUnsolved(solved: boolean[], from: number) {
  for (let j = 1; j <= solved.length; j++) {
    const k = (from + j) % solved.length;
    if (!solved[k]) return k;
  }
  return from;
}

export default function Play({ lang, userPuzzleId }: Props) {
  const nav = useNav();
  const ui = useUi();
  const { state, actions } = useGame();
  const isUser = !!userPuzzleId;
  const level = levelOf(state.score[lang]);

  // 퍼즐 상태 (일반 퍼즐은 store에 저장돼 이어 풀 수 있어요)
  const [play, setPlay] = useState<ActivePlay | null>(() => (isUser ? null : state.active[lang] ?? null));
  const [sel, setSel] = useState(0);
  const [tab, setTab] = useState<Dir>('a');
  const [keys, setKeys] = useState<string[]>([]);
  const [shift, setShift] = useState(false);
  const [sec, setSec] = useState(play?.elapsed ?? 0);
  const finished = useRef(false);
  const inited = useRef(false);

  // 처음 들어오면 퍼즐 준비 (StrictMode 이중 실행에도 한 번만)
  useEffect(() => {
    if (play || inited.current) return;
    inited.current = true;
    if (isUser) {
      api.getPuzzle(userPuzzleId!).then((p) => {
        if (!p) {
          ui.toast('문제를 불러오지 못했어요', true);
          nav.back();
          return;
        }
        setPlay({ puzzle: p, revealed: [], solved: p.words.map(() => false), hintsUsed: 0, elapsed: 0 });
      });
      return;
    }
    const p = generatePuzzle(lang, level);
    const r = actions.startPuzzle(lang, p, true);
    if (!r.ok) {
      ui.toast(r.reason, true);
      nav.back();
      return;
    }
    setPlay({ puzzle: p, revealed: [], solved: p.words.map(() => false), hintsUsed: 0, elapsed: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (play) setTab(play.puzzle.words[sel]?.dir ?? 'a');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play?.puzzle.id]);

  // 타이머
  useEffect(() => {
    const t = window.setInterval(() => setSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, []);

  // 진행 저장 (일반 퍼즐만)
  const persist = useCallback(
    (p: ActivePlay | null) => {
      if (!isUser && p && !finished.current) actions.saveActive(lang, p);
    },
    [actions, isUser, lang],
  );
  const secRef = useRef(sec);
  secRef.current = sec;
  const playRef = useRef(play);
  playRef.current = play;
  useEffect(() => () => persist(playRef.current ? { ...playRef.current, elapsed: secRef.current } : null), [persist]);

  const puzzle: Puzzle | undefined = play?.puzzle;
  const word = puzzle?.words[sel];
  const typed = useMemo(() => Array.from(lang === 'ko' ? compose(keys) : keys.join('')), [keys, lang]);

  if (!play || !puzzle || !word) return <div className="screen dark" />;

  const revealed = new Set(play.revealed);
  const select = (j: number) => {
    setSel(j);
    setKeys([]);
    setTab(puzzle.words[j].dir);
  };

  const update = (next: ActivePlay, solvedNow: boolean) => {
    setPlay(next);
    setKeys([]);
    if (next.solved.every(Boolean)) return finish(next);
    if (solvedNow) {
      const j = nextUnsolved(next.solved, sel);
      setSel(j);
      setTab(puzzle.words[j].dir);
    }
    persist({ ...next, elapsed: sec });
  };

  const finish = (p: ActivePlay) => {
    finished.current = true;
    haptic('confetti');
    if (isUser) {
      void api.recordPlay(userPuzzleId!, nav.userKey);
      void ui.confirm({ title: '완성!', body: `${puzzle.title ?? '풀어봐 문제'}를 ${mmss(sec)} 만에 풀었어요.`, ok: '다른 문제 보기', cancel: '닫기' }).then(() => nav.back());
      return;
    }
    const points = clearPoints(puzzle.words.length, p.hintsUsed);
    const coins = clearCoins(level, p.hintsUsed);
    actions.finishPuzzle(lang, { lang, points, coins, hintsUsed: p.hintsUsed, seconds: sec });
    void api.reportClear(nav.userKey, lang, points);
    nav.replace({ name: 'clear' });
  };

  const submit = () => {
    if (play.solved[sel]) return;
    const t = typed.join('');
    if (!t) return ui.toast('글자를 입력해 주세요', true);
    if (t !== word.word) {
      haptic('error');
      setKeys([]);
      return ui.toast('아쉬워요, 다시!', true);
    }
    haptic('success');
    const rv = new Set(play.revealed);
    word.cells.forEach((k) => rv.add(k));
    const solved = puzzle.words.map((o, j) => play.solved[j] || j === sel || o.cells.every((k) => rv.has(k)));
    ui.toast(`정답! +${ECONOMY.pointsPerWord}점`);
    update({ ...play, revealed: Array.from(rv), solved }, true);
  };

  const hint = async () => {
    if (play.solved[sel]) return;
    if (isUser) return ui.toast('풀어봐 문제는 힌트 없이 풀어요', true);
    const ok = await ui.confirm({
      title: '힌트를 쓸까요?',
      body: state.hintCredits > 0 ? `힌트 이용권 ${state.hintCredits}개 중 1개를 써요. 한 글자를 열고 점수 ${ECONOMY.pointsHintPenalty}점이 깎여요.` : `${ECONOMY.hintCost}코인으로 한 글자를 열어요. 점수 ${ECONOMY.pointsHintPenalty}점이 깎여요. (오늘 ${state.daily.hintsBought}/${ECONOMY.hintDailyMax})`,
      ok: '열기',
    });
    if (!ok) return;
    const r = actions.spendHint();
    if (!r.ok) return ui.toast(r.reason, true);
    const k = word.cells.find((c) => !revealed.has(c))!;
    const rv = new Set(play.revealed);
    rv.add(k);
    const solved = puzzle.words.map((o, j) => play.solved[j] || o.cells.every((c) => rv.has(c)));
    update({ ...play, revealed: Array.from(rv), solved, hintsUsed: play.hintsUsed + 1 }, solved[sel]);
  };

  const press = (k: string) => {
    haptic('tickWeak');
    if (k === '⇧') return setShift((v) => !v);
    const key = shift && SHIFT[k] ? SHIFT[k] : k;
    const next = [...keys, key];
    const t = Array.from(lang === 'ko' ? compose(next) : next.join(''));
    if (t.length > word.chars.length) return;
    setKeys(next);
    setShift(false);
  };

  const newPuzzle = async () => {
    if (isUser) return;
    const left = remainingPuzzles(state);
    const yes = await ui.confirm({ title: '새 문제로 바꿀까요?', body: `지금 퍼즐은 사라지고 오늘 남은 문제가 1개 줄어요. (남은 ${left}개)`, ok: '바꾸기' });
    if (!yes) return;
    const p = generatePuzzle(lang, level);
    const r = actions.startPuzzle(lang, p, true);
    if (!r.ok) return ui.toast(r.reason, true);
    const fresh = { puzzle: p, revealed: [], solved: p.words.map(() => false), hintsUsed: 0, elapsed: 0 };
    setPlay(fresh);
    setSel(0);
    setKeys([]);
    setSec(0);
    setTab(p.words[0].dir);
  };

  const prog = levelProgress(state.score[lang]);
  const solvedN = play.solved.filter(Boolean).length;
  const selCells = new Map(word.cells.map((k, i) => [k, i]));
  const hintsLeft = state.hintCredits + Math.max(0, ECONOMY.hintDailyMax - state.daily.hintsBought);
  const rows = lang === 'ko' ? KO_ROWS : EN_ROWS;

  return (
    <div className="screen dark" style={{ height: '100dvh', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px 6px', gap: 8 }}>
        <button type="button" className="btn btn-dark sm" style={{ height: 38 }} onClick={newPuzzle} disabled={isUser}>
          {isUser ? '풀어봐' : '새 문제'}
        </button>
        <div className="display" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 16, fontWeight: 600 }} aria-label={`걸린 시간 ${mmss(sec)}`}>
          {Icon.clock()}
          {mmss(sec)}
        </div>
        <CoinPill coins={state.coins} />
      </div>

      <div style={{ padding: '2px 26px 10px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span className="display" style={{ fontSize: 15, fontWeight: 800 }}>
            {isUser ? puzzle.title : `Lv.${prog.level}`}
          </span>
          <span className="muted" style={{ fontSize: 12 }}>
            {isUser ? '' : `${prog.into} / ${prog.need}점 · `}
            {solvedN}/{puzzle.words.length} 단어
          </span>
        </div>
        <div className="bar" style={{ height: 8 }}>
          <i style={{ width: `${isUser ? (solvedN / puzzle.words.length) * 100 : (prog.into / prog.need) * 100}%` }} />
        </div>
      </div>

      <div style={{ padding: '0 26px' }}>
        <div className="board" style={{ gridTemplateColumns: `repeat(${puzzle.size}, minmax(0, 1fr))`, maxWidth: 380, margin: '0 auto' }}>
          {puzzle.grid.map((ch, k) => {
            if (ch === null) return <div key={k} className="cell hole" aria-hidden="true" />;
            const i = selCells.get(k);
            const on = i !== undefined;
            const t = on && !play.solved[sel] ? typed[i] : undefined;
            const letter = t ?? (revealed.has(k) ? ch : '');
            return (
              <button
                key={k}
                type="button"
                className={`cell${on ? ' on' : ''}${t ? ' typed' : ''}`}
                style={{ fontSize: lang === 'ko' ? 'min(5.6vw, 22px)' : 'min(4.4vw, 17px)' }}
                aria-label={`${puzzle.numbers[k] ? puzzle.numbers[k] + '번 ' : ''}칸${letter ? ' ' + letter : ''}`}
                onClick={() => {
                  const hits = puzzle.words.map((o, j) => (o.cells.includes(k) ? j : -1)).filter((j) => j >= 0);
                  select(hits.length > 1 && hits[0] === sel ? hits[1] : hits[0]);
                }}
              >
                {puzzle.numbers[k] ? <span className="num">{puzzle.numbers[k]}</span> : null}
                {letter}
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ padding: '12px 20px 0', display: 'flex', gap: 8 }}>
        <div className="seg" style={{ flex: 1 }}>
          <button type="button" aria-pressed={tab === 'a'} onClick={() => setTab('a')} style={{ height: 36 }}>
            가로
          </button>
          <button type="button" aria-pressed={tab === 'd'} onClick={() => setTab('d')} style={{ height: 36 }}>
            세로
          </button>
        </div>
      </div>
      <div className="scroll" style={{ padding: '8px 20px 6px', display: 'flex', flexDirection: 'column', gap: 2 }}>
        {puzzle.words.map((o, j) =>
          o.dir !== tab ? null : (
            <button key={j} type="button" className={`clue${j === sel ? ' on' : ''}${play.solved[j] ? ' done' : ''}`} onClick={() => select(j)}>
              <b>{o.num}</b>
              {o.clue} ({o.chars.length})
            </button>
          ),
        )}
      </div>

      <div className="kb">
        {rows.map((r, ri) => (
          <div key={ri} className="kb-row">
            {r.map((k) => {
              const label = k !== '⇧' && shift && SHIFT[k] ? SHIFT[k] : k;
              return (
                <button key={k} type="button" className={`key${k === '⇧' ? ' wide' : ''}${k === '⇧' && shift ? ' on' : ''}`} aria-label={k === '⇧' ? '쌍자음' : label} onClick={() => press(k)}>
                  {label}
                </button>
              );
            })}
          </div>
        ))}
        <div className="kb-row" style={{ gap: 6, padding: '0 2px' }}>
          <button type="button" className="key" style={{ flex: 1.3, maxWidth: 'none', fontSize: 14, fontWeight: 800, color: 'var(--coin)', background: '#2a2410' }} onClick={hint} disabled={isUser}>
            힌트 {isUser ? '-' : hintsLeft}
          </button>
          <button type="button" className="key" style={{ flex: 1, maxWidth: 'none' }} aria-label="지우기" onClick={() => setKeys((v) => v.slice(0, -1))}>
            {Icon.backspace()}
          </button>
          <button type="button" className="btn btn-lime" style={{ flex: 2.4, height: 46, borderRadius: 10, fontSize: 16 }} onClick={submit}>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
