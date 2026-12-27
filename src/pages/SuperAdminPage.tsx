import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  Plus,
  Save,
  Settings,
  ShieldAlert,
  Sliders,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../lib/api';
import type {
  AuditLog,
  Department,
  Hospital,
  HospitalSettings,
  RedFlagRule,
  SymptomSpecialtyMapping,
} from '../types';

interface SuperAdminOverview {
  analytics: {
    totalHospitals: number;
    approvedHospitals: number;
    totalPatients: number;
    totalDoctors: number;
    totalAppointments: number;
    totalAssessments: number;
    emergencyTriggered: number;
    totalAmbulanceRequests: number;
    categoryBreakdown: Array<{ name: string; count: number }>;
  };
  hospitals: Hospital[];
  departments: Department[];
  mappings: SymptomSpecialtyMapping[];
  redFlagRules: RedFlagRule[];
  settings: HospitalSettings;
  auditLogs: AuditLog[];
}

type SuperAdminTab = 'hospitals' | 'mappings' | 'red_flags' | 'settings' | 'analytics';

const CATEGORY_LABELS: Record<string, string> = {
  head_neuro: 'Head & Neuro',
  heart_chest: 'Heart & Chest',
  stomach_digestive: 'Digestive',
  skin_hair: 'Skin & Hair',
  general_respiratory: 'General & Resp.',
};

