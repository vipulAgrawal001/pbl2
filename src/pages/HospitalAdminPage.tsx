import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { Siren, Users, Calendar, Truck, Settings, Plus, Trash2 } from 'lucide-react';
import { apiFetch, getDispatchWebSocketUrl } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type {
  AmbulanceRequest,
  AmbulanceStatus,
  AmbulanceUnit,
  Appointment,
  Department,
  Hospital,
} from '../types';

interface AdminOverview {
  hospital: Hospital;
  stats: {
    todayAppointments: number;
    pendingAppointments: number;
    completedAppointments: number;
    activeAmbulanceRequests: number;
    totalDoctors: number;
  };
  statusBreakdown: Array<{ name: string; count: number }>;
  appointments: Appointment[];
  ambulanceRequests: AmbulanceRequest[];
  fleet: AmbulanceUnit[];
  allDepartments: Department[];
}

export function HospitalAdminPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'dispatch' | 'appointments' | 'doctors' | 'fleet' | 'hospital'>('dispatch');

  // New doctor form
  const [docForm, setDocForm] = useState({
    fullName: '',
    departmentId: '',
    specialization: '',
    qualifications: '',
    experienceYears: 8,
    consultationFee: 900,
    bio: '',
  });

  // New ambulance unit form
  const [fleetForm, setFleetForm] = useState({
    vehicleNumber: '',
    ambulanceType: 'ALS',
    driverName: '',
    driverPhone: '',
  });

  // Hospital edit form
  const [hospForm, setHospForm] = useState({
    phone: '',
    emergencyPhone: '',
    description: '',
    hasEmergency: true,
    hasIcu: true,
    hasAmbulance: true,
  });

  // Selected ambulance per dispatch request
  const [selectedUnitByReq, setSelectedUnitByReq] = useState<Record<string, string>>({});

  const load = async () => {
    try {
      const res = await apiFetch<AdminOverview>('/api/admin/overview');
      setOverview(res);
      setHospForm({
        phone: res.hospital.phone,
        emergencyPhone: res.hospital.emergencyPhone,
        description: res.hospital.description,
        hasEmergency: res.hospital.hasEmergency,
        hasIcu: res.hospital.hasIcu,
        hasAmbulance: res.hospital.hasAmbulance,
      });
      if (!docForm.departmentId && res.allDepartments[0]) {
        setDocForm((p) => ({ ...p, departmentId: res.allDepartments[0].id }));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load hospital admin dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && (user.role === 'hospital_admin' || user.role === 'super_admin')) {
      load();
    } else {
      setLoading(false);
    }
  }, [user]);

  // Real-time WebSocket listener for incoming ambulance requests
  useEffect(() => {
    if (!overview?.hospital.id) return;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(getDispatchWebSocketUrl());
      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: 'subscribe', room: `hospital:${overview.hospital.id}` }));
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as { event?: string; payload?: AmbulanceRequest };
          if (msg.event === 'ambulance:created' && msg.payload) {
            showToast(`New emergency ambulance request: ${msg.payload.requestCode}`, 'info');
            load();
          } else if (msg.event === 'ambulance:updated') {
            load();
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore
    }
    return () => ws?.close();
  }, [overview?.hospital.id]);

  if (!user || (user.role !== 'hospital_admin' && user.role !== 'super_admin')) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#172B4D] mb-2">Hospital Admin &amp; Dispatch Portal</h1>
        <p className="text-sm text-[#4A5D7A] mb-6">
          Sign in with a Hospital Admin account (e.g. sample account <code>admin@smartcare.demo</code>) to manage doctors, appointments, and live ambulance dispatch.
        </p>
        <Link to="/auth?redirect=/admin" className="px-6 py-3 rounded-xl bg-[#1769AA] text-white text-sm font-semibold">
          Sign In as Hospital Admin
        </Link>
      </div>
    );
  }

  const updateDispatch = async (reqItem: AmbulanceRequest, nextStatus: AmbulanceStatus) => {
    const ambulanceId = selectedUnitByReq[reqItem.id] || reqItem.ambulanceId || undefined;
    try {
      await apiFetch(`/api/dispatch/requests/${reqItem.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus, ambulanceId }),
      });
      showToast(`Dispatch ${reqItem.requestCode} updated to ${nextStatus}.`, 'success');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update dispatch.', 'error');
    }
  };

  const updateAppointment = async (id: string, status: Appointment['status']) => {
    try {
      await apiFetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Appointment updated to ${status}.`, 'success');
      load();
    } catch {
      showToast('Failed to update appointment.', 'error');
    }
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/doctors', {
        method: 'POST',
        body: JSON.stringify(docForm),
      });
      showToast('Doctor added to hospital roster.', 'success');
      setDocForm((p) => ({ ...p, fullName: '', specialization: '', qualifications: '', bio: '' }));
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add doctor.', 'error');
    }
  };

  const handleRemoveDoctor = async (docId: string) => {
    try {
      await apiFetch(`/api/admin/doctors/${docId}`, { method: 'DELETE' });
      showToast('Doctor deactivated.', 'success');
      load();
    } catch {
      showToast('Could not remove doctor.', 'error');
    }
  };

  const handleAddFleet = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/ambulances', {
        method: 'POST',
        body: JSON.stringify(fleetForm),
      });
      showToast('Ambulance unit registered.', 'success');
      setFleetForm({ vehicleNumber: '', ambulanceType: 'ALS', driverName: '', driverPhone: '' });
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not register ambulance.', 'error');
    }
  };

  const handleSaveHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/hospital', {
        method: 'PATCH',
        body: JSON.stringify(hospForm),
      });
      showToast('Hospital details updated and audit-logged.', 'success');
      load();
    } catch {
      showToast('Failed to update hospital profile.', 'error');
    }
  };

  if (loading || !overview) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12">
        <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div>
        <div className="text-xs font-semibold text-[#1769AA]">Hospital Operations &amp; Audit-Logged Admin</div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#172B4D] mt-1">{overview.hospital.name}</h1>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: "Today's Appointments", value: overview.stats.todayAppointments },
          { label: 'Active / Pending', value: overview.stats.pendingAppointments },
          { label: 'Completed Visits', value: overview.stats.completedAppointments },
          { label: 'Active Ambulance Queue', value: overview.stats.activeAmbulanceRequests, urgent: true },
          { label: 'Active Doctors', value: overview.stats.totalDoctors },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-2xl border border-slate-200 p-4">
            <div
              className={`text-2xl font-bold font-mono tabular-nums ${
                kpi.urgent && kpi.value > 0 ? 'text-[#DC2626]' : 'text-[#172B4D]'
              }`}
            >
              {kpi.value}
            </div>
            <div className="text-xs text-[#4A5D7A] mt-1">{kpi.label}</div>
          </div>
        ))}
      </div>

      {/* Appointment Analytics Chart */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h2 className="text-sm font-bold text-[#172B4D] mb-4">Appointment Status Breakdown</h2>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={overview.statusBreakdown}>
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4A5D7A' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#4A5D7A' }} />
              <Tooltip />
              <Bar dataKey="count" fill="#1769AA" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
        {[
          { key: 'dispatch', label: `Ambulance Dispatch (${overview.ambulanceRequests.length})`, Icon: Siren },
          { key: 'appointments', label: `Appointments (${overview.appointments.length})`, Icon: Calendar },
          { key: 'doctors', label: `Doctors (${overview.hospital.doctors?.length ?? 0})`, Icon: Users },
          { key: 'fleet', label: `Ambulance Fleet (${overview.fleet.length})`, Icon: Truck },
          { key: 'hospital', label: 'Hospital Settings', Icon: Settings },
        ].map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key as typeof tab)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              tab === key ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#4A5D7A]'
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* AMBULANCE DISPATCH QUEUE */}
      {tab === 'dispatch' && (
        <div className="space-y-4">
          {overview.ambulanceRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-[#4A5D7A]">
              No incoming ambulance requests in this hospital&apos;s queue.
            </div>
          ) : (
            overview.ambulanceRequests.map((req) => (
              <div
                key={req.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono font-bold text-[#DC2626]">
                      {req.requestCode} · <span className="uppercase">{req.status}</span>
                    </div>
                    <div className="text-base font-bold text-[#172B4D] mt-0.5">
                      {req.emergencyType} ({req.patientCount} patient{req.patientCount > 1 ? 's' : ''})
                    </div>
                    <div className="text-sm text-[#172B4D] mt-1">
                      Caller: <strong>{req.patientName}</strong> ({req.patientPhone})
                    </div>
                    <div className="text-xs text-[#4A5D7A] mt-0.5">Pickup: {req.pickupAddress}</div>
                    {req.notes && <div className="text-xs text-[#4A5D7A] mt-0.5">Note: {req.notes}</div>}
                    {req.assignedVehicleNumber && (
                      <div className="text-xs font-mono text-[#0F8F81] font-semibold mt-1.5">
                        Assigned: {req.assignedVehicleNumber} · {req.assignedDriverName} ({req.assignedDriverPhone})
                      </div>
                    )}
                  </div>

                  {!['completed', 'cancelled'].includes(req.status) && (
                    <div className="flex flex-col gap-2 min-w-[240px]">
                      <select
                        aria-label={`Assign ambulance unit for ${req.requestCode}`}
                        value={selectedUnitByReq[req.id] ?? req.ambulanceId ?? ''}
                        onChange={(e) =>
                          setSelectedUnitByReq((p) => ({ ...p, [req.id]: e.target.value }))
                        }
                        className="rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                      >
                        <option value="">Select ambulance unit &amp; driver...</option>
                        {overview.fleet.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.vehicleNumber} ({u.ambulanceType}) — {u.driverName} [{u.status}]
                          </option>
                        ))}
                      </select>

                      <div className="flex flex-wrap gap-1.5">
                        {req.status === 'requested' && (
                          <button
                            type="button"
                            onClick={() => updateDispatch(req, 'accepted')}
                            className="px-3 py-1.5 rounded-lg bg-[#1769AA] text-white text-xs font-semibold"
                          >
                            Accept
                          </button>
                        )}
                        {(req.status === 'requested' || req.status === 'accepted') && (
                          <button
                            type="button"
                            onClick={() => updateDispatch(req, 'dispatched')}
                            className="px-3 py-1.5 rounded-lg bg-[#14B8A6] text-white text-xs font-semibold"
                          >
                            Dispatch Unit
                          </button>
                        )}
                        {req.status === 'dispatched' && (
                          <button
                            type="button"
                            onClick={() => updateDispatch(req, 'arrived')}
                            className="px-3 py-1.5 rounded-lg bg-[#1769AA] text-white text-xs font-semibold"
                          >
                            Mark Arrived
                          </button>
                        )}
                        {req.status === 'arrived' && (
                          <button
                            type="button"
                            onClick={() => updateDispatch(req, 'completed')}
                            className="px-3 py-1.5 rounded-lg bg-[#0F8F81] text-white text-xs font-semibold"
                          >
                            Complete
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => updateDispatch(req, 'cancelled')}
                          className="px-3 py-1.5 rounded-lg border border-red-200 text-[#DC2626] text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* APPOINTMENTS TABLE */}
      {tab === 'appointments' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F7FAFC] text-xs text-[#4A5D7A]">
                <th className="p-3.5">Booking ID</th>
                <th className="p-3.5">Patient</th>
                <th className="p-3.5">Doctor</th>
                <th className="p-3.5">Date &amp; Slot</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overview.appointments.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/70">
                  <td className="p-3.5 font-mono text-xs font-semibold text-[#1769AA]">{a.bookingCode}</td>
                  <td className="p-3.5">
                    <div className="font-semibold text-[#172B4D]">{a.patientName}</div>
                    <div className="text-xs text-[#4A5D7A]">{a.patientPhone}</div>
                  </td>
                  <td className="p-3.5 text-[#172B4D]">{a.doctorName}</td>
                  <td className="p-3.5 font-mono text-xs tabular-nums">
                    {a.appointmentDate} · {a.startTime}
                  </td>
                  <td className="p-3.5 text-xs font-semibold capitalize">{a.status}</td>
                  <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                    {a.status !== 'confirmed' && a.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => updateAppointment(a.id, 'confirmed')}
                        className="px-2.5 py-1 rounded bg-[#1769AA] text-white text-xs font-semibold"
                      >
                        Approve
                      </button>
                    )}
                    {a.status !== 'completed' && a.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => updateAppointment(a.id, 'completed')}
                        className="px-2.5 py-1 rounded bg-[#14B8A6] text-white text-xs font-semibold"
                      >
                        Complete
                      </button>
                    )}
                    {a.status !== 'rejected' && a.status !== 'cancelled' && a.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => updateAppointment(a.id, 'rejected')}
                        className="px-2.5 py-1 rounded border border-red-200 text-[#DC2626] text-xs font-semibold"
                      >
                        Reject
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* DOCTORS CRUD */}
      {tab === 'doctors' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            {(overview.hospital.doctors ?? []).map((doc) => (
              <div
                key={doc.id}
                className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between gap-4"
              >
                <div>
                  <div className="font-bold text-sm text-[#172B4D]">{doc.fullName}</div>
                  <div className="text-xs text-[#4A5D7A]">
                    {doc.departmentName} · {doc.qualifications} · ₹{doc.consultationFee}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveDoctor(doc.id)}
                  aria-label={`Deactivate ${doc.fullName}`}
                  className="p-2 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddDoctor}
            className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
          >
            <h3 className="text-base font-bold text-[#172B4D] flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#1769AA]" /> Add Specialist Doctor
            </h3>
            <input
              type="text"
              required
              placeholder="Doctor Full Name"
              value={docForm.fullName}
              onChange={(e) => setDocForm({ ...docForm, fullName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={docForm.departmentId}
              onChange={(e) => setDocForm({ ...docForm, departmentId: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {overview.allDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Specialization (e.g. Clinical Cardiology)"
              value={docForm.specialization}
              onChange={(e) => setDocForm({ ...docForm, specialization: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="Qualifications (e.g. MD, DM)"
              value={docForm.qualifications}
              onChange={(e) => setDocForm({ ...docForm, qualifications: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="number"
                min={1}
                placeholder="Years Exp"
                value={docForm.experienceYears}
                onChange={(e) => setDocForm({ ...docForm, experienceYears: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={100}
                placeholder="Fee (₹)"
                value={docForm.consultationFee}
                onChange={(e) => setDocForm({ ...docForm, consultationFee: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#1769AA] text-white text-sm font-semibold"
            >
              Add Doctor
            </button>
          </form>
        </div>
      )}

      {/* AMBULANCE FLEET */}
      {tab === 'fleet' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-3">
            {overview.fleet.map((u) => (
              <div key={u.id} className="bg-white rounded-xl border border-slate-200 p-4 flex items-center justify-between">
                <div>
                  <div className="font-mono font-bold text-sm text-[#172B4D]">
                    {u.vehicleNumber} · {u.ambulanceType}
                  </div>
                  <div className="text-xs text-[#4A5D7A]">
                    Driver: {u.driverName} ({u.driverPhone})
                  </div>
                </div>
                <span className="text-xs font-semibold capitalize text-[#0F8F81]">{u.status}</span>
              </div>
            ))}
          </div>
          <form onSubmit={handleAddFleet} className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-base font-bold text-[#172B4D]">Register Ambulance Unit</h3>
            <input
              type="text"
              required
              placeholder="Vehicle Number (e.g. KA-01-EM-5501)"
              value={fleetForm.vehicleNumber}
              onChange={(e) => setFleetForm({ ...fleetForm, vehicleNumber: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
            />
            <select
              value={fleetForm.ambulanceType}
              onChange={(e) => setFleetForm({ ...fleetForm, ambulanceType: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="BLS">BLS (Basic Life Support)</option>
              <option value="ALS">ALS (Advanced Life Support)</option>
              <option value="ICU">ICU (Mobile Critical Care)</option>
            </select>
            <input
              type="text"
              required
              placeholder="Driver Name"
              value={fleetForm.driverName}
              onChange={(e) => setFleetForm({ ...fleetForm, driverName: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="tel"
              required
              placeholder="Driver Phone"
              value={fleetForm.driverPhone}
              onChange={(e) => setFleetForm({ ...fleetForm, driverPhone: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#1769AA] text-white text-sm font-semibold">
              Add Ambulance Unit
            </button>
          </form>
        </div>
      )}

      {/* HOSPITAL PROFILE SETTINGS */}
      {tab === 'hospital' && (
        <form onSubmit={handleSaveHospital} className="bg-white rounded-2xl border border-slate-200 p-6 max-w-2xl space-y-4">
          <h2 className="text-lg font-bold text-[#172B4D]">Edit Hospital Details &amp; Capabilities</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#4A5D7A] mb-1">Reception Phone</label>
              <input
                type="text"
                value={hospForm.phone}
                onChange={(e) => setHospForm({ ...hospForm, phone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#4A5D7A] mb-1">Emergency Desk Phone</label>
              <input
                type="text"
                value={hospForm.emergencyPhone}
                onChange={(e) => setHospForm({ ...hospForm, emergencyPhone: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#4A5D7A] mb-1">Hospital Overview</label>
            <textarea
              rows={3}
              value={hospForm.description}
              onChange={(e) => setHospForm({ ...hospForm, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-5 text-sm">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={hospForm.hasEmergency}
                onChange={(e) => setHospForm({ ...hospForm, hasEmergency: e.target.checked })}
              />
              <span>24x7 Emergency</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={hospForm.hasIcu}
                onChange={(e) => setHospForm({ ...hospForm, hasIcu: e.target.checked })}
              />
              <span>ICU Equipped</span>
            </label>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={hospForm.hasAmbulance}
                onChange={(e) => setHospForm({ ...hospForm, hasAmbulance: e.target.checked })}
              />
              <span>Ambulance Dispatch</span>
            </label>
          </div>
          <button type="submit" className="px-6 py-2.5 rounded-xl bg-[#1769AA] text-white text-sm font-semibold">
            Save Hospital Settings
          </button>
        </form>
      )}
    </div>
  );
}
