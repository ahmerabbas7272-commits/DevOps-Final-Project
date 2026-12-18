export const Logo = ({ className = 'size-9' }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden>
    <path d="M16 6 3 12.3l13 6.2 13-6.2L16 6Z" fill="#fff" />
    <path d="M8.5 16.6v5.2c0 2 3.4 3.9 7.5 3.9s7.5-1.9 7.5-3.9v-5.2L16 20.2l-7.5-3.6Z" fill="#f2a600" />
    <path d="M28 13.2v7.2" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);
