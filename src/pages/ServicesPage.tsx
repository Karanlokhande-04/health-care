import { useMemo, useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Search, Star, Grid, List, HeartPulse, Brain, Stethoscope, Microscope, Siren, Users } from 'lucide-react';
import { ACCENT_STYLES, ServiceIcon } from '@/components/ui/ServiceIcon';
import { HEALTHCARE_SERVICES } from '@/data/seedData';
import type { ServiceCategory } from '@/types/healthcare';
import { formatCurrency } from '@/utils/helpers';

const CATEGORIES: Array<'All' | ServiceCategory> = [
  'All',
  'Primary Care',
  'Urgent & Emergency',
  'Mental Health',
  'Specialty',
  'Diagnostics',
];

const CATEGORY_ICONS: Record<ServiceCategory | 'All', typeof HeartPulse> = {
  All: Grid,
  'Primary Care': HeartPulse,
  'Urgent & Emergency': Siren,
  'Mental Health': Brain,
  Specialty: Stethoscope,
  Diagnostics: Microscope,
};

export function ServicesPage() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | ServiceCategory>('All');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [animatedItems, setAnimatedItems] = useState<Set<number>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HEALTHCARE_SERVICES.filter((svc) => {
      const catMatch = category === 'All' || svc.category === category;
      const qMatch =
        !q ||
        svc.title.toLowerCase().includes(q) ||
        svc.description.toLowerCase().includes(q) ||
        svc.included.some((i) => i.toLowerCase().includes(q));
      return catMatch && qMatch;
    });
  }, [query, category]);

  useEffect(() => {
    observerRef.current = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = Number(entry.target.getAttribute('data-id'));
            if (!isNaN(id)) {
              setAnimatedItems((prev) => new Set(prev).add(id));
              observerRef.current?.unobserve(entry.target);
            }
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
    );
    document.querySelectorAll('[data-id]').forEach((el) => observerRef.current?.observe(el));
    return () => observerRef.current?.disconnect();
  }, []);

  const isAnimated = (id: number) => animatedItems.has(id);

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      {/* Background accents */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-grid-subtle opacity-50" aria-hidden="true" />

      {/* Header */}
      <div className="max-w-3xl relative">
        <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-brand-800 shadow-sm dark:border-brand-800/80 dark:bg-slate-900/90 dark:text-brand-300 animate-slide-right">
          <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
          <span>12 Departments • Same-day Availability • Transparent Pricing</span>
        </div>
        <span className="badge-brand mt-3 inline-block animate-slide-up" style={{ animationDelay: '100ms' }}>
          <Users className="h-3.5 w-3.5" />
          Medical Departments
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl dark:text-white animate-slide-up" style={{ animationDelay: '200ms' }}>
          Comprehensive healthcare services
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400 animate-slide-up" style={{ animationDelay: '300ms' }}>
          Transparent self-pay pricing, insurance support, and same-day availability across primary care, emergency medicine, behavioral health, and diagnostics.
        </p>
      </div>

      {/* Controls */}
      <div className="mt-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between animate-fade-in" style={{ animationDelay: '400ms' }}>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Service categories">
          {CATEGORIES.map((cat) => {
            const Icon = CATEGORY_ICONS[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  category === cat
                    ? 'bg-brand-700 text-white shadow-sm dark:bg-brand-600'
                    : 'border border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:text-brand-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-brand-600'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3">
          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search services, tests, or conditions..."
              className="input-field !pl-10"
              autoComplete="off"
            />
          </div>
          <div className="flex items-center gap-1 border border-slate-200 rounded-xl bg-white p-1 dark:border-slate-700 dark:bg-slate-800" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`rounded-lg p-2 transition-colors ${viewMode === 'grid' ? 'bg-brand-600 text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white'}`}
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
            >
              <Grid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-lg p-2 transition-colors ${viewMode === 'list' ? 'bg-brand-600 text-white' : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white'}`}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Results Count */}
      <div className="mt-4 text-sm text-slate-500 dark:text-slate-400 animate-fade-in">
        Showing <span className="font-semibold text-slate-900 dark:text-white">{filtered.length}</span> of{' '}
        <span className="font-semibold text-slate-900 dark:text-white">{HEALTHCARE_SERVICES.length}</span> services
        {category !== 'All' && <span> in {category}</span>}
        {query && <span> matching &ldquo;{query}&rdquo;</span>}
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="card-elevated mt-10 p-12 text-center animate-scale-in">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800">
            <Search className="h-8 w-8 text-slate-400" />
          </div>
          <h2 className="mt-6 font-display text-lg font-bold text-slate-900 dark:text-white">No services match your search</h2>
          <p className="mt-1 text-sm text-slate-500">Try clearing your filters or searching another keyword.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('All');
            }}
            className="btn-secondary mt-5"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <>
          {/* Grid View */}
          {viewMode === 'grid' && (
            <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3" role="list">
              {filtered.map((svc, index) => {
                const accent = ACCENT_STYLES[svc.accent];
                return (
                  <div
                    key={svc.id}
                    data-id={index}
                    className={`group card-elevated flex flex-col p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl ${accent.ring} ${isAnimated(index) ? 'animate-slide-up' : 'opacity-0'}`}
                    style={{ animationDelay: `${(index % 6) * 60}ms` }}
                    role="listitem"
                  >
                    <div className="flex items-start justify-between">
                      <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${accent.iconBg} ${accent.iconText}`}>
                        <ServiceIcon name={svc.icon} className="h-6 w-6" />
                      </div>
                      <div className="flex items-center gap-1 text-xs font-bold text-slate-800 dark:text-slate-100">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {svc.rating}
                        <span className="font-normal text-slate-400">({svc.reviewCount})</span>
                      </div>
                    </div>

                    <span className={`mt-3 inline-block ${accent.badgeBg} rounded-full px-2.5 py-1 text-[11px] font-semibold`}>
                      {svc.category}
                    </span>

                    <h2 className="mt-4 font-display text-xl font-bold text-slate-900 dark:text-white group-hover:text-brand-700 dark:group-hover:text-brand-300 transition-colors">
                      {svc.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      {svc.description}
                    </p>

                    <ul className="mt-5 flex-1 space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                      {svc.included.slice(0, 4).map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" />
                          <span>{item}</span>
                        </li>
                      ))}
                      {svc.included.length > 4 && (
                        <li className="flex items-start gap-2 text-xs text-brand-600 dark:text-brand-400 font-medium">
                          <span>+{svc.included.length - 4} more included</span>
                        </li>
                      )}
                    </ul>

                    <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
                      <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                        <Clock className="h-3.5 w-3.5" />
                        {svc.duration}
                      </span>
                      <span className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                        {formatCurrency(svc.price)}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <Link to={`/services/${svc.slug}`} className="btn-secondary !py-2 !text-xs">
                        Learn More
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      <Link to={`/appointments?service=${svc.slug}`} className="btn-primary !py-2 !text-xs">
                        Book Now
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* List View */}
          {viewMode === 'list' && (
            <div className="mt-8 space-y-4" role="list">
              {filtered.map((svc, index) => {
                const accent = ACCENT_STYLES[svc.accent];
                return (
                  <div
                    key={svc.id}
                    data-id={index}
                    className={`group card-elevated flex flex-col md:flex-row md:items-center gap-6 p-6 transition-all duration-300 hover:shadow-xl ${accent.ring} ${isAnimated(index) ? 'animate-slide-right' : 'opacity-0'}`}
                    style={{ animationDelay: `${index * 60}ms` }}
                    role="listitem"
                  >
                    <div className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl ${accent.iconBg} ${accent.iconText}`}>
                      <ServiceIcon name={svc.icon} className="h-8 w-8" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <span className={`inline-block ${accent.badgeBg} rounded-full px-2.5 py-1 text-[11px] font-semibold`}>
                            {svc.category}
                          </span>
                          <h2 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white group-hover:text-brand-700 dark:group-hover:text-brand-300 transition-colors">
                            {svc.title}
                          </h2>
                          <p className="mt-1 text-sm leading-relaxed text-slate-600 dark:text-slate-400 max-w-2xl">
                            {svc.description}
                          </p>
                          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
                            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                              <Clock className="h-3.5 w-3.5" />
                              {svc.duration}
                            </span>
                            <span className="inline-flex items-center gap-1 font-bold text-slate-800 dark:text-slate-100">
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                              {svc.rating} ({svc.reviewCount})
                            </span>
                            <span className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                              {formatCurrency(svc.price)}
                            </span>
                          </div>
                        </div>
                        <div className="flex flex-col gap-2 shrink-0 md:w-48">
                          <Link to={`/services/${svc.slug}`} className="btn-secondary w-full justify-center !py-2 !text-xs">
                            Learn More
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                          <Link to={`/appointments?service=${svc.slug}`} className="btn-primary w-full justify-center !py-2 !text-xs">
                            Book Now
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}