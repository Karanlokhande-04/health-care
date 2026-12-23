import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck, UserX } from 'lucide-react';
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
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // MFA Setup
  const [mfaSecret, setMfaSecret] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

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
        setLogs(await opdApi.auditLogs.list({ limit: 50 }));
      }
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Failed to load admin data' });
    }
  }, [isAdmin]);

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
      // API returns { ...staff, temporaryPassword? } when auto-generated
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
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'MFA setup failed' });
    }
  };

  const handleEnableMfa = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await opdApi.auth.enableMfa(mfaCode.trim());
      setMfaSecret(null);
      setMfaCode('');
      setFeedback({ type: 'ok', text: 'TOTP MFA enabled on your account.' });
      await refreshSession();
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof ApiError ? err.message : 'Invalid code' });
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-bold text-slate-900">Admin, Security & Audit Log</h1>
        <p className="text-xs text-slate-500">Hospital profile, staff RBAC, TOTP MFA, and immutable audit trail</p>
      </div>

      {feedback && (
        <div className={`rounded border px-3 py-2 text-xs font-medium ${feedback.type === 'ok' ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-rose-300 bg-rose-50 text-rose-900'}`}>
          {feedback.text}
        </div>
      )}

      {tempPassword && (
        <div role="alert" className="rounded border border-amber-400 bg-amber-50 p-3 text-xs text-amber-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-bold">Temporary Password — Shown once only</p>
              <p className="text-[11px] text-amber-800">Share securely with staff now. It is never stored in browser storage and cannot be retrieved again.</p>
            </div>
            <div className="flex items-center gap-2">
              <code className="rounded border border-amber-300 bg-white px-2.5 py-1 font-mono text-xs font-bold select-all">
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

      {/* Personal TOTP MFA */}
      <div className="op-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className={`h-4 w-4 ${user?.mfaEnabled ? 'text-emerald-700' : 'text-amber-700'}`} />
            <span className="text-sm font-bold text-slate-900">
              Your Two-Factor Authentication (TOTP MFA): {user?.mfaEnabled ? 'ENABLED' : 'NOT ENABLED'}
            </span>
          </div>
          {!user?.mfaEnabled && !mfaSecret && (
            <button type="button" onClick={() => void handleSetupMfa()} className="op-btn-primary !py-1.5 !text-xs">
              Enable TOTP MFA
            </button>
          )}
        </div>
        {mfaSecret && (
          <form onSubmit={handleEnableMfa} className="mt-3 flex flex-wrap items-center gap-2 rounded border border-slate-200 bg-slate-50 p-3 text-xs">
            <span>Add key to Google/Microsoft Authenticator: <code className="font-bold">{mfaSecret}</code></span>
            <input type="text" required pattern="\d{6}" maxLength={6} value={mfaCode} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))} placeholder="6-digit code" className="op-input !w-32 tabular-nums" />
            <button type="submit" className="op-btn-primary !py-1.5 !text-xs">Verify & Lock</button>
          </form>
        )}

        <form onSubmit={handleChangeOwnPassword} className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 text-xs">
          <span className="font-semibold text-slate-700">Change My Password:</span>
          <input type="password" required value={curPw} onChange={(e) => setCurPw(e.target.value)} placeholder="Current password" className="op-input !w-40" />
          <input type="password" required minLength={8} value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="New password (8+ chars)" className="op-input !w-44" />
          <button type="submit" className="op-btn-secondary !py-1.5 !text-xs">Update Password</button>
        </form>
      </div>

      {isAdmin && settings && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form onSubmit={handleSaveSettings} className="op-card p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-slate-900">Hospital Settings</h2>
            <input type="text" value={settings.name} onChange={(e) => setSettings({ ...settings, name: e.target.value })} className="op-input" placeholder="Hospital Name" />
            <input type="text" value={settings.address ?? ''} onChange={(e) => setSettings({ ...settings, address: e.target.value })} className="op-input" placeholder="Address" />
            <div className="grid grid-cols-2 gap-2">
              <input type="text" value={settings.phone ?? ''} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} className="op-input" placeholder="Clinic Phone" />
              <input type="text" value={settings.erHotline} onChange={(e) => setSettings({ ...settings, erHotline: e.target.value })} className="op-input" placeholder="ER Hotline (108)" />
            </div>
            <p className="text-[11px] text-slate-500">Departments: {departments.map((d) => d.name).join(', ') || 'None'}</p>
            <button type="submit" className="op-btn-primary">Save Settings</button>
          </form>

          <form onSubmit={handleCreateStaff} className="op-card p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-slate-900">Add Staff Account</h2>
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
              <input type="password" value={sPass} onChange={(e) => setSPass(e.target.value)} placeholder="Password (optional, auto-generated if blank)" className="op-input" />
              <input type="number" min={0} value={sDisc} onChange={(e) => setSDisc(e.target.value)} placeholder="Max Disc ₹" className="op-input tabular-nums" />
            </div>
            {sRole === 'DOCTOR' && (
              <input type="text" required value={sNmc} onChange={(e) => setSNmc(e.target.value)} placeholder="NMC / State Medical Council Reg. No." className="op-input" />
            )}
            <button type="submit" className="op-btn-primary">Create Account</button>
          </form>
        </div>
      )}

      {/* Staff List */}
      <div className="op-card overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">NMC Reg.</th>
              <th className="px-3 py-2">Max Disc</th>
              <th className="px-3 py-2">MFA</th>
              <th className="px-3 py-2">Status</th>
              {isAdmin && <th className="px-3 py-2 text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="px-3 py-2 font-semibold">{s.fullName}<div className="text-[11px] font-normal text-slate-500">{s.email}</div></td>
                <td className="px-3 py-2 font-medium">{s.role}</td>
                <td className="px-3 py-2 tabular-nums">{s.nmcRegNumber ?? '—'}</td>
                <td className="px-3 py-2 tabular-nums">{s.role === 'ADMIN' ? '∞' : formatInr(s.maxDiscountInr)}</td>
                <td className="px-3 py-2">{s.mfaEnabled ? 'ON' : 'OFF'}</td>
                <td className="px-3 py-2">{s.isActive ? <span className="text-emerald-700 font-bold">ACTIVE</span> : <span className="text-slate-400">DISABLED</span>}</td>
                {isAdmin && (
                  <td className="px-3 py-2 text-right">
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
          <div className="border-b border-slate-200 px-3 py-2.5">
            <h2 className="text-sm font-bold text-slate-900">Immutable Audit Log (Latest {logs.length})</h2>
          </div>
          <table className="w-full text-left text-[11px]">
            <thead className="border-b border-slate-200 bg-slate-50 uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Time (IST)</th>
                <th className="px-3 py-2">Actor</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Entity</th>
                <th className="px-3 py-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="px-3 py-2 whitespace-nowrap text-slate-500">{formatIstDateTime(l.createdAt)}</td>
                  <td className="px-3 py-2 font-medium">{l.actorName ?? 'System'}</td>
                  <td className="px-3 py-2 font-bold text-slate-800">{l.action}</td>
                  <td className="px-3 py-2 text-slate-600">{l.entityType}</td>
                  <td className="px-3 py-2 max-w-xs truncate font-mono text-[10px] text-slate-500">
                    {l.newValues ? JSON.stringify(l.newValues) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
