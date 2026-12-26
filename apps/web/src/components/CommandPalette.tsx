import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ClipboardList,
  CornerDownLeft,
  Monitor,
  Receipt,
  Search,
  Settings,
  Siren,
  Stethoscope,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type { PatientDto } from '@vitalcare/shared';
import { opdApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

interface CommandItem {
  id: string;
  group: 'Actions' | 'Navigate' | 'Patients';
  label: string;
  subtitle?: string;
  icon: typeof Activity;
  danger?: boolean;
  onSelect: () => void;
}

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const searchSeqRef = useRef(0);
  const [query, setQuery] = useState('');
  const [patients, setPatients] = useState<PatientDto[]>([]);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setPatients([]);
      setActiveIndex(0);
      return;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !user) return;
    const q = query.trim();
    const seq = ++searchSeqRef.current;
    if (q.length < 2) {
      setPatients([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => {
      void opdApi.patients
        .search(q)
        .then((hits) => {
          if (searchSeqRef.current === seq) setPatients(hits.slice(0, 6));
        })
        .catch(() => {
          if (searchSeqRef.current === seq) setPatients([]);
        })
        .finally(() => {
          if (searchSeqRef.current === seq) setSearching(false);
        });
    }, 180);
    return () => clearTimeout(timer);
  }, [open, query, user]);

  const staticItems = useMemo<CommandItem[]>(() => {
    const go = (path: string) => () => {
      navigate(path);
      onClose();
    };
    const items: CommandItem[] = [
      {
        id: 'act-walkin',
        group: 'Actions',
        label: 'Issue Walk-In / Appointment Token',
        subtitle: 'Open live OPD Queue',
        icon: UserPlus,
        onSelect: go('/queue?new=1'),
      },
      {
        id: 'act-unk',
        group: 'Actions',
        label: 'Emergency Unknown Patient (UNK)',
        subtitle: 'Bypass phone lookup for ER arrival',
        icon: Siren,
        danger: true,
        onSelect: go('/patients?emergency=1'),
      },
      {
        id: 'nav-queue',
        group: 'Navigate',
        label: 'OPD Token Queue',
        subtitle: 'Daily queue, priority bumps, morning manifest',
        icon: ClipboardList,
        onSelect: go('/queue'),
      },
      {
        id: 'nav-patients',
        group: 'Navigate',
        label: 'Patient Registry',
        subtitle: 'UHID lookup, family phone grouping, allergies',
        icon: Users,
        onSelect: go('/patients'),
      },
      {
        id: 'nav-board',
        group: 'Navigate',
        label: 'Waiting-Room TV Display Board',
        subtitle: 'Privacy-safe live token board (zero PHI)',
        icon: Monitor,
        onSelect: go('/board'),
      },
    ];
    if (!user || user.role === 'DOCTOR' || user.role === 'ADMIN') {
      items.push({
        id: 'nav-doctor',
        group: 'Navigate',
        label: 'Doctor OPD Console',
        subtitle: 'Vitals, critical alerts, Sign & Lock Rx',
        icon: Stethoscope,
        onSelect: go('/doctor'),
      });
    }
    if (!user || user.role === 'RECEPTION' || user.role === 'ADMIN') {
      items.push({
        id: 'nav-billing',
        group: 'Navigate',
        label: 'Billing & Cash Counter',
        subtitle: 'Split Cash/UPI/Card, balance collection, EOD drawer',
        icon: Receipt,
        onSelect: go('/billing'),
      });
    }
    items.push(
      {
        id: 'nav-admin',
        group: 'Navigate',
        label: user?.role === 'ADMIN' ? 'Admin, Security & Audit Log' : 'My Security & Password',
        subtitle: 'TOTP MFA, password change, hospital settings',
        icon: Settings,
        onSelect: go('/admin'),
      },
      {
        id: 'nav-status',
        group: 'Navigate',
        label: 'Operations & System Status',
        subtitle: 'Live /health and /ready probes',
        icon: Activity,
        onSelect: go('/status'),
      },
    );
    return items;
  }, [navigate, onClose, user]);

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const filteredStatic = q
      ? staticItems.filter(
          (i) => i.label.toLowerCase().includes(q) || (i.subtitle ?? '').toLowerCase().includes(q),
        )
      : staticItems;
    const patientItems: CommandItem[] = patients.map((p) => ({
      id: `pt-${p.id}`,
      group: 'Patients',
      label: p.fullName,
      subtitle: `${p.uhid} • ${p.approxAgeYears ?? '—'}y/${p.sex[0]}${p.phone ? ` • ${p.phone}` : ''}`,
      icon: Users,
      onSelect: () => {
        navigate(`/patients?id=${p.id}`);
        onClose();
      },
    }));
    return [...patientItems, ...filteredStatic];
  }, [patients, query, staticItems, navigate, onClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [items.length, query]);

  useEffect(() => {
    if (!open) return;
    itemRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (!open) return null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((idx) => (items.length ? (idx + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((idx) => (items.length ? (idx - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      items[activeIndex].onSelect();
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center bg-[#0a1a18]/55 px-4 pt-[12vh] backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[#cfc9bc] bg-[#fdfcf9] shadow-2xl"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2.5 border-b border-[#e5dfd3] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#0f5c52]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type patient name, UHID, +91 phone, or jump to a desk…"
            className="w-full bg-transparent text-sm text-[#17201e] placeholder:text-[#868f8b] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[#58635f] hover:bg-[#eee9de]"
            aria-label="Close command palette"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2" role="listbox" aria-label="Command results">
          {searching && (
            <p className="px-3 py-2 text-xs text-[#58635f]">Searching patient registry…</p>
          )}
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-[#58635f]">
              No matching patients or commands for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            items.map((item, idx) => {
              const Icon = item.icon;
              const prevGroup = idx > 0 ? items[idx - 1]?.group : null;
              const active = idx === activeIndex;
              return (
                <div key={item.id}>
                  {item.group !== prevGroup && (
                    <p className="px-3 pb-1 pt-2 text-[10px] font-bold uppercase tracking-wider text-[#6e7975]">
                      {item.group}
                    </p>
                  )}
                  <button
                    ref={(el) => {
                      itemRefs.current[idx] = el;
                    }}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.onSelect}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                      active
                        ? item.danger
                          ? 'bg-[#fef0ee] text-[#912018]'
                          : 'bg-[#eaf3f0] text-[#0f2a26]'
                        : item.danger
                          ? 'text-[#b42318]'
                          : 'text-[#24302c]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 opacity-80" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{item.label}</p>
                        {item.subtitle && (
                          <p className="truncate text-[11px] opacity-75">{item.subtitle}</p>
                        )}
                      </div>
                    </div>
                    {active && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 opacity-70" />}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[#e5dfd3] bg-[#f5f2ec] px-4 py-2 text-[10px] text-[#58635f]">
          <div className="flex items-center gap-3">
            <span><kbd className="op-kbd">↑↓</kbd> Navigate</span>
            <span><kbd className="op-kbd">Enter</kbd> Open</span>
            <span><kbd className="op-kbd">Esc</kbd> Close</span>
          </div>
          <span className="font-medium">VitalCare Command</span>
        </div>
      </div>
    </div>
  );
}
