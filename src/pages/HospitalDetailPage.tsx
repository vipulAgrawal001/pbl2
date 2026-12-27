import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  MapPin,
  Phone,
  Siren,
  Clock,
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  Scale,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { SafeImage } from '../components/SafeImage';
import { HospitalMap } from '../components/HospitalMap';
import { useCompare } from '../context/CompareContext';
import { useToast } from '../context/ToastContext';
import type { Hospital, RankedHospital } from '../types';

export function HospitalDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { toggleCompare, isSelected } = useCompare();
  const { showToast } = useToast();

  const [hospital, setHospital] = useState<Hospital | null>(null);
  const [loading, setLoading] = useState(true);
  const [deptFilter, setDeptFilter] = useState('');
  const [maxFeeFilter, setMaxFeeFilter] = useState('');

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    apiFetch<{ hospital: Hospital }>(`/api/hospitals/${slug}`)
      .then((res) => setHospital(res.hospital))
      .catch(() => showToast('Hospital details could not be loaded.', 'error'))
      .finally(() => setLoading(false));
  }, [slug, showToast]);

  const filteredDoctors = useMemo(() => {
    const list = hospital?.doctors ?? [];
    return list.filter((doc) => {
      if (deptFilter && doc.departmentSlug !== deptFilter) return false;
      if (maxFeeFilter && doc.consultationFee > Number(maxFeeFilter)) return false;
      return true;
    });
  }, [hospital, deptFilter, maxFeeFilter]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 space-y-6">
        <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <div className="h-48 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!hospital) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#172B4D] mb-2">Hospital not found</h1>
        <Link to="/hospitals" className="text-sm font-semibold text-[#1769AA] hover:underline">
          Back to Hospital Directory
        </Link>
      </div>
    );
  }

  const rankedProxy: RankedHospital = {
    ...hospital,
    distanceKm: null,
    recommendationScore: 90,
    matchedDepartments: (hospital.departments ?? []).map((d) => d.name),
    reasons: [],
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <Link
        to="/hospitals"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4A5D7A] hover:text-[#172B4D] mb-6"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        <span>Back to Hospitals</span>
      </Link>

      {/* Hero Overview Card */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden grid grid-cols-1 lg:grid-cols-12 mb-8">
        <div className="lg:col-span-5 min-h-[260px] bg-slate-100">
          <SafeImage
            src={hospital.imageUrl}
            alt={`${hospital.name} exterior`}
            className="w-full h-full object-cover"
            fallbackType="hospital"
            fallbackLabel={hospital.name}
          />
        </div>
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5D7A] mb-2">
              <span className="font-mono font-semibold text-[#172B4D] tabular-nums">
                {hospital.rating.toFixed(1)} ★ ({hospital.reviewCount} reviews)
              </span>
              <span aria-hidden="true">·</span>
              <span>{hospital.city}, {hospital.state}</span>
              {hospital.isSampleData && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Sample Hospital Data</span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#172B4D] tracking-tight mb-3">
              {hospital.name}
            </h1>
            <p className="text-sm sm:text-base text-[#4A5D7A] leading-relaxed mb-5">
              {hospital.description}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-[#172B4D] mb-6">
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#1769AA] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{hospital.address}, {hospital.city} {hospital.postalCode}</span>
              </div>
              <div className="flex items-start gap-2">
                <Phone className="w-4 h-4 text-[#1769AA] shrink-0 mt-0.5" aria-hidden="true" />
                <span className="font-mono tabular-nums">{hospital.phone}</span>
              </div>
              <div className="flex items-start gap-2">
                <Siren className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Emergency Desk:{' '}
                  <a href={`tel:${hospital.emergencyPhone}`} className="font-mono font-semibold text-[#DC2626] underline tabular-nums">
                    {hospital.emergencyPhone}
                  </a>
                </span>
              </div>
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-[#14B8A6] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{hospital.isOpen24x7 ? 'Open 24 hours · 7 days' : 'Outpatient Hours: 08:30–20:00'}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                const res = toggleCompare(rankedProxy);
                if (res === 'limit') showToast('Maximum 3 hospitals can be compared.', 'info');
                else if (res === 'added') showToast('Added to comparison tray.', 'success');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs sm:text-sm font-semibold text-[#172B4D]"
            >
              <Scale className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
              <span>{isSelected(hospital.id) ? 'In Comparison Tray' : 'Compare Hospital'}</span>
            </button>

            {hospital.hasAmbulance && (
              <Link
                to={`/emergency?hospital=${hospital.id}`}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs sm:text-sm font-semibold"
              >
                <Siren className="w-4 h-4" aria-hidden="true" />
                <span>Request Ambulance from Here</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Departments, Facilities, Insurance + Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 mb-12">
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-[#172B4D] mb-3">Clinical Departments</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(hospital.departments ?? []).map((dept) => (
                <div key={dept.id} className="rounded-xl bg-[#F7FAFC] border border-slate-200/70 p-3.5">
                  <div className="text-sm font-semibold text-[#172B4D]">{dept.name}</div>
                  <div className="text-xs text-[#4A5D7A] mt-0.5">{dept.description}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-lg font-bold text-[#172B4D] mb-3">Facilities &amp; Accepted Insurance</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <h3 className="text-xs font-semibold text-[#4A5D7A] uppercase tracking-wider mb-2">
                  Key Facilities
                </h3>
                <ul className="space-y-1.5 text-[#172B4D]">
                  {hospital.facilities.map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#14B8A6] shrink-0" aria-hidden="true" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold text-[#4A5D7A] uppercase tracking-wider mb-2">
                  Insurance Partners
                </h3>
                <p className="text-sm text-[#4A5D7A] leading-relaxed">
                  {hospital.acceptedInsurance.length > 0
                    ? hospital.acceptedInsurance.join(' · ')
                    : 'Direct outpatient billing'}
                </p>
              </div>
            </div>
          </section>
        </div>

        <div className="lg:col-span-5">
          <h2 className="text-lg font-bold text-[#172B4D] mb-3">Location &amp; Directions</h2>
          <HospitalMap hospitals={[rankedProxy]} heightClass="h-[340px]" />
          <a
            href={`https://www.openstreetmap.org/?mlat=${hospital.latitude}&mlon=${hospital.longitude}#map=16/${hospital.latitude}/${hospital.longitude}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1769AA] hover:underline mt-3"
          >
            <span>Open location in OpenStreetMap</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      {/* Doctors List with Filters */}
      <section id="doctors">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-[#172B4D] tracking-tight">
              Doctors at {hospital.name}
            </h2>
            <p className="text-sm text-[#4A5D7A] mt-1">
              Sample doctor profiles with live 7-day slot schedules.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter doctors by department"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#172B4D]"
            >
              <option value="">All Departments</option>
              {(hospital.departments ?? []).map((d) => (
                <option key={d.id} value={d.slug}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter doctors by fee"
              value={maxFeeFilter}
              onChange={(e) => setMaxFeeFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-[#172B4D]"
            >
              <option value="">Any Fee</option>
              <option value="800">Up to ₹800</option>
              <option value="1000">Up to ₹1,000</option>
              <option value="1200">Up to ₹1,200</option>
            </select>
          </div>
        </div>

        {filteredDoctors.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-[#4A5D7A]">
            No doctors match your selected filters at this hospital.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {filteredDoctors.map((doc) => (
              <article
                key={doc.id}
                className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col sm:flex-row gap-5 hover:border-[#1769AA]/40 transition-colors"
              >
                <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0 bg-slate-100">
                  <SafeImage
                    src={doc.photoUrl}
                    alt={doc.fullName}
                    className="w-full h-full object-cover"
                    fallbackType="doctor"
                    fallbackLabel={doc.fullName}
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="text-xs text-[#4A5D7A] mb-1">
                      <span className="font-semibold text-[#1769AA]">{doc.departmentName}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">{doc.experienceYears} yrs exp</span>
                      {doc.isSampleData && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>Sample profile</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-[#172B4D]">
                      <Link to={`/doctors/${doc.id}`} className="hover:text-[#1769AA]">
                        {doc.fullName}
                      </Link>
                    </h3>
                    <p className="text-xs text-[#4A5D7A] mt-0.5">{doc.qualifications}</p>
                    <p className="text-xs text-[#172B4D] mt-1 font-medium">{doc.specialization}</p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-mono font-bold text-[#172B4D] tabular-nums">
                        ₹{doc.consultationFee}
                      </div>
                      <div className="text-xs text-[#0F8F81] font-mono tabular-nums">
                        {doc.nextAvailableSlot
                          ? `Next: ${doc.nextAvailableSlot.date} ${doc.nextAvailableSlot.time}`
                          : 'View schedule'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/doctors/${doc.id}`}
                        className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#172B4D] hover:bg-slate-50"
                      >
                        Profile
                      </Link>
                      <Link
                        to={`/book/${doc.id}`}
                        className="px-4 py-2 rounded-lg bg-[#1769AA] hover:bg-[#115287] text-white text-xs font-semibold"
                      >
                        Book Slot
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
