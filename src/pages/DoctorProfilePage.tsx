import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, MapPin, Award, Languages, ArrowRight } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { SafeImage } from '../components/SafeImage';
import { useToast } from '../context/ToastContext';
import type { BookableSlot, Doctor } from '../types';

export function DoctorProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();

  const [doctor, setDoctor] = useState<Doctor | null>(null);
  const [slots, setSlots] = useState<BookableSlot[]>([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      apiFetch<{ doctor: Doctor }>(`/api/doctors/${id}`),
      apiFetch<{ slots: BookableSlot[] }>(`/api/doctors/${id}/slots?days=7`),
    ])
      .then(([docRes, slotRes]) => {
        setDoctor(docRes.doctor);
        setSlots(slotRes.slots);
        const firstDate = slotRes.slots[0]?.date || '';
        setSelectedDate(firstDate);
      })
      .catch(() => showToast('Doctor profile could not be loaded.', 'error'))
      .finally(() => setLoading(false));
  }, [id, showToast]);

  const uniqueDates = useMemo(
    () => Array.from(new Set(slots.map((s) => s.date))),
    [slots]
  );

  const daySlots = useMemo(
    () => slots.filter((s) => s.date === selectedDate),
    [slots, selectedDate]
  );

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!doctor) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#172B4D] mb-2">Doctor not found</h1>
        <Link to="/hospitals" className="text-sm font-semibold text-[#1769AA] hover:underline">
          Browse Hospitals
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
      <Link
        to={doctor.hospitalSlug ? `/hospitals/${doctor.hospitalSlug}` : '/hospitals'}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4A5D7A] hover:text-[#172B4D] mb-6"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to {doctor.hospitalName || 'Hospitals'}</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Profile Column */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 flex flex-col sm:flex-row gap-6">
            <div className="w-32 h-32 rounded-2xl overflow-hidden shrink-0 bg-slate-100">
              <SafeImage
                src={doctor.photoUrl}
                alt={doctor.fullName}
                className="w-full h-full object-cover"
                fallbackType="doctor"
                fallbackLabel={doctor.fullName}
              />
            </div>
            <div>
              <div className="text-xs text-[#4A5D7A] mb-1">
                <span className="font-semibold text-[#1769AA]">{doctor.departmentName}</span>
                {doctor.isSampleData && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>Sample Doctor Profile</span>
                  </>
                )}
              </div>
              <h1 className="text-2xl font-bold text-[#172B4D]">{doctor.fullName}</h1>
              <p className="text-sm font-medium text-[#172B4D] mt-1">{doctor.specialization}</p>
              <p className="text-xs text-[#4A5D7A] mt-1">{doctor.qualifications}</p>

              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#4A5D7A]">
                <span className="inline-flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#14B8A6]" aria-hidden="true" />
                  <span className="tabular-nums">{doctor.experienceYears} years experience</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Languages className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                  <span>{doctor.languages.join(', ')}</span>
                </span>
              </div>
            </div>
          </div>

          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-[#172B4D] mb-2">Clinical Biography</h2>
            <p className="text-sm text-[#4A5D7A] leading-relaxed">{doctor.bio}</p>

            <div className="mt-5 pt-5 border-t border-slate-100 flex items-start gap-2.5 text-sm">
              <MapPin className="w-4 h-4 text-[#1769AA] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <div className="font-semibold text-[#172B4D]">{doctor.hospitalName}</div>
                <div className="text-xs text-[#4A5D7A]">{doctor.hospitalAddress}</div>
              </div>
            </div>
          </section>
        </div>

        {/* Live Availability Preview & Booking CTA */}
        <aside className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 sticky top-24">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100">
              <div>
                <div className="text-xs text-[#4A5D7A]">Consultation Fee</div>
                <div className="text-2xl font-bold font-mono text-[#172B4D] tabular-nums">
                  ₹{doctor.consultationFee}
                </div>
              </div>
              <Link
                to={`/book/${doctor.id}`}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-sm font-semibold"
              >
                <span>Book Appointment</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="flex items-center gap-2 text-sm font-semibold text-[#172B4D] mb-3">
              <Calendar className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
              <span>Next 7 Days Live Slots</span>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
              {uniqueDates.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDate(d)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-medium whitespace-nowrap border transition-colors ${
                    selectedDate === d
                      ? 'bg-[#1769AA] text-white border-[#1769AA]'
                      : 'bg-[#F7FAFC] text-[#172B4D] border-slate-200 hover:border-[#1769AA]/50'
                  }`}
                >
                  {d.slice(5)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {daySlots.map((slot) =>
                slot.isBooked ? (
                  <span
                    key={`${slot.date}-${slot.startTime}`}
                    className="text-center py-2 rounded-lg text-xs font-mono bg-slate-100 text-slate-400 line-through"
                  >
                    {slot.startTime}
                  </span>
                ) : (
                  <Link
                    key={`${slot.date}-${slot.startTime}`}
                    to={`/book/${doctor.id}?date=${slot.date}&time=${slot.startTime}`}
                    className="text-center py-2 rounded-lg text-xs font-mono font-semibold border border-[#1769AA]/30 text-[#1769AA] hover:bg-[#1769AA] hover:text-white transition-colors"
                  >
                    {slot.startTime}
                  </Link>
                )
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