export default function SuperAdminPage() {
  const { user, loading: authLoading } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<SuperAdminTab>('hospitals');
  const [data, setData] = useState<SuperAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Onboard Hospital form state
  const [showAddHospital, setShowAddHospital] = useState(false);
  const [newHosp, setNewHosp] = useState({
    name: '',
    address: '',
    city: '',
    state: '',
    phone: '',
    emergencyPhone: '',
    latitude: '12.9716',
    longitude: '77.5946',
  });
  const [submittingHosp, setSubmittingHosp] = useState(false);

  // Local editable drafts for mappings, red flags, and settings
  const [mappingDrafts, setMappingDrafts] = useState<
    Record<string, { weight: number; rationaleTemplate: string }>
  >({});
  const [redFlagDrafts, setRedFlagDrafts] = useState<
    Record<string, { isActive: boolean; severity: 'critical' | 'urgent'; warningMessage: string }>
  >({});
  const [settingsDraft, setSettingsDraft] = useState<HospitalSettings | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<SuperAdminOverview>('/api/super-admin/overview');
      setData(res);
      const mDrafts: Record<string, { weight: number; rationaleTemplate: string }> = {};
      for (const m of res.mappings) {
        mDrafts[m.id] = { weight: m.weight, rationaleTemplate: m.rationaleTemplate };
      }
      setMappingDrafts(mDrafts);

      const rfDrafts: Record<
        string,
        { isActive: boolean; severity: 'critical' | 'urgent'; warningMessage: string }
      > = {};
      for (const rf of res.redFlagRules) {
        rfDrafts[rf.id] = {
          isActive: rf.isActive,
          severity: rf.severity,
          warningMessage: rf.warningMessage,
        };
      }
      setRedFlagDrafts(rfDrafts);
      setSettingsDraft(res.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load platform overview.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user?.role === 'super_admin') {
      void loadOverview();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [authLoading, user, loadOverview]);

  async function handleHospitalApproval(hospitalId: string, approvalStatus: 'approved' | 'suspended' | 'pending') {
    setSavingId(hospitalId);
    try {
      await apiFetch(`/api/super-admin/hospitals/${hospitalId}/approval`, {
        method: 'PATCH',
        body: JSON.stringify({ approvalStatus }),
      });
      showToast(`Hospital status updated to ${approvalStatus}.`, 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update approval status.', 'error');
    } finally {
      setSavingId(null);
    }
  }

  async function handleOnboardHospital(e: FormEvent) {
    e.preventDefault();
    setSubmittingHosp(true);
    try {
      await apiFetch('/api/super-admin/hospitals', {
        method: 'POST',
        body: JSON.stringify({
          name: newHosp.name,
          address: newHosp.address,
          city: newHosp.city,
          state: newHosp.state,
          phone: newHosp.phone,
          emergencyPhone: newHosp.emergencyPhone || newHosp.phone,
          latitude: Number(newHosp.latitude) || 12.9716,
          longitude: Number(newHosp.longitude) || 77.5946,
        }),
      });
      showToast('Partner hospital onboarded and approved.', 'success');
      setNewHosp({
        name: '',
        address: '',
        city: '',
        state: '',
        phone: '',
        emergencyPhone: '',
        latitude: '12.9716',
        longitude: '77.5946',
      });
      setShowAddHospital(false);
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not onboard hospital.', 'error');
    } finally {
      setSubmittingHosp(false);
    }
  }

  async function handleSaveMapping(id: string) {
    const draft = mappingDrafts[id];
    if (!draft) return;
    setSavingId(id);
    try {
      await apiFetch(`/api/super-admin/mappings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          weight: Number(draft.weight),
          rationaleTemplate: draft.rationaleTemplate,
        }),
      });
      showToast('Symptom-to-specialty weight saved.', 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save mapping.', 'error');
    } finally {
      setSavingId(null);
    }
  }

  async function handleSaveRedFlag(id: string) {
    const draft = redFlagDrafts[id];
    if (!draft) return;
    setSavingId(id);
    try {
      await apiFetch(`/api/super-admin/red-flags/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(draft),
      });
      showToast('Emergency red-flag rule updated.', 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update red-flag rule.', 'error');
    } finally {
      setSavingId(null);
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!settingsDraft) return;
    setSavingId('settings');
    try {
      await apiFetch('/api/super-admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          emergencyHelpline: settingsDraft.emergencyHelpline,
          cancellationWindowHours: Number(settingsDraft.cancellationWindowHours),
          bookingPolicyText: settingsDraft.bookingPolicyText,
          supportEmail: settingsDraft.supportEmail,
          supportPhone: settingsDraft.supportPhone,
        }),
      });
      showToast('Global platform settings saved.', 'success');
      await loadOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save settings.', 'error');
    } finally {
      setSavingId(null);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="animate-pulse space-y-6">
          <div className="h-8 w-64 bg-slate-200 rounded" />
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-24 bg-slate-200 rounded-xl" />
            ))}
          </div>
          <div className="h-80 bg-slate-200 rounded-xl" />
        </div>
      </div>
    );
  }

  if (!user || user.role !== 'super_admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
          <ShieldAlert className="w-10 h-10 text-[#1769AA] mx-auto mb-3" />
          <h1 className="text-xl font-bold text-[#172B4D]">Super Admin Access Required</h1>
          <p className="mt-2 text-sm text-slate-600">
            Sign in with a platform administrator account to manage hospital onboarding, triage weights,
            emergency red-flag rules, and audit logs.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <Link
              to="/auth"
              className="px-5 py-2.5 rounded-lg bg-[#1769AA] text-white text-sm font-semibold hover:bg-[#12558C] transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/"
              className="px-5 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
            >
              Return Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-6">
          <p className="font-semibold">Unable to load Super Admin dashboard</p>
          <p className="text-sm mt-1">{error ?? 'Unexpected server error.'}</p>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="mt-4 px-4 py-2 rounded-lg bg-[#1769AA] text-white text-sm font-semibold"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const chartData = data.analytics.categoryBreakdown.map((item) => ({
    name: CATEGORY_LABELS[item.name] ?? item.name,
    count: item.count,
  }));

  const tabs: Array<{ id: SuperAdminTab; label: string; icon: typeof Building2 }> = [
    { id: 'hospitals', label: 'Hospitals & Onboarding', icon: Building2 },
    { id: 'mappings', label: 'Symptom → Specialty', icon: Sliders },
    { id: 'red_flags', label: 'Emergency Red-Flags', icon: AlertTriangle },
    { id: 'settings', label: 'Global Settings', icon: Settings },
    { id: 'analytics', label: 'Analytics & Audit Logs', icon: ClipboardList },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#1769AA]">
            Platform Governance
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172B4D] mt-1">
            Super Admin Control Center
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Manage hospital network approvals, transparent symptom routing weights, red-flag escalation rules, and audit trails.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setTab('hospitals');
              setShowAddHospital((v) => !v);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#1769AA] text-white text-sm font-semibold hover:bg-[#12558C] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Onboard Hospital
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          {
            label: 'Approved Hospitals',
            value: `${data.analytics.approvedHospitals}/${data.analytics.totalHospitals}`,
          },
          { label: 'Active Doctors', value: String(data.analytics.totalDoctors) },
          { label: 'Registered Patients', value: String(data.analytics.totalPatients) },
          { label: 'Appointments', value: String(data.analytics.totalAppointments) },
          { label: 'Symptom Assessments', value: String(data.analytics.totalAssessments) },
          {
            label: 'Red-Flags / Ambulances',
            value: `${data.analytics.emergencyTriggered} / ${data.analytics.totalAmbulanceRequests}`,
            danger: data.analytics.emergencyTriggered > 0,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs"
          >
            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
            <p
              className={`mt-1.5 text-2xl font-bold font-mono tabular-nums ${
                kpi.danger ? 'text-[#DC2626]' : 'text-[#172B4D]'
              }`}
            >
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3" role="tablist">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#1769AA] text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: HOSPITALS & ONBOARDING */}
      {tab === 'hospitals' && (
        <div className="space-y-6">
          {showAddHospital && (
            <form
              onSubmit={handleOnboardHospital}
              className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#172B4D]">Onboard New Partner Hospital</h2>
                <button
                  type="button"
                  onClick={() => setShowAddHospital(false)}
                  className="text-sm text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Hospital Name *
                  </label>
                  <input
                    required
                    value={newHosp.name}
                    onChange={(e) => setNewHosp({ ...newHosp, name: e.target.value })}
                    placeholder="e.g., Horizon Medical Center"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#172B4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Street Address *
                  </label>
                  <input
                    required
                    value={newHosp.address}
                    onChange={(e) => setNewHosp({ ...newHosp, address: e.target.value })}
                    placeholder="e.g., 42 MG Road, Indiranagar"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#172B4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">City *</label>
                  <input
                    required
                    value={newHosp.city}
                    onChange={(e) => setNewHosp({ ...newHosp, city: e.target.value })}
                    placeholder="e.g., Bengaluru"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#172B4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
                  <input
                    value={newHosp.state}
                    onChange={(e) => setNewHosp({ ...newHosp, state: e.target.value })}
                    placeholder="e.g., Karnataka"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#172B4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Main Phone *
                  </label>
                  <input
                    required
                    value={newHosp.phone}
                    onChange={(e) => setNewHosp({ ...newHosp, phone: e.target.value })}
                    placeholder="+91-80-4100-5000"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#172B4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Emergency Desk Phone
                  </label>
                  <input
                    value={newHosp.emergencyPhone}
                    onChange={(e) => setNewHosp({ ...newHosp, emergencyPhone: e.target.value })}
                    placeholder="+91-80-4100-5999"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#172B4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newHosp.latitude}
                    onChange={(e) => setNewHosp({ ...newHosp, latitude: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#172B4D]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    value={newHosp.longitude}
                    onChange={(e) => setNewHosp({ ...newHosp, longitude: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#172B4D]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submittingHosp}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1769AA] text-white text-sm font-semibold hover:bg-[#12558C] disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {submittingHosp ? 'Onboarding...' : 'Approve & Onboard Hospital'}
                </button>
              </div>
            </form>
          )}

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-base font-bold text-[#172B4D]">Network Hospitals ({data.hospitals.length})</h2>
              <span className="text-xs text-slate-500">Approved facilities appear in patient recommendations</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Hospital</th>
                    <th className="px-4 py-3 font-semibold">Capabilities</th>
                    <th className="px-4 py-3 font-semibold">Doctors</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-6 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.hospitals.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/60">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-[#172B4D]">
                          <Link to={`/hospitals/${h.slug}`} className="hover:text-[#1769AA]">
                            {h.name}
                          </Link>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {h.address}, {h.city} · {h.phone}
                          {h.isSampleData ? ' · Sample listing' : ''}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600">
                        {[
                          h.hasEmergency ? 'ER' : null,
                          h.hasIcu ? 'ICU' : null,
                          h.hasAmbulance ? 'Ambulance' : null,
                          h.isOpen24x7 ? '24/7' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'Outpatient'}
                      </td>
                      <td className="px-4 py-4 font-mono tabular-nums text-slate-700">
                        {h.availableDoctorsCount ?? 0}
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold capitalize ${
                            h.approvalStatus === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : h.approvalStatus === 'suspended'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {h.approvalStatus}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right space-x-2 whitespace-nowrap">
                        {h.approvalStatus !== 'approved' && (
                          <button
                            type="button"
                            disabled={savingId === h.id}
                            onClick={() => void handleHospitalApproval(h.id, 'approved')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                        )}
                        {h.approvalStatus !== 'suspended' && (
                          <button
                            type="button"
                            disabled={savingId === h.id}
                            onClick={() => void handleHospitalApproval(h.id, 'suspended')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-300 text-red-700 text-xs font-semibold hover:bg-red-50 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Suspend
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SYMPTOM -> SPECIALTY MAPPINGS */}
      {tab === 'mappings' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-[#172B4D]">
              Symptom-to-Specialty Recommendation Weights
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Adjust non-diagnostic routing weights (0.10 – 1.00) and patient-facing rationale shown after symptom assessments.
            </p>
          </div>
          <div className="divide-y divide-slate-200">
            {data.mappings.map((m) => {
              const draft = mappingDrafts[m.id] ?? {
                weight: m.weight,
                rationaleTemplate: m.rationaleTemplate,
              };
              return (
                <div
                  key={m.id}
                  className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                >
                  <div className="lg:col-span-3">
                    <p className="text-xs font-mono text-slate-500">{m.problemCode}</p>
                    <p className="font-semibold text-[#172B4D]">{m.departmentName}</p>
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Weight (0.1–1.0)
                    </label>
                    <input
                      type="number"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={draft.weight}
                      onChange={(e) =>
                        setMappingDrafts((prev) => ({
                          ...prev,
                          [m.id]: { ...draft, weight: Number(e.target.value) },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono tabular-nums text-[#172B4D]"
                    />
                  </div>
                  <div className="lg:col-span-5">
                    <label className="block text-xs font-medium text-slate-500 mb-1">
                      Patient-Facing Rationale
                    </label>
                    <input
                      type="text"
                      value={draft.rationaleTemplate}
                      onChange={(e) =>
                        setMappingDrafts((prev) => ({
                          ...prev,
                          [m.id]: { ...draft, rationaleTemplate: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-[#172B4D]"
                    />
                  </div>
                  <div className="lg:col-span-2 flex justify-end">
                    <button
                      type="button"
                      disabled={savingId === m.id}
                      onClick={() => void handleSaveMapping(m.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1769AA] text-white text-xs font-semibold hover:bg-[#12558C] disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingId === m.id ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: EMERGENCY RED-FLAG RULES */}
      {tab === 'red_flags' && (
        <div className="space-y-4">
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-900">
            <strong className="font-semibold">Clinical Safety Rule Engine:</strong> Active rules immediately
            interrupt the symptom questionnaire, display emergency helpline instructions, offer one-tap
            ambulance request, and block standard outpatient appointment booking.
          </div>
          <div className="space-y-4">
            {data.redFlagRules.map((rf) => {
              const draft = redFlagDrafts[rf.id] ?? {
                isActive: rf.isActive,
                severity: rf.severity,
                warningMessage: rf.warningMessage,
              };
              return (
                <div
                  key={rf.id}
                  className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-bold text-[#172B4D]">{rf.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Scope: {rf.problemCode ?? rf.categoryKey ?? 'All categories'} · Match mode:{' '}
                        <span className="font-mono">{rf.matchMode.toUpperCase()}</span> · Conditions:{' '}
                        {rf.conditions
                          .map((c) => `${c.questionKey} ${c.operator} ${JSON.stringify(c.value)}`)
                          .join(', ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <select
                        value={draft.severity}
                        onChange={(e) =>
                          setRedFlagDrafts((prev) => ({
                            ...prev,
                            [rf.id]: {
                              ...draft,
                              severity: e.target.value === 'urgent' ? 'urgent' : 'critical',
                            },
                          }))
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#172B4D]"
                      >
                        <option value="critical">Critical</option>
                        <option value="urgent">Urgent</option>
                      </select>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.isActive}
                          onChange={(e) =>
                            setRedFlagDrafts((prev) => ({
                              ...prev,
                              [rf.id]: { ...draft, isActive: e.target.checked },
                            }))
                          }
                          className="rounded border-slate-300 text-[#1769AA]"
                        />
                        Active
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Patient Emergency Warning Copy
                    </label>
                    <textarea
                      rows={2}
                      value={draft.warningMessage}
                      onChange={(e) =>
                        setRedFlagDrafts((prev) => ({
                          ...prev,
                          [rf.id]: { ...draft, warningMessage: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#172B4D]"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={savingId === rf.id}
                      onClick={() => void handleSaveRedFlag(rf.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1769AA] text-white text-xs font-semibold hover:bg-[#12558C] disabled:opacity-60 cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {savingId === rf.id ? 'Updating...' : 'Save Rule'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 4: GLOBAL SETTINGS */}
      {tab === 'settings' && settingsDraft && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm max-w-3xl space-y-5"
        >
          <div>
            <h2 className="text-lg font-bold text-[#172B4D]">Global Helpline & Booking Policies</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Changes apply immediately across the emergency banner, symptom red-flag prompts, and booking screens.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                National / Local Emergency Helpline
              </label>
              <input
                required
                value={settingsDraft.emergencyHelpline}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, emergencyHelpline: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#172B4D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cancellation Window (Hours)
              </label>
              <input
                type="number"
                min={1}
                max={48}
                value={settingsDraft.cancellationWindowHours}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    cancellationWindowHours: Number(e.target.value),
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-[#172B4D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Support Email</label>
              <input
                type="email"
                value={settingsDraft.supportEmail}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, supportEmail: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#172B4D]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Support Phone</label>
              <input
                value={settingsDraft.supportPhone}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, supportPhone: e.target.value })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#172B4D]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Booking & Cancellation Policy Notice
            </label>
            <textarea
              rows={3}
              value={settingsDraft.bookingPolicyText}
              onChange={(e) =>
                setSettingsDraft({ ...settingsDraft, bookingPolicyText: e.target.value })
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-[#172B4D]"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingId === 'settings'}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1769AA] text-white text-sm font-semibold hover:bg-[#12558C] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingId === 'settings' ? 'Saving...' : 'Save Platform Settings'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 5: ANALYTICS & AUDIT LOGS */}
      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <h2 className="text-base font-bold text-[#172B4D] mb-1">
              Symptom Assessments by Category
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Aggregated distribution of patient intake assessments across the five clinical pathways.
            </p>
            <div className="h-64 w-full">
              {chartData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Assessments" fill="#1769AA" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-500">
                  No symptom assessments recorded yet.
                </div>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="px-6 py-4 border-b border-slate-200">
              <h2 className="text-base font-bold text-[#172B4D]">Immutable Audit Trail</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Recent administrative, dispatch, and clinical configuration actions (most recent 50).
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                  <tr>
                    <th className="px-6 py-3 font-semibold">Timestamp</th>
                    <th className="px-4 py-3 font-semibold">Actor</th>
                    <th className="px-4 py-3 font-semibold">Action</th>
                    <th className="px-4 py-3 font-semibold">Entity</th>
                    <th className="px-6 py-3 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {data.auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                        No audit events logged yet. Administrative changes will appear here automatically.
                      </td>
                    </tr>
                  ) : (
                    data.auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/60">
                        <td className="px-6 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="font-semibold text-[#172B4D]">{log.actorName}</span>
                          <span className="text-slate-500"> · {log.actorRole}</span>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1769AA]">
                          {log.action}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {log.entityType} · {log.entityId.slice(0, 8)}
                        </td>
                        <td className="px-6 py-3 font-mono text-xs text-slate-500 max-w-xs truncate">
                          {JSON.stringify(log.metadata)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
