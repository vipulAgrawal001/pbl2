import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Calendar,
  Clock,
  MapPin,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { SafeImage } from '../components/SafeImage';
import type { Appointment, BookableSlot, Doctor } from '../types';

export function BookingPage() {
  const { doctorId } = useParams<{ doctorId: string }>();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [slots, setSlots] = useState<BookableSlot[]>([]);
  const [loading, setLoading] = useState(true);

  const [step, setStep] = useState<'slot' | 'details' | 'review' | 'confirmed'>('slot');
  const [selectedDate, setSelectedDate] = useState(searchParams.get('date') || '');
  const [selectedSlot, setSelectedSlot] = useState<BookableSlot | null>(null);
  const [patientNotes, setPatientNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedAppt, setConfirmedAppt] = useState<Appointment | null>(null);

  const loadData = async () => {
    if (!doctorId) return;
    setLoading(true);
    try {
      const [docRes, slotRes] = await Promise.all([
        apiFetch<{ doctor: Doctor }>(`/api/doctors/${doctorId}`),
        apiFetch<{ slots: BookableSlot[] }>(`/api/doctors/${doctorId}/slots?days=7`),
      ]);
      setDoctor(docRes.doctor);
      setSlots(slotRes.slots);

      const paramDate = searchParams.get('date');
      const paramTime = searchParams.get('time');
      const defaultDate = paramDate || slotRes.slots[0]?.date || '';
      setSelectedDate(defaultDate);
      if (paramDate && paramTime) {
        const match = slotRes.slots.find(
          (s) => s.date === paramDate && s.startTime === paramTime && !s.isBooked
        );
        if (match) setSelectedSlot(match);
      }
    } catch {
      showToast('Unable to load doctor schedule.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [doctorId]);

  const uniqueDates = useMemo(() => Array.from(new Set(slots.map((s) => s.date))), [slots]);
  const slotsForDate = useMemo(
    () => slots.filter((s) => s.date === selectedDate),
    [slots, selectedDate]
  );

  const handleConfirmBooking = async () => {
    if (!doctor || !selectedSlot) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ appointment: Appointment }>('/api/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctorId: doctor.id,
          appointmentDate: selectedSlot.date,
          startTime: selectedSlot.startTime,
          endTime: selectedSlot.endTime,
          patientNotes: patientNotes.trim() || undefined,
        }),
      });
      setConfirmedAppt(res.appointment);
      setStep('confirmed');
      showToast(`Appointment confirmed (${res.appointment.bookingCode}).`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Booking could not be completed.';
      setErrorMsg(msg);
      showToast(msg, 'error');
      // Refresh live slots in case another patient just booked this slot
      loadData();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!doctor) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-[#172B4D]">Doctor unavailable</h1>
        <Link to="/hospitals" className="text-sm text-[#1769AA] font-semibold mt-2 inline-block">
          Browse Hospitals
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <Link
        to={`/doctors/${doctor.id}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4A5D7A] hover:text-[#172B4D] mb-6"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Doctor Profile</span>
      </Link>

      {/* Doctor Header Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center gap-4 mb-6">
        <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 shrink-0">
          <SafeImage
            src={doctor.photoUrl}
            alt={doctor.fullName}
            className="w-full h-full object-cover"
            fallbackType="doctor"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-base font-bold text-[#172B4D] truncate">{doctor.fullName}</div>
          <div className="text-xs text-[#4A5D7A]">
            {doctor.departmentName} · {doctor.hospitalName}
          </div>
          <div className="text-xs font-mono font-semibold text-[#1769AA] mt-1 tabular-nums">
            Consultation Fee: ₹{doctor.consultationFee}
          </div>
        </div>
      </div>

      {/* Stepper */}
      {step !== 'confirmed' && (
        <div className="flex items-center gap-3 text-xs font-semibold mb-6">
          {[
            { key: 'slot', label: '1. Date & Live Slot' },
            { key: 'details', label: '2. Patient Details' },
            { key: 'review', label: '3. Review & Confirm' },
          ].map((s) => (
            <div
              key={s.key}
              className={`flex-1 pb-2 border-b-2 ${
                step === s.key ? 'border-[#1769AA] text-[#1769AA]' : 'border-slate-200 text-[#4A5D7A]'
              }`}
            >
              {s.label}
            </div>
          ))}
        </div>
      )}

      {/* Auth prompt if not signed in */}
      {!user && step !== 'slot' && step !== 'confirmed' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-6 text-center">
          <h2 className="text-lg font-bold text-[#172B4D] mb-2">Sign in to confirm your slot</h2>
          <p className="text-sm text-[#4A5D7A] mb-5">
            Sign in or register as a patient so your appointment is tied securely to your dashboard and booking history.
          </p>
          <Link
            to={`/auth?redirect=${encodeURIComponent(
              `/book/${doctor.id}?date=${selectedSlot?.date || ''}&time=${selectedSlot?.startTime || ''}`
            )}`}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-sm font-semibold"
          >
            <span>Sign In / Register</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* STEP 1: Date & Slot Selection */}
      {step === 'slot' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-7">
          <h1 className="text-xl font-bold text-[#172B4D] mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-[#1769AA]" aria-hidden="true" />
            <span>Choose Date &amp; Available Time Slot</span>
          </h1>

          <div className="flex gap-2 overflow-x-auto pb-2 mb-6">
            {uniqueDates.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setSelectedDate(d);
                  setSelectedSlot(null);
                }}
                className={`px-4 py-2 rounded-xl border text-xs font-mono font-semibold whitespace-nowrap transition-colors ${
                  selectedDate === d
                    ? 'bg-[#1769AA] text-white border-[#1769AA]'
                    : 'bg-[#F7FAFC] text-[#172B4D] border-slate-200 hover:border-[#1769AA]/40'
                }`}
              >
                {d}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-6">
            {slotsForDate.map((slot) => {
              const active =
                selectedSlot?.date === slot.date && selectedSlot?.startTime === slot.startTime;
              return (
                <button
                  key={`${slot.date}-${slot.startTime}`}
                  type="button"
                  disabled={slot.isBooked}
                  onClick={() => setSelectedSlot(slot)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-mono font-semibold border transition-colors ${
                    slot.isBooked
                      ? 'bg-slate-100 text-slate-400 border-slate-200 line-through cursor-not-allowed'
                      : active
                      ? 'bg-[#1769AA] text-white border-[#1769AA]'
                      : 'bg-white text-[#172B4D] border-slate-200 hover:border-[#1769AA]'
                  }`}
                >
                  {slot.startTime} – {slot.endTime}
                </button>
              );
            })}
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button
              type="button"
              disabled={!selectedSlot}
              onClick={() => setStep('details')}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] disabled:opacity-50 text-white text-sm font-semibold"
            >
              <span>Continue</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: Patient Details */}
      {step === 'details' && user && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-7">
          <h2 className="text-xl font-bold text-[#172B4D] mb-4">Confirm Patient Details</h2>
          <div className="rounded-xl bg-[#F7FAFC] border border-slate-200/80 p-4 mb-5 text-sm space-y-1">
            <div>
              <span className="text-[#4A5D7A]">Patient:</span>{' '}
              <strong className="text-[#172B4D]">{user.fullName}</strong>
            </div>
            <div>
              <span className="text-[#4A5D7A]">Contact:</span>{' '}
              <span className="font-mono text-[#172B4D]">{user.phone || user.email}</span>
            </div>
          </div>

          <label htmlFor="booking-notes" className="block text-sm font-medium text-[#172B4D] mb-1.5">
            Reason for visit or symptoms to share with the doctor (optional)
          </label>
          <textarea
            id="booking-notes"
            rows={4}
            value={patientNotes}
            onChange={(e) => setPatientNotes(e.target.value)}
            placeholder="Briefly mention your main concern, duration, or current medications..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#172B4D] focus:border-[#1769AA] focus:outline-none mb-6"
          />

          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep('slot')}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-[#172B4D]"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => setStep('review')}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-sm font-semibold"
            >
              <span>Review Booking</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: Review & Confirm */}
      {step === 'review' && user && selectedSlot && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-7">
          <h2 className="text-xl font-bold text-[#172B4D] mb-5">Review Your Appointment</h2>

          <dl className="divide-y divide-slate-100 text-sm mb-6">
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#4A5D7A]">Doctor</dt>
              <dd className="font-semibold text-[#172B4D] text-right">{doctor.fullName}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#4A5D7A]">Hospital</dt>
              <dd className="font-semibold text-[#172B4D] text-right">{doctor.hospitalName}</dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#4A5D7A]">Date &amp; Slot</dt>
              <dd className="font-mono font-semibold text-[#1769AA] tabular-nums text-right">
                {selectedSlot.date} · {selectedSlot.startTime}–{selectedSlot.endTime}
              </dd>
            </div>
            <div className="py-3 flex justify-between gap-4">
              <dt className="text-[#4A5D7A]">Consultation Fee</dt>
              <dd className="font-mono font-bold text-[#172B4D] tabular-nums text-right">
                ₹{doctor.consultationFee}
              </dd>
            </div>
            {patientNotes && (
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-[#4A5D7A]">Notes</dt>
                <dd className="text-[#172B4D] text-right max-w-md">{patientNotes}</dd>
              </div>
            )}
          </dl>

          <p className="text-xs text-[#4A5D7A] bg-[#F7FAFC] border border-slate-200/80 rounded-xl p-3.5 mb-5">
            Hospital Policy: Appointments may be cancelled or rescheduled up to 4 hours before the
            scheduled slot. Your selected time is protected with atomic slot locking.
          </p>

          {errorMsg && (
            <div
              role="alert"
              className="mb-5 rounded-xl bg-red-50 border border-red-200 p-3.5 text-sm text-[#DC2626] flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep('details')}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-[#172B4D]"
            >
              Back
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirmBooking}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1769AA] hover:bg-[#115287] disabled:opacity-60 text-white text-sm font-semibold"
            >
              <span>{submitting ? 'Confirming Slot...' : 'Confirm Appointment'}</span>
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: Confirmed Receipt */}
      {step === 'confirmed' && confirmedAppt && (
        <div
          data-testid="booking-confirmation-card"
          className="bg-white rounded-2xl border border-teal-200 p-6 sm:p-8"
        >
          <div className="flex items-start gap-3 mb-5">
            <CheckCircle2 className="w-8 h-8 text-[#14B8A6] shrink-0" aria-hidden="true" />
            <div>
              <div className="text-xs font-mono font-semibold text-[#0F8F81]">
                Booking Reference: {confirmedAppt.bookingCode}
              </div>
              <h1 className="text-2xl font-bold text-[#172B4D] mt-0.5">Appointment Confirmed</h1>
            </div>
          </div>

          <div className="rounded-xl bg-[#F7FAFC] border border-slate-200 p-5 space-y-2.5 text-sm mb-6">
            <div className="flex items-center gap-2 text-[#172B4D]">
              <Clock className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
              <span className="font-mono font-semibold tabular-nums">
                {confirmedAppt.appointmentDate} · {confirmedAppt.startTime} – {confirmedAppt.endTime}
              </span>
            </div>
            <div className="text-[#172B4D] font-semibold">
              {confirmedAppt.doctorName} ({confirmedAppt.doctorSpecialization})
            </div>
            <div className="flex items-start gap-2 text-[#4A5D7A]">
              <MapPin className="w-4 h-4 text-[#1769AA] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {confirmedAppt.hospitalName} — {confirmedAppt.hospitalAddress}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {confirmedAppt.hospitalLat && confirmedAppt.hospitalLng && (
              <a
                href={`https://www.openstreetmap.org/directions?to=${confirmedAppt.hospitalLat},${confirmedAppt.hospitalLng}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-[#172B4D] hover:bg-slate-50"
              >
                <ExternalLink className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                <span>Get Directions</span>
              </a>
            )}
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-sm font-semibold"
            >
              <span>Go to Patient Dashboard</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
