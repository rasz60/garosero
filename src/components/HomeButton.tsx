import { useNav } from '../App';
import { useUi } from './ui';

interface Props {
  /** 있으면 홈으로 가기 전에 확인을 받아요 */
  confirm?: { title: string; body?: string };
  /** 어두운 화면이면 dark, 밝은 화면이면 light */
  tone?: 'dark' | 'light';
}

/** 화면 왼쪽 위 홈 버튼. 어디서든 홈으로 돌아가요. */
export function HomeButton({ confirm, tone = 'dark' }: Props) {
  const nav = useNav();
  const ui = useUi();
  const go = async () => {
    if (confirm) {
      const yes = await ui.confirm({ ...confirm, ok: '홈으로', cancel: '계속하기' });
      if (!yes) return;
    }
    nav.reset({ name: 'home' });
  };
  return (
    <button type="button" className={`btn ${tone === 'dark' ? 'btn-dark' : 'btn-light'} sm`} style={{ height: 38, width: 44, padding: 0, flexShrink: 0 }} aria-label="홈으로" onClick={go}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 11.5 12 4l9 7.5" />
        <path d="M5.5 10v9.5h13V10" />
      </svg>
    </button>
  );
}
