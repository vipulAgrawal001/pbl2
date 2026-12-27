import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Siren,
  ClipboardList,
  User,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowRight,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { AmbulanceRequest, Appointment, AssessmentSession, BookableSlot } from '../types';

export function PatientDashboardPage() {
  const { user, updateProfile, verifyEmail } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'appointments' | 'ambulance' | 'assessments' | 'profile'>('appointments');
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [ambRequests, setAmbRequests] = useState<AmbulanceRequest[]>([]);
  const [assessments, setAssessments] = useState<AssessmentSession[]>([]);
  const [loading, setLoading] = useState(true);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<Appointment | null>(null);
  const [rescheduleSlots, setRescheduleSlots] = useState<BookableSlot[]>([]);
  const [chosenSlot, setChosenSlot] = useState<BookableSlot | null>(null);

  // Profile form state
  const [profileForm, setProfileForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
    dateOfBirth: user?.dateOfBirth || '',
    gender: user?.gender || '',
    emergencyContact: user?.emergencyContact || '',
    savedAddress: user?.savedAddress || '',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [apptRes, ambRes, assRes] = await Promise.all([
        apiFetch<{ appointments: Appointment[] }>('/api/appointments'),
        apiFetch<{ requests: AmbulanceRequest[] }>('/api/ambulance/my-requests'),
        apiFetch<{ sessions: AssessmentSession[] }>('/api/assessments/mine'),
      ]);
      setAppointments(apptRes.appointments);
      setAmbRequests(ambRes.requests);
      setAssessments(assRes.sessions);
    } catch {
      showToast('Failed to load dashboard data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadAll();
      setProfileForm({
        fullName: user.fullName || '',
        phone: user.phone || '',
        dateOfBirth: user.dateOfBirth || '',
        gender: user.gender || '',
        emergencyContact: user.emergencyContact || '',
        savedAddress: user.savedAddress || '',
      });
    }
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#172B4D] mb-2">Patient Dashboard</h1>
        <p className="text-sm text-[#4A5D7A] mb-6">
          Sign in to manage your upcoming appointments, ambulance requests, and symptom history.
        </p>
        <Link
          to="/auth?redirect=/dashboard"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1769AA] text-white text-sm font-semibold"
        >
          <span>Sign In</span>
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  const cancelAppointment = async (appt: Appointment) => {
    try {
      await apiFetch(`/api/appointments/${appt.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled', cancellationReason: 'Cancelled by patient' }),
      });
      showToast(`Appointment ${appt.bookingCode} cancelled.`, 'success');
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to cancel.', 'error');
    }
  };

  const openReschedule = async (appt: Appointment) => {
    setRescheduleTarget(appt);
    setChosenSlot(null);
    try {
      const res = await apiFetch<{ slots: BookableSlot[] }>(`/api/doctors/${appt.doctorId}/slots?days=7`);
      setRescheduleSlots(res.slots.filter((s) => !s.isBooked).slice(0, 12));
    } catch {
      showToast('Could not fetch doctor slots.', 'error');
    }
  };

  const confirmReschedule = async () => {
    if (!rescheduleTarget || !chosenSlot) return;
    try {
      await apiFetch(`/api/appointments/${rescheduleTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          appointmentDate: chosenSlot.date,
          startTime: chosenSlot.startTime,
          endTime: chosenSlot.endTime,
        }),
      });
      showToast('Appointment rescheduled successfully.', 'success');
      setRescheduleTarget(null);
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Slot unavailable.', 'error');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile(profileForm);
      showToast('Profile updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const upcoming = appointments.filter((a) => ['confirmed', 'pending'].includes(a.status));
  const past = appointments.filter((a) => ['completed', 'cancelled', 'rejected'].includes(a.status));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172B4D] tracking-tight">
            Welcome back, {user.fullName}
          </h1>
          <p className="text-sm text-[#4A5D7A] mt-1">
            Manage appointments, track ambulance requests, and review your symptom guidance history.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            to="/assessment"
            className="px-4 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-xs sm:text-sm font-semibold"
          >
            New Symptom Check
          </Link>
          <Link
            to="/hospitals"
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-[#172B4D] text-xs sm:text-sm font-semibold hover:bg-slate-50"
          >
            Browse Hospitals
          </Link>
        </div>
      </div>

      {!user.emailVerified && (
        <div className="mb-6 rounded-xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <span className="text-[#172B4D]">
            Your email address (<strong>{user.email}</strong>) is not yet verified.
          </span>
          <button
            type="button"
            onClick={async () => {
              await verifyEmail();
              showToast('Email verified.', 'success');
            }}
            className="px-4 py-1.5 rounded-lg bg-[#1769AA] text-white text-xs font-semibold whitespace-nowrap self-start sm:self-auto"
          >
            Verify Email Now
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/60 rounded-xl mb-7 overflow-x-auto">
        {[
          { key: 'appointments', label: `Appointments (${appointments.length})`, Icon: Calendar },
          { key: 'ambulance', label: `Ambulance History (${ambRequests.length})`, Icon: Siren },
          { key: 'assessments', label: `Symptom Checks (${assessments.length})`, Icon: ClipboardList },
          { key: 'profile', label: 'My Profile', Icon: User },
        ].map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key as typeof tab)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
              tab === key ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#4A5D7A] hover:text-[#172B4D]'
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-56 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      ) : (
        <>
          {/* APPOINTMENTS TAB */}
          {tab === 'appointments' && (
            <div className="space-y-8">
              <section>
                <h2 className="text-lg font-bold text-[#172B4D] mb-3">Upcoming Appointments</h2>
                {upcoming.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-[#4A5D7A]">
                    No upcoming appointments scheduled.{' '}
                    <Link to="/hospitals" className="text-[#1769AA] font-semibold underline">
                      Find a doctor
                    </Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {upcoming.map((a) => (
                      <div
                        key={a.id}
                        className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div>
                          <div className="text-xs font-mono text-[#1769AA] font-semibold">
                            {a.bookingCode} · <span className="capitalize">{a.status}</span>
                          </div>
                          <div className="text-base font-bold text-[#172B4D] mt-0.5">
                            {a.doctorName} — {a.doctorSpecialization}
                          </div>
                          <div className="text-xs text-[#4A5D7A] mt-0.5">
                            {a.hospitalName} · {a.hospitalAddress}
                          </div>
                          <div className="text-xs font-mono font-semibold text-[#172B4D] mt-1.5 flex items-center gap-1.5 tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                            <span>
                              {a.appointmentDate} · {a.startTime}–{a.endTime}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openReschedule(a)}
                            className="px-3.5 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#172B4D]"
                          >
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => cancelAppointment(a)}
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg border border-red-200 text-xs font-semibold text-[#DC2626] hover:bg-red-50"
                          >
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Cancel</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {past.length > 0 && (
                <section>
                  <h2 className="text-lg font-bold text-[#172B4D] mb-3">Past &amp; Cancelled</h2>
                  <div className="space-y-2.5">
                    {past.map((a) => (
                      <div
                        key={a.id}
                        className="bg-white rounded-xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                      >
                        <div>
                          <span className="font-semibold text-[#172B4D]">{a.doctorName}</span>
                          <span className="text-[#4A5D7A]"> · {a.hospitalName}</span>
                          <div className="text-xs font-mono text-[#4A5D7A] tabular-nums">
                            {a.bookingCode} · {a.appointmentDate} {a.startTime}
                          </div>
                        </div>
                        <span className="text-xs font-semibold capitalize text-[#4A5D7A]">
                          {a.status}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* AMBULANCE TAB */}
          {tab === 'ambulance' && (
            <div className="space-y-3">
              {ambRequests.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-[#4A5D7A]">
                  No ambulance requests recorded.
                </div>
              ) : (
                ambRequests.map((r) => (
                  <div
                    key={r.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-xs font-mono font-semibold text-[#DC2626]">
                        {r.requestCode} · <span className="capitalize">{r.status}</span>
                      </div>
                      <div className="text-base font-bold text-[#172B4D] mt-0.5">{r.emergencyType}</div>
                      <div className="text-xs text-[#4A5D7A] mt-0.5">
                        {r.hospitalName} · Pickup: {r.pickupAddress}
                      </div>
                    </div>
                    <Link
                      to={`/ambulance/${r.requestCode}`}
                      className="px-4 py-2 rounded-lg bg-[#172B4D] text-white text-xs font-semibold whitespace-nowrap self-start sm:self-auto"
                    >
                      View Status
                    </Link>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ASSESSMENTS TAB */}
          {tab === 'assessments' && (
            <div className="space-y-3">
              {assessments.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-[#4A5D7A]">
                  No completed symptom assessments yet.
                </div>
              ) : (
                assessments.map((s) => (
                  <div
                    key={s.id}
                    className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-xs text-[#4A5D7A] font-mono">
                        {s.createdAt.slice(0, 10)} ·{' '}
                        <span className={s.status === 'emergency_triggered' ? 'text-[#DC2626] font-semibold' : 'text-[#0F8F81]'}>
                          {s.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-base font-bold text-[#172B4D] mt-0.5">{s.problemTitle}</div>
                      {s.recommendedDepartments.length > 0 && (
                        <div className="text-xs text-[#1769AA] mt-1">
                          Suggested specialties: {s.recommendedDepartments.map((d) => d.name).join(', ')}
                        </div>
                      )}
                    </div>
                    {s.status !== 'emergency_triggered' && (
                      <Link
                        to={`/hospitals?session=${s.id}`}
                        className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#1769AA] hover:bg-slate-50 whitespace-nowrap"
                      >
                        View Matched Hospitals
                      </Link>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* PROFILE TAB */}
          {tab === 'profile' && (
            <form
              onSubmit={handleSaveProfile}
              className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 max-w-2xl space-y-4"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h2 className="text-lg font-bold text-[#172B4D]">Personal &amp; Emergency Details</h2>
                {user.emailVerified && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F8F81]">
                    <CheckCircle2 className="w-4 h-4" /> Email Verified
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prof-name" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Full Name
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    required
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="prof-phone" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Phone
                  </label>
                  <input
                    id="prof-phone"
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="prof-dob" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Date of Birth
                  </label>
                  <input
                    id="prof-dob"
                    type="date"
                    value={profileForm.dateOfBirth}
                    onChange={(e) => setProfileForm({ ...profileForm, dateOfBirth: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="prof-gender" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Gender
                  </label>
                  <input
                    id="prof-gender"
                    type="text"
                    value={profileForm.gender}
                    onChange={(e) => setProfileForm({ ...profileForm, gender: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="prof-em" className="block text-sm font-medium text-[#172B4D] mb-1">
                  Emergency Contact
                </label>
                <input
                  id="prof-em"
                  type="text"
                  value={profileForm.emergencyContact}
                  onChange={(e) => setProfileForm({ ...profileForm, emergencyContact: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="prof-addr" className="block text-sm font-medium text-[#172B4D] mb-1">
                  Saved Address
                </label>
                <input
                  id="prof-addr"
                  type="text"
                  value={profileForm.savedAddress}
                  onChange={(e) => setProfileForm({ ...profileForm, savedAddress: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="px-6 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-sm font-semibold"
              >
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </form>
          )}
        </>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reschedule appointment"
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 border border-slate-200 shadow-xl">
            <h2 className="text-lg font-bold text-[#172B4D] mb-1">
              Reschedule {rescheduleTarget.bookingCode}
            </h2>
            <p className="text-xs text-[#4A5D7A] mb-4">
              Choose a new open slot with {rescheduleTarget.doctorName}:
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-60 overflow-y-auto mb-5">
              {rescheduleSlots.map((s) => {
                const active = chosenSlot?.date === s.date && chosenSlot?.startTime === s.startTime;
                return (
                  <button
                    key={`${s.date}-${s.startTime}`}
                    type="button"
                    onClick={() => setChosenSlot(s)}
                    className={`p-2 rounded-lg border text-xs font-mono ${
                      active
                        ? 'bg-[#1769AA] text-white border-[#1769AA]'
                        : 'border-slate-200 hover:border-[#1769AA]'
                    }`}
                  >
                    <div>{s.date.slice(5)}</div>
                    <div className="font-semibold">{s.startTime}</div>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#172B4D]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!chosenSlot}
                onClick={confirmReschedule}
                className="px-4 py-2 rounded-lg bg-[#1769AA] disabled:opacity-50 text-white text-xs font-semibold"
              >
                Confirm New Slot
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
