import { useMemo, useState, useRef, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Building2,
  Calendar,
  GraduationCap,
  Heart,
  Languages,
  MapPin,
  Search,
  Star,
  Video,
  Filter,
  X,
  ShieldCheck,
  Award,
  Users,
  Stethoscope,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { useClinic } from '@/context/ClinicContext';
import { DOCTORS } from '@/data/seedData';
import type { Doctor } from '@/types/healthcare';
import { formatCurrency } from '@/utils/helpers';

export function DoctorsPage() {
  const [params] = useSearchParams();
  const { favoriteDoctorIds, toggleFavoriteDoctor } = useClinic();

  const [query, setQuery] = useState(params.get('q') || '');
  const [department, setDepartment] = useState('All');
  const [onlyToday, setOnlyToday] = useState(false);
  const [onlyVideo, setOnlyVideo] = useState(false);
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [sortBy, setSortBy] = useState<'rating' | 'fee-low' | 'experience'>('rating');
  const [activeDoc, setActiveDoc] = useState<Doctor | null>(null);
  const [showFilters, setShowFilters] = useState(true);
  const [animatedItems, setAnimatedItems] = useState<Set<number>>(new Set());
  const observerRef = useRef<IntersectionObserver | null>(null);

  const departments = ['All', ...Array.from(new Set(DOCTORS.map((d) => d.department)))];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return DOCTORS.filter((d) => {
      if (department !== 'All' && d.department !== department) return false;
      if (onlyToday && !d.availableToday) return false;
      if (onlyVideo && !d.supportsVideo) return false;
      if (onlyFavs && !favoriteDoctorIds.includes(d.id)) return false;
      if (
        q &&
        !`${d.name} ${d.specialty} ${d.department} ${d.languages.join(' ')} ${d.bio}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    }).sort((a, b) => {
      if (sortBy === 'fee-low') return a.consultationFee - b.consultationFee;
      if (sortBy === 'experience') return b.experienceYears - a.experienceYears;
      return b.rating - a.rating || b.reviewCount - a.reviewCount;
    });
  }, [query, department, onlyToday, onlyVideo, onlyFavs, sortBy, favoriteDoctorIds]);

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

  const activeFilters = [
    department !== 'All' && { label: department, onClear: () => setDepartment('All') },
    onlyToday && { label: 'Available Today', onClear: () => setOnlyToday(false) },
    onlyVideo && { label: 'Video Telehealth', onClear: () => setOnlyVideo(false) },
    onlyFavs && { label: 'Favorites Only', onClear: () => setOnlyFavs(false) },
    query && { label: `Search: "${query}"`, onClear: () => setQuery('') },
  ].filter(Boolean) as Array<{ label: string; onClear: () => void }>;

  const clearAllFilters = () => {
    setQuery('');
    setDepartment('All');
    setOnlyToday(false);
    setOnlyVideo(false);
    setOnlyFavs(false);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
      {/* Background accents */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-grid-subtle opacity-50" aria-hidden="true" />
      <div className="pointer-events-none absolute top-0 right-0 -z-10 h-96 w-96 rounded-full bg-brand-200/20 blur-3xl dark:bg-brand-600/10" aria-hidden="true" />

      {/* Header */}
      <div className="max-w-3xl relative animate-slide-up">
        <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-brand-800 shadow-sm dark:border-brand-800/80 dark:bg-slate-900/90 dark:text-brand-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>45+ Board-Certified • 24/7 Telehealth • Same-day Slots</span>
        </div>
        <span className="badge-brand mt-3 inline-block animate-slide-up" style={{ animationDelay: '100ms' }}>
          <Users className="h-3.5 w-3.5" />
          Board-Certified Team
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl dark:text-white animate-slide-up" style={{ animationDelay: '200ms' }}>
          Find the right specialist for you
        </h1>
        <p className="mt-3 text-base text-slate-600 dark:text-slate-400 animate-slide-up" style={{ animationDelay: '300ms' }}>
          Filter by specialty, real-time availability, video consultations, and patient ratings—then book directly.
        </p>
      </div>

      {/* Active Filters Bar */}
      {activeFilters.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-2 animate-slide-down">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Active filters:</span>
          {activeFilters.map((f) => (
            <span key={f.label} className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
              {f.label}
              <button type="button" onClick={f.onClear} className="hover:text-brand-500" aria-label={`Remove ${f.label} filter`}>
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {activeFilters.length > 1 && (
            <button type="button" onClick={clearAllFilters} className="ml-2 text-xs font-semibold text-brand-600 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300">
              Clear all
            </button>
          )}
        </div>
      )}

      {/* Filters Panel */}
      <div className={`mt-8 transition-all duration-300 ${showFilters ? '' : 'hidden'}`}>
        <div className="card-elevated p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">Filters</h3>
            <button
              type="button"
              onClick={() => setShowFilters(false)}
              className="text-sm font-medium text-brand-600 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300"
            >
              <Filter className="h-4 w-4 inline mr-1" />
              Hide Filters
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, specialty, condition, or language..."
                className="input-field !pl-10"
                autoComplete="off"
              />
            </div>

            <div className="md:col-span-3">
              <label className="input-label">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="input-field"
                aria-label="Filter by department"
              >
                {departments.map((dep) => (
                  <option key={dep} value={dep}>
                    {dep === 'All' ? 'All Departments' : dep}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="input-label">Sort By</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="input-field"
                aria-label="Sort doctors"
              >
                <option value="rating">Highest Rated</option>
                <option value="experience">Most Experienced</option>
                <option value="fee-low">Lowest Fee</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'today', label: 'Available Today', icon: Calendar, active: onlyToday, toggle: () => setOnlyToday((v) => !v) },
                  { id: 'video', label: 'Video Telehealth', icon: Video, active: onlyVideo, toggle: () => setOnlyVideo((v) => !v) },
                  { id: 'favs', label: `Saved (${favoriteDoctorIds.length})`, icon: Heart, active: onlyFavs, toggle: () => setOnlyFavs((v) => !v) },
                ].map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.toggle}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                      chip.active
                        ? 'bg-brand-700 text-white shadow-sm dark:bg-brand-600'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-brand-600'
                    }`}
                  >
                    <chip.icon className="h-3.5 w-3.5" />
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {(!showFilters || activeFilters.length > 0) && (
        <button
          type="button"
          onClick={() => setShowFilters(true)}
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100 dark:border-brand-800 dark:bg-brand-950/40 dark:text-brand-300 dark:hover:bg-brand-950/60"
        >
          <Filter className="h-4 w-4" />
          Show Filters
        </button>
      )}

      {/* Results Count */}
      <div className="mt-4 flex items-center justify-between text-sm text-slate-500 dark:text-slate-400 animate-fade-in">
        <span>
          Showing <span className="font-semibold text-slate-900 dark:text-white">{filtered.length}</span> of{' '}
          <span className="font-semibold text-slate-900 dark:text-white">{DOCTORS.length}</span> specialists
        </span>
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-amber-500" />
          <span className="font-medium text-slate-700 dark:text-slate-300">4.9 avg rating</span>
          <ShieldCheck className="h-4 w-4 text-emerald-500 ml-2" />
          <span className="font-medium text-slate-700 dark:text-slate-300">All board-certified</span>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="card-elevated mt-10 p-12 text-center animate-scale-in">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800">
            <Users className="h-8 w-8 text-slate-400" />
          </div>
          <h2 className="mt-6 font-display text-lg font-bold text-slate-900 dark:text-white">No matching doctors found</h2>
          <p className="mt-1 text-sm text-slate-500">Try adjusting your filters or search terms.</p>
          <button type="button" onClick={clearAllFilters} className="btn-secondary mt-5">
            Clear all filters
          </button>
        </div>
      ) : (
        <>
          {/* Doctors Grid */}
          <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-2" role="list">
            {filtered.map((doc, index) => {
              const isFav = favoriteDoctorIds.includes(doc.id);
              return (
                <div
                  key={doc.id}
                  data-id={index}
                  className={`group card-elevated flex flex-col p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl ${isAnimated(index) ? 'animate-slide-up' : 'opacity-0'}`}
                  style={{ animationDelay: `${(index % 8) * 60}ms` }}
                  role="listitem"
                >
                  <div className="flex items-start justify-between">
                    <div className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-xl font-extrabold text-white shadow-md ${doc.avatarGradient}`}>
                      {doc.initials}
                      {doc.availableToday && (
                        <span
                          title="Available today"
                          className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-emerald-500 text-[10px] font-bold text-white dark:border-slate-900"
                        >
                          ✓
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleFavoriteDoctor(doc.id)}
                      className="rounded-xl p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-500 dark:hover:bg-rose-950/40 cursor-pointer"
                      aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
                    >
                      <Heart className={`h-4 w-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                    </button>
                  </div>

                  <div className="mt-4 flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                          {doc.name} <span className="text-xs font-medium text-slate-400">{doc.title}</span>
                        </h2>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 dark:text-brand-400">
                            <Stethoscope className="h-3.5 w-3.5" />
                            {doc.specialty}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium rounded-full bg-brand-50 px-2 py-0.5 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                            {doc.department}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-900 dark:text-white">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {doc.rating.toFixed(1)} ({doc.reviewCount})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Award className="h-3.5 w-3.5" />
                        {doc.experienceYears} yrs exp
                      </span>
                      {doc.supportsVideo && (
                        <span className="inline-flex items-center gap-1 text-brand-700 dark:text-brand-400">
                          <Video className="h-3.5 w-3.5" /> HD Video
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5" /> In-person
                      </span>
                    </div>

                    <p className="mt-3 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {doc.bio}
                    </p>

                    <div className="mt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <div className="flex items-center gap-4">
                        <div>
                          <p className="text-[11px] uppercase tracking-wider text-slate-400">Next available</p>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {doc.nextSlot} • {formatCurrency(doc.consultationFee)}
                          </p>
                        </div>
                        {doc.languages.length > 0 && (
                          <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <Languages className="h-3.5 w-3.5 text-brand-600" />
                            <span>{doc.languages.slice(0, 3).join(', ')}{doc.languages.length > 3 ? ` +${doc.languages.length - 3}` : ''}</span>
                          </div>
                        )}
                      </div>
                      <div className="flex gap-2 w-full sm:w-auto">
                        <button type="button" onClick={() => setActiveDoc(doc)} className="btn-secondary flex-1 sm:flex-none justify-center !px-4 !py-2 !text-xs">
                          View Profile
                        </button>
                        <Link to={`/appointments?doctor=${doc.id}`} className="btn-primary flex-1 sm:flex-none justify-center !px-4 !py-2 !text-xs">
                          <Calendar className="h-3.5 w-3.5" />
                          Book Now
                        </Link>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Profile Modal */}
      <Modal
        open={Boolean(activeDoc)}
        onClose={() => setActiveDoc(null)}
        title={activeDoc?.name}
        subtitle={activeDoc ? `${activeDoc.title} • ${activeDoc.specialty}` : undefined}
        maxWidth="lg"
      >
        {activeDoc && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <div className={`flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br text-2xl font-extrabold text-white ${activeDoc.avatarGradient}`}>
                {activeDoc.initials}
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  {activeDoc.rating.toFixed(1)} rating ({activeDoc.reviewCount} patient reviews)
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <MapPin className="h-3.5 w-3.5 text-brand-600" /> {activeDoc.hospital}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <GraduationCap className="h-3.5 w-3.5 text-brand-600" /> {activeDoc.education}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                  <Languages className="h-3.5 w-3.5 text-brand-600" /> {activeDoc.languages.join(', ')}
                </p>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{activeDoc.bio}</p>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Board Certifications</h4>
              <div className="mt-2 flex flex-wrap gap-2">
                {activeDoc.credentials.map((cred) => (
                  <span key={cred} className="badge-brand">{cred}</span>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Upcoming Time Slots</h4>
              <div className="mt-2 flex flex-wrap gap-2">
                {activeDoc.timeSlots.map((slot) => (
                  <Link
                    key={slot}
                    to={`/appointments?doctor=${activeDoc.id}`}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-brand-400 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {slot}
                  </Link>
                ))}
              </div>
            </div>

            <Link to={`/appointments?doctor=${activeDoc.id}`} className="btn-primary w-full">
              Book Consultation — {formatCurrency(activeDoc.consultationFee)}
            </Link>
          </div>
        )}
      </Modal>
    </div>
  );
}