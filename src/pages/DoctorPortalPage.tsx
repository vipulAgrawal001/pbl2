import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Clock, CheckCircle2, FileText } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { Appointment, DoctorAvailabilityRule } from '../types';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

interface DoctorDashboardData {
  doctor: {
    id: string;
    fullName: string;
    specialization: string;
    qualifications: string;
    hospitalName: string;
    departmentName: string;
    consultationFee: number;
  };
  appointments: Appointment[];
  availability: DoctorAvailabilityRule[];
}

export function DoctorPortalPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState<DoctorDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<DoctorDashboardData>('/api/doctor/dashboard');
      setData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load doctor schedule.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'doctor') load();
    else setLoading(false);
  }, [user]);

  if (!user || user.role !== 'doctor') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#172B4D] mb-2">Doctor Portal</h1>
        <p className="text-sm text-[#4A5D7A] mb-6">
          Sign in with a verified Doctor account (e.g. sample account <code>doctor@smartcare.demo</code>) to view your assigned appointments and patient-reported symptoms.
        </p>
        <Link
          to="/auth?redirect=/doctor-portal"
          className="px-6 py-3 rounded-xl bg-[#1769AA] text-white text-sm font-semibold"
        >
          Sign In as Doctor
        </Link>
      </div>
    );
  }

  const updateApptStatus = async (id: string, status: Appointment['status']) => {
    try {
      await apiFetch(`/api/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Appointment marked ${status}.`, 'success');
      load();
    } catch {
      showToast('Could not update appointment.', 'error');
    }
  };

  const toggleRule = async (rule: DoctorAvailabilityRule) => {
    try {
      await apiFetch(`/api/doctor/availability/${rule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !rule.isAvailable }),
      });
      showToast('Availability updated.', 'success');
      load();
    } catch {
      showToast('Could not update schedule.', 'error');
    }
  };

  if (loading || !data) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12">
        <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="text-xs font-semibold text-[#1769AA]">{data.doctor.hospitalName} · {data.doctor.departmentName}</div>
        <h1 className="text-2xl font-bold text-[#172B4D] mt-1">{data.doctor.fullName}</h1>
        <p className="text-sm text-[#4A5D7A] mt-0.5">
          {data.doctor.specialization} · {data.doctor.qualifications}
        </p>
        <p className="text-xs text-[#4A5D7A] mt-2">
          Role-scoped clinical view: only appointments and symptom summaries assigned to you are visible.
        </p>
      </div>

      {/* Assigned Appointments */}
      <section>
        <h2 className="text-xl font-bold text-[#172B4D] mb-4 flex items-center gap-2">
          <Calendar className="w-5 h-5 text-[#1769AA]" aria-hidden="true" />
          <span>Assigned Patient Appointments ({data.appointments.length})</span>
        </h2>

        {data.appointments.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-[#4A5D7A]">
            No appointments assigned yet.
          </div>
        ) : (
          <div className="space-y-4">
            {data.appointments.map((appt) => (
              <div key={appt.id} className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-mono text-[#1769AA] font-semibold">
                      {appt.bookingCode} · <span className="capitalize">{appt.status}</span>
                    </div>
                    <div className="text-base font-bold text-[#172B4D] mt-0.5">
                      {appt.patientName} ({appt.patientPhone})
                    </div>
                    <div className="text-xs font-mono text-[#4A5D7A] mt-1 tabular-nums flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                      <span>
                        {appt.appointmentDate} · {appt.startTime}–{appt.endTime}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {appt.status !== 'completed' && appt.status !== 'cancelled' && (
                      <button
                        type="button"
                        onClick={() => updateApptStatus(appt.id, 'completed')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14B8A6] hover:bg-[#0F8F81] text-white text-xs font-semibold"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Mark Completed</span>
                      </button>
                    )}
                    {appt.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => updateApptStatus(appt.id, 'confirmed')}
                        className="px-3.5 py-2 rounded-lg bg-[#1769AA] text-white text-xs font-semibold"
                      >
                        Confirm
                      </button>
                    )}
                  </div>
                </div>

                {/* Patient-reported symptoms & notes */}
                {(appt.patientNotes || appt.assessmentSummary) && (
                  <div className="mt-4 pt-3 border-t border-slate-100 rounded-xl bg-[#F7FAFC] p-3.5 text-xs space-y-1">
                    <div className="font-semibold text-[#172B4D] flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                      <span>Patient-Reported Information</span>
                    </div>
                    {appt.patientNotes && (
                      <p className="text-[#4A5D7A]">
                        <strong>Notes:</strong> {appt.patientNotes}
                      </p>
                    )}
                    {appt.assessmentSummary && (
                      <p className="text-[#4A5D7A]">
                        <strong>Symptom Questionnaire:</strong> {appt.assessmentSummary.problemCode.replace(/_/g, ' ')} —{' '}
                        {Object.entries(appt.assessmentSummary.answers)
                          .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Weekly Availability Manager */}
      <section>
        <h2 className="text-xl font-bold text-[#172B4D] mb-4">Weekly Availability Blocks</h2>
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          {data.availability.map((rule) => (
            <div key={rule.id} className="p-4 flex items-center justify-between gap-4 text-sm">
              <div>
                <span className="font-semibold text-[#172B4D]">{DAYS[rule.dayOfWeek]}</span>
                <span className="text-[#4A5D7A] font-mono ml-3 tabular-nums">
                  {rule.startTime} – {rule.endTime} ({rule.slotDurationMinutes} min slots)
                </span>
              </div>
              <button
                type="button"
                onClick={() => toggleRule(rule)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  rule.isAvailable
                    ? 'border-teal-200 bg-teal-50 text-[#0F8F81]'
                    : 'border-slate-200 bg-slate-100 text-[#4A5D7A]'
                }`}
              >
                {rule.isAvailable ? 'Active' : 'Paused'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
