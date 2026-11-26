import type { MotifKey } from '../domain/types';

/** 主题小图标：流沙像素沙漏 / 潮汐双波 / 星轨行星与轨道 */
export function MotifIcon({ motif, size = 16, className = '' }: { motif: MotifKey; size?: number; className?: string }) {
  if (motif === 'tide') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" className={className} aria-hidden="true">
        <path d="M1.5 6c2-2 3.5-2 5.5 0s3.5 2 5.5 0" />
        <path d="M1.5 11c2-2 3.5-2 5.5 0s3.5 2 5.5 0" />
      </svg>
    );
  }
  if (motif === 'meridian') {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.2" className={className} aria-hidden="true">
        <circle cx="8" cy="8" r="2.6" fill="currentColor" />
        <ellipse cx="8" cy="8" rx="7" ry="2.8" transform="rotate(-24 8 8)" />
        <circle cx="13.6" cy="5" r="1.1" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
      <rect x="3" y="1" width="10" height="2" />
      <rect x="3" y="13" width="10" height="2" />
      <rect x="4" y="3" width="2" height="2" />
      <rect x="10" y="3" width="2" height="2" />
      <rect x="6" y="5" width="4" height="2" />
      <rect x="7" y="7" width="2" height="2" />
      <rect x="5" y="9" width="2" height="2" />
      <rect x="9" y="9" width="2" height="2" />
      <rect x="4" y="11" width="8" height="2" />
    </svg>
  );
}
