/** 화면 전환 로딩: 퍼즐 칸 위에서 연필이 쓱싹쓱싹 움직여요 */
const LETTERS = ['가', '', '세', '로', '낱', '', '말', '', '퍼'];

export function Loader({ leaving }: { leaving: boolean }) {
  return (
    <div className={`loader${leaving ? ' out' : ''}`} role="status" aria-live="polite">
      <div className="loader-stage" aria-hidden="true">
        <div className="loader-board">
          {LETTERS.map((ch, i) => (
            <i key={i} className={ch ? 'on' : 'hole'} style={{ animationDelay: `${(i % 5) * 0.12}s` }}>
              {ch}
            </i>
          ))}
        </div>
        <div className="loader-pen">
          <span className="pen-body" />
          <span className="pen-tip" />
        </div>
      </div>
      <span className="loader-text">퍼즐 준비 중</span>
    </div>
  );
}
