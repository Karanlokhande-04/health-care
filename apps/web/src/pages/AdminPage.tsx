import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AlertTriangle, Copy, Plus, RefreshCw, ShieldCheck, UserX } from 'lucide-react';
import {
  formatInr,
  formatIstDateTime,
  type AuditLogDto,
  type DepartmentDto,
  type HospitalSettingsDto,
  type Role,
  type StaffDto,
} from '@vitalcare/shared';
import { ApiError, opdApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

export function AdminPage() {
  const { user, refreshSession } = useAuth();
  const [settings, setSettings] = useState<HospitalSettingsDto | null>(null);
  const [staff, setStaff] = useState<StaffDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [auditActionFilter, setAuditActionFilter] = useState('');
  const [auditEntityFilter, setAuditEntityFilter] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // MFA Setup
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaUri, setMfaUri] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  // New Department
  const [deptCode, setDeptCode] = useState('');
  const [deptName, setDeptName] = useState('');

  // New Staff
  const [sName, setSName] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sRole, setSRole] = useState<Role>('DOCTOR');
  const [sPass, setSPass] = useState('');
  const [sNmc, setSNmc] = useState('');
  const [sDisc, setSDisc] = useState('100');
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [copiedTempPw, setCopiedTempPw] = useState(false);

  // Change own password
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');

  const isAdmin = user?.role === 'ADMIN';
  const needsMfaWarning = (user?.role === 'ADMIN' || user?.role === 'DOCTOR') && !user.mfaEnabled;

  const loadAuditLogs = useCallback(async () => {
    if (!isAdmin) return;
    try {
      setLogs(
        await opdApi.auditLogs.list({
          limit: 100,
          ...(auditActionFilter.trim() ? { action: auditActionFilter.trim() } : {}),
          ...(auditEntityFilter ? { entityType: auditEntityFilter } : {}),
        }),
      );
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to load audit logs' });
    }
  }, [isAdmin, auditActionFilter, auditEntityFilter]);

  const loadAll = useCallback(async () => {
    try {
      const [st, sf, dp] = await Promise.all([
        opdApi.settings.get(),
        opdApi.staff.list(),
        opdApi.departments.list(),
      ]);
      setSettings(st);
      setStaff(sf);
      setDepartments(dp);
      if (isAdmin) {
        await loadAuditLogs();
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to load admin data' });
    }
  }, [isAdmin, loadAuditLogs]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      const updated = await opdApi.settings.update({
        name: settings.name,
        address: settings.address,
        phone: settings.phone,
        erHotline: settings.erHotline,
      });
      setSettings(updated);
      setFeedback({ type: 'ok', text: 'Hospital settings updated & audited.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Save failed' });
    }
  };

  const handleCreateDepartment = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const created = await opdApi.departments.create({
        code: deptCode.trim().toUpperCase(),
        name: deptName.trim(),
      });
      setDeptCode('');
      setDeptName('');
      setFeedback({ type: 'ok', text: `Department ${created.name} (${created.code}) added.` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Department failed' });
    }
  };

  const handleCreateStaff = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await opdApi.staff.create({
        fullName: sName.trim(),
        email: sEmail.trim(),
        role: sRole,
        password: sPass || undefined,
        maxDiscountInr: Number(sDisc || 0),
        ...(sRole === 'DOCTOR' ? { nmcRegNumber: sNmc.trim() } : {}),
        consultationFeeInr: 500,
        followUpFreeDays: 7,
        slotDurationMinutes: 15,
      });
      const temp = (res as StaffDto & { temporaryPassword?: string }).temporaryPassword;
      if (temp) {
        setTempPassword(temp);
        setCopiedTempPw(false);
      }
      setSName('');
      setSEmail('');
      setSPass('');
      setSNmc('');
      setFeedback({ type: 'ok', text: temp ? 'Staff account created. Temporary password shown once.' : 'Staff account created.' });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Create staff failed' });
    }
  };

  const handleDeactivate = async (id: string, name: string) => {
    try {
      await opdApi.staff.deactivate(id);
      setFeedback({ type: 'ok', text: `${name} deactivated; active sessions immediately revoked.` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Deactivate failed' });
    }
  };

  const handleResetStaffPassword = async (id: string, name: string) => {
    try {
      const res = await opdApi.staff.resetPassword(id);
      setTempPassword(res.temporaryPassword);
      setCopiedTempPw(false);
      setFeedback({ type: 'ok', text: `Password reset for ${name}; all existing sessions revoked.` });
      await loadAll();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Reset password failed' });
    }
  };

  const handleChangeOwnPassword = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await opdApi.auth.changePassword(curPw, newPw);
      setCurPw('');
      setNewPw('');
      setFeedback({ type: 'ok', text: 'Your password was updated and all other sessions were revoked.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? `[${err.code}] ${err.message}` : 'Password change failed' });
    }
  };

  const handleSetupMfa = async () => {
    try {
      const res = await opdApi.auth.setupMfa();
      setMfaSecret(res.secret);
      setMfaUri(res.otpauthUri);
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'MFA setup failed' });
    }
  };

  const handleEnableMfa = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await opdApi.auth.enableMfa(mfaCode.trim());
      setMfaSecret(null);
      setMfaUri(null);
      setMfaCode('');
      setFeedback({ type: 'ok', text: 'TOTP MFA enabled on your account.' });
      await refreshSession();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Invalid code' });
    }
  };

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ type: 'ok', text: `${label} copied to clipboard.` });
    } catch {
      setFeedback({ type: 'err', text: `Auto-copy blocked — select and copy ${label} manually.` });
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-extrabold tracking-tight text-[#17201e]">
          {isAdmin ? 'Admin, Security & Audit Log' : 'My Security & Account'}
        </h1>
        <p className="text-xs text-[#58635f]">Hospital profile, departments, staff RBAC, TOTP MFA, and immutable audit trail</p>
      </div>

      {needsMfaWarning && !mfaSecret && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#ecc88e] bg-[#fdf4e3] px-3.5 py-2.5 text-xs text-[#92400e]">
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>Pilot Requirement:</strong> TOTP Two-Factor Authentication is strongly required on every <strong>{user?.role}</strong> account before live patient use.
            </span>
          </div>
          <button type="button" onClick={() => void handleSetupMfa()} className="op-btn-primary !py-1 !text-xs">
            Set Up Now
          </button>
        </div>
      )}

      {feedback && (
        <div className={`rounded-md border px-3 py-2 text-xs font-medium ${feedback.type === 'ok' ? 'border-[#a9d5c4] bg-[#eaf6f0] text-[#0d5440]' : 'border-[#f2b8b5] bg-[#fef0ee] text-[#912018]'}`}>
          {feedback.text}
        </div>
      )}

      {tempPassword && (
        <div role="alert" className="rounded-md border border-[#d97706] bg-[#fdf4e3] p-3 text-xs text-[#78350f]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-bold">Temporary Password — Shown once only</p>
              <p className="text-[11px] opacity-85">Share securely with staff now. It is never stored in browser storage and cannot be retrieved again.</p>
            </div>
            <div className="flex items-center gap-2">
              <code className="rounded border border-[#ecc88e] bg-white px-2.5 py-1 font-mono text-xs font-bold select-all">
                {tempPassword}
              </code>
              <button
                type="button"
                onClick={() => {
                  void (async () => {
                    try {
                      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
                      await navigator.clipboard.writeText(tempPassword);
                      setCopiedTempPw(true);
                    } catch {
                      setCopiedTempPw(false);
                      setFeedback({ type: 'err', text: 'Auto-copy blocked by browser — select and copy the password manually.' });
                    }
                  })();
                }}
                className="op-btn-primary !py-1 !text-xs"
              >
                {copiedTempPw ? 'Copied!' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTempPassword(null);
                  setCopiedTempPw(false);
                }}
                className="op-btn-secondary !py-1 !text-xs"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Personal TOTP MFA & Password */}
      <div className="op-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className={`h-4 w-4 ${user?.mfaEnabled ? 'text-[#0d5440]' : 'text-[#b45309]'}`} />
            <span className="text-sm font-bold text-[#17201e]">
              Your Two-Factor Authentication (TOTP MFA):{' '}
              <span className={user?.mfaEnabled ? 'text-[#0d5440]' : 'text-[#b45309]'}>
                {user?.mfaEnabled ? 'ENABLED' : 'NOT ENABLED'}
              </span>
            </span>
          </div>
          {!user?.mfaEnabled && !mfaSecret && (
            <button type="button" onClick={() => void handleSetupMfa()} className="op-btn-primary !py-1.5 !text-xs">
              Enable TOTP MFA
            </button>
          )}
        </div>
        {mfaSecret && (
          <form onSubmit={handleEnableMfa} className="mt-3 space-y-2 rounded-md border border-[#ded9ce] bg-[#faf8f4] p-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span>Add secret key to Google / Microsoft Authenticator:</span>
              <code className="rounded border border-[#cfc9bc] bg-white px-2 py-0.5 font-mono font-bold tracking-wider select-all">
                {mfaSecret.replace(/(.{4})/g, '$1 ').trim()}
              </code>
              <button type="button" onClick={() => void copyText(mfaSecret, 'MFA key')} className="op-btn-secondary !py-0.5 !px-2 !text-[11px]">
                <Copy className="h-3 w-3" /> Key
              </button>
              {mfaUri && (
                <button type="button" onClick={() => void copyText(mfaUri, 'otpauth URI')} className="op-btn-secondary !py-0.5 !px-2 !text-[11px]">
                  <Copy className="h-3 w-3" /> URI
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input type="text" required pattern="\d{6}" maxLength={6} value={mfaCode} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))} placeholder="6-digit code" className="op-input !w-36 text-center font-mono tabular-nums tracking-widest" />
              <button type="submit" className="op-btn-primary !py-1.5 !text-xs">Verify &amp; Lock</button>
            </div>
          </form>
        )}

        <form onSubmit={handleChangeOwnPassword} className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#e5dfd3] pt-3 text-xs">
          <span className="font-semibold text-[#24302c]">Change My Password:</span>
          <input type="password" required value={curPw} onChange={(e) => setCurPw(e.target.value)} placeholder="Current password" className="op-input !w-44" />
          <input type="password" required minLength={8} value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="New password (8+ chars)" className="op-input !w-48" />
          <button type="submit" className="op-btn-secondary !py-1.5 !text-xs">Update Password</button>
        </form>
      </div>

      {isAdmin && settings && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-4">
            <form onSubmit={handleSaveSettings} className="op-card p-4 space-y-2.5">
              <h2 className="text-sm font-bold text-[#17201e]">Hospital Settings</h2>
              <input type="text" value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} className="op-input" placeholder="Hospital Name" />
              <input type="text" value={settings.address ?? ''} onChange={(e) => setSettings({ ...settings, address: e.target.value })} className="op-input" placeholder="Address" />
              <div className="grid grid-cols-2 gap-2">
                <input type="text" value={settings.phone ?? ''} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} className="op-input" placeholder="Clinic Phone" />
                <input type="text" value={settings.erHotline} onChange={(e) => setSettings({ ...settings, erHotline: e.target.value })} className="op-input" placeholder="ER Hotline (108)" />
              </div>
              <button type="submit" className="op-btn-primary">Save Settings</button>
            </form>

            <form onSubmit={handleCreateDepartment} className="op-card p-4 space-y-2.5">
              <h2 className="text-sm font-bold text-[#17201e]">Departments ({departments.length})</h2>
              <div className="flex flex-wrap gap-1.5">
                {departments.map((d) => (
                  <span key={d.id} className="op-badge-teal">
                    <span className="font-mono">{d.code}</span> {d.name}
                  </span>
                ))}
              </div>
              <div className="flex gap-2">
                <input type="text" required maxLength={12} value={deptCode} onChange={(e) => setDeptCode(e.target.value)} placeholder="Code (ORTHO)" className="op-input !w-36 font-mono uppercase" />
                <input type="text" required value={deptName} onChange={(e) => setDeptName(e.target.value)} placeholder="Department name" className="op-input flex-1" />
                <button type="submit" className="op-btn-secondary shrink-0">
                  <Plus className="h-3.5 w-3.5" /> Add
                </button>
              </div>
            </form>
          </div>

          <form onSubmit={handleCreateStaff} className="op-card p-4 space-y-2.5 h-fit">
            <h2 className="text-sm font-bold text-[#17201e]">Add Staff Account</h2>
            <div className="grid grid-cols-2 gap-2">
              <input type="text" required value={sName} onChange={(e) => setSName(e.target.value)} placeholder="Full Name" className="op-input" />
              <input type="email" required value={sEmail} onChange={(e) => setSEmail(e.target.value)} placeholder="email@hospital.local" className="op-input" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select value={sRole} onChange={(e) => setSRole(e.target.value as Role)} className="op-input">
                <option value="DOCTOR">DOCTOR</option>
                <option value="RECEPTION">RECEPTION</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <input type="password" value={sPass} onChange={(e) => setSPass(e.target.value)} placeholder="Password (optional)" className="op-input" />
              <input type="number" min={0} value={sDisc} onChange={(e) => setSDisc(e.target.value)} placeholder="Max Disc ₹" className="op-input tabular-nums" />
            </div>
            {sRole === 'DOCTOR' && (
              <input type="text" required value={sNmc} onChange={(e) => setSNmc(e.target.value)} placeholder="NMC / State Medical Council Reg. No." className="op-input" />
            )}
            <p className="text-[11px] text-[#58635f]">Leave password blank to generate a strong one-time temporary password shown once.</p>
            <button type="submit" className="op-btn-primary">Create Account</button>
          </form>
        </div>
      )}

      {/* Staff List */}
      <div className="op-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#e5dfd3] bg-[#faf8f4] text-[10px] font-bold uppercase tracking-wider text-[#58635f]">
            <tr>
              <th className="px-3 py-2.5">Name</th>
              <th className="px-3 py-2.5">Role</th>
              <th className="px-3 py-2.5">NMC Reg.</th>
              <th className="px-3 py-2.5">Max Disc</th>
              <th className="px-3 py-2.5">MFA</th>
              <th className="px-3 py-2.5">Status</th>
              {isAdmin && <th className="px-3 py-2.5 text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eee9de]">
            {staff.map((s) => (
              <tr key={s.id} className="hover:bg-[#faf8f4]">
                <td className="px-3 py-2.5 font-semibold">{s.fullName}<div className="text-[11px] font-normal text-[#58635f]">{s.email}</div></td>
                <td className="px-3 py-2.5 font-medium">{s.role}</td>
                <td className="px-3 py-2.5 tabular-nums">{s.nmcRegNumber ?? '—'}</td>
                <td className="px-3 py-2.5 tabular-nums">{s.role === 'ADMIN' ? '∞' : formatInr(s.maxDiscountInr)}</td>
                <td className="px-3 py-2.5">
                  <span className={s.mfaEnabled ? 'op-badge-emerald' : 'op-badge-amber'}>
                    {s.mfaEnabled ? 'ON' : 'OFF'}
                  </span>
                </td>
                <td className="px-3 py-2.5">{s.isActive ? <span className="text-[#0d5440] font-bold">ACTIVE</span> : <span className="text-[#868f8b]">DISABLED</span>}</td>
                {isAdmin && (
                  <td className="px-3 py-2.5 text-right">
                    {s.isActive && s.id !== user?.id && (
                      <div className="inline-flex gap-1">
                        <button type="button" onClick={() => void handleResetStaffPassword(s.id, s.fullName)} className="op-btn-secondary !px-2 !py-1 !text-[11px]">
                          Reset PW
                        </button>
                        <button type="button" onClick={() => void handleDeactivate(s.id, s.fullName)} className="op-btn-danger !px-2 !py-1 !text-[11px]">
                          <UserX className="h-3 w-3" /> Deactivate
                        </button>
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Immutable Audit Log Viewer */}
      {isAdmin && (
        <div className="op-card overflow-x-auto">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5dfd3] px-3 py-2.5">
            <h2 className="text-sm font-bold text-[#17201e]">Immutable Audit Log (Latest {logs.length})</h2>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                placeholder="Filter action (e.g. INVOICE_VOID)"
                className="op-input !w-52 !py-1 !text-xs font-mono"
              />
              <select value={auditEntityFilter} onChange={(e) => setAuditEntityFilter(e.target.value)} className="op-input !w-auto !py-1 !text-xs">
                <option value="">All Entities</option>
                <option value="patient">patient</option>
                <option value="appointment">appointment</option>
                <option value="encounter">encounter</option>
                <option value="invoice">invoice</option>
                <option value="staff">staff</option>
                <option value="hospital_settings">hospital_settings</option>
              </select>
              <button type="button" onClick={() => void loadAuditLogs()} className="op-btn-secondary !py-1 !px-2.5 !text-xs">
                <RefreshCw className="h-3 w-3" /> Apply
              </button>
            </div>
          </div>
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-[#e5dfd3] bg-[#faf8f4] uppercase tracking-wider text-[#58635f]">
              <tr>
                <th className="px-3 py-2">Time (IST)</th>
                <th className="px-3 py-2">Actor</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Entity</th>
                <th className="px-3 py-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#eee9de] tabular-nums">
              {logs.length === 0 ? (
                <tr><td colSpan={5} className="px-3 py-6 text-center font-sans text-[#58635f]">No matching audit entries.</td></tr>
              ) : (
                logs.map((l) => (
                  <tr key={l.id} className="hover:bg-[#faf8f4]">
                    <td className="px-3 py-2 whitespace-nowrap text-[#58635f]">{formatIstDateTime(l.createdAt)}</td>
                    <td className="px-3 py-2 font-sans font-medium">{l.actorName ?? 'System'}</td>
                    <td className="px-3 py-2">
                      <span className={l.action.includes('VOID') || l.action.includes('DEACTIVATE') || l.action.includes('REFUND') ? 'op-badge-rose !text-[10px]' : l.action.includes('SIGN') || l.action.includes('MFA') ? 'op-badge-emerald !text-[10px]' : 'op-badge-slate !text-[10px]'}>
                        {l.action}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-[#58635f]">{l.entityType}</td>
                    <td className="px-3 py-2 max-w-xs truncate font-mono text-[10px] text-[#58635f]" title={l.newValues ? JSON.stringify(l.newValues) : ''}>
                      {l.newValues ? JSON.stringify(l.newValues) : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
