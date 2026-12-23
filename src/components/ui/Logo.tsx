import { Link } from 'react-router-dom';

export function Logo({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <Link to="/" className="group inline-flex items-center gap-2.5 focus:outline-none">
      <div
        className={`relative flex ${iconSize} items-center justify-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-700 text-white shadow-md shadow-teal-700/20 transition-transform duration-200 group-hover:scale-105`}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </div>
      <div className="leading-none">
        <span className={`font-display font-extrabold tracking-tight text-slate-900 dark:text-white ${textSize}`}>
          Vital<span className="text-teal-700 dark:text-teal-400">Care</span>
        </span>
        <span className="mt-0.5 block text-[10px] font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
          Clinic
        </span>
      </div>
    </Link>
  );
}
