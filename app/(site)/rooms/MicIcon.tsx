export const MicIcon = ({ off, size = 22 }: { off?: boolean; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d="M12 2a4 4 0 0 1 4 4v5a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4zM5 10h2v1a5 5 0 0 0 10 0v-1h2v1a7 7 0 0 1-6 6.9V20h3.5v2h-9v-2H11v-2.1A7 7 0 0 1 5 11z" fill="currentColor" />
    {off && <path d="M4 3l17 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />}
  </svg>
);
