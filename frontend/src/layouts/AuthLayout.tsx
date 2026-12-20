import { useEffect, type ReactNode } from 'react';
import { Logo } from '../components/Logo';

/** The campus drawing is built from a small set of arches, so it stays sharp at any size. */
const Campus = () => (
  <svg viewBox="0 0 600 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 h-[46%] w-full" aria-hidden>
    <circle cx="462" cy="78" r="38" fill="#f2a600" />
    <g fill="#0f4f4a">
      <path d="M0 210h170v90H0zM430 210h170v90H430z" />
      <path d="M170 170h260v130H170z" />
    </g>
    <path d="M150 172 300 96l150 76H150Z" fill="#17655e" />
    <path d="M150 172h300v10H150z" fill="#2a8279" />
    <circle cx="300" cy="144" r="13" fill="#0d3b38" />
    <path d="M300 136v8l6 4" stroke="#f2a600" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    <path d="M300 96V62" stroke="#2a8279" strokeWidth="3" />
    <path d="M301 63h30l-7 8 7 8h-30z" fill="#f2a600" />
    <g fill="#2a8279">
      {[184, 228, 354, 398].map((x) => <rect key={x} x={x} y="190" width="16" height="110" />)}
    </g>
    <path d="M272 300v-66a28 28 0 0 1 56 0v66h-56Z" fill="#082a28" />
    <g fill="#f2a600" fillOpacity=".85">
      {[20, 58, 96, 134, 446, 484, 522, 560].map((x) => <path key={x} d={`M${x} 262v-18a9 9 0 0 1 18 0v18h-18Z`} />)}
    </g>
  </svg>
);

export const AuthLayout = ({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) => {
  useEffect(() => {
    document.title = `${title} · SUSMS`;
  }, [title]);
  return (
    <div className="bg-surface grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <div className="bg-brand-900 relative hidden overflow-hidden p-12 text-white lg:block">
        <div className="relative flex items-center gap-3">
          <Logo className="size-11" />
          <p className="text-lg leading-tight font-semibold">
            Smart University
            <span className="block text-sm font-normal text-white/70">Student Management System</span>
          </p>
        </div>
        <p className="relative mt-16 max-w-md text-[34px] leading-[1.15] font-semibold tracking-tight text-balance">
          The whole campus, from first enrolment to final results.
        </p>
        <Campus />
      </div>
      <main className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="bg-brand-900 mb-8 inline-flex rounded-xl p-2 lg:hidden">
            <Logo />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-ink-2 mt-1.5 mb-8 leading-relaxed">{description}</p>
          {children}
          <p className="text-ink-2 mt-10 text-center text-sm">Built, tested and deployed automatically by Jenkins</p>
        </div>
      </main>
    </div>
  );
};
