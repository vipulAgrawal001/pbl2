import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, X, Plus, ArrowRight, Scale } from 'lucide-react';
import { useCompare } from '../context/CompareContext';
import { apiFetch } from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { RankedHospital } from '../types';

export function ComparePage() {
  const { items, toggleCompare, removeCompare, clearCompare } = useCompare();
  const { showToast } = useToast();
  const [allHospitals, setAllHospitals] = useState<RankedHospital[]>([]);

  useEffect(() => {
    apiFetch<{ hospitals: RankedHospital[] }>('/api/hospitals?lat=12.9718&lng=77.6054')
      .then((res) => setAllHospitals(res.hospitals))
      .catch(() => {});
  }, []);

  const addable = allHospitals.filter((h) => !items.some((i) => i.id === h.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172B4D] tracking-tight">
            Compare Hospitals Side by Side
          </h1>
          <p className="text-sm text-[#4A5D7A] mt-1">
            Evaluate up to 3 hospitals across distance, specialties, consultation fees, ICU/ambulance readiness, and live slot availability.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {items.length < 3 && addable.length > 0 && (
            <select
              aria-label="Add a hospital to compare"
              value=""
              onChange={(e) => {
                const chosen = addable.find((h) => h.id === e.target.value);
                if (chosen) {
                  toggleCompare(chosen);
                  showToast(`Added ${chosen.name} to comparison.`, 'success');
                }
              }}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-[#172B4D]"
            >
              <option value="">+ Add hospital ({items.length}/3)</option>
              {addable.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
          )}
          {items.length > 0 && (
            <button
              type="button"
              onClick={clearCompare}
              className="text-sm font-medium text-[#4A5D7A] hover:text-[#DC2626] px-3 py-2"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Scale className="w-10 h-10 text-[#1769AA] mx-auto mb-3 opacity-80" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#172B4D] mb-2">No hospitals selected yet</h2>
          <p className="text-sm text-[#4A5D7A] max-w-md mx-auto mb-6">
            Select up to 3 hospitals from our directory or add them directly below to compare care capabilities side by side.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {allHospitals.slice(0, 3).map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => toggleCompare(h)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 hover:border-[#1769AA] text-sm font-medium text-[#172B4D] bg-[#F7FAFC]"
              >
                <Plus className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                <span>{h.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Comparison Matrix */}
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="p-5 w-52 text-xs font-semibold text-[#4A5D7A] uppercase tracking-wider bg-[#F7FAFC]">
                    Criteria
                  </th>
                  {items.map((h) => (
                    <th key={h.id} className="p-5 align-top border-l border-slate-200 min-w-[230px]">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <Link
                            to={`/hospitals/${h.slug}`}
                            className="text-base font-bold text-[#172B4D] hover:text-[#1769AA]"
                          >
                            {h.name}
                          </Link>
                          <div className="text-xs text-[#4A5D7A] mt-0.5">{h.city}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeCompare(h.id)}
                          aria-label={`Remove ${h.name}`}
                          className="text-slate-400 hover:text-[#DC2626] p-1"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                <tr>
                  <td className="p-4 font-medium text-[#4A5D7A] bg-[#F7FAFC]">Distance</td>
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200 font-mono tabular-nums font-semibold text-[#172B4D]">
                      {h.distanceKm !== null ? `${h.distanceKm} km` : h.city}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-medium text-[#4A5D7A] bg-[#F7FAFC]">Rating</td>
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200 font-mono tabular-nums text-[#172B4D]">
                      {h.rating.toFixed(1)} ★ ({h.reviewCount} reviews)
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-medium text-[#4A5D7A] bg-[#F7FAFC]">Specialties</td>
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200 text-[#172B4D]">
                      {(h.departments ?? []).map((d) => d.name).join(', ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-medium text-[#4A5D7A] bg-[#F7FAFC]">Doctors Available</td>
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200 font-mono tabular-nums text-[#172B4D]">
                      {h.availableDoctorsCount ?? 0} specialists
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-medium text-[#4A5D7A] bg-[#F7FAFC]">Consultation Fee Range</td>
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200 font-mono tabular-nums font-semibold text-[#172B4D]">
                      ₹{h.minFee} – ₹{h.maxFee}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-medium text-[#4A5D7A] bg-[#F7FAFC]">Next Available Slot</td>
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200 font-mono tabular-nums text-[#0F8F81]">
                      {h.nextAvailableSlot
                        ? `${h.nextAvailableSlot.date} · ${h.nextAvailableSlot.time}`
                        : 'Check schedule'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-medium text-[#4A5D7A] bg-[#F7FAFC]">24x7 Emergency</td>
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200">
                      {h.hasEmergency ? (
                        <span className="inline-flex items-center gap-1 text-[#0F8F81] font-medium">
                          <Check className="w-4 h-4" /> Available
                        </span>
                      ) : (
                        <span className="text-[#4A5D7A]">Outpatient only</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-medium text-[#4A5D7A] bg-[#F7FAFC]">ICU Readiness</td>
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200">
                      {h.hasIcu ? (
                        <span className="inline-flex items-center gap-1 text-[#0F8F81] font-medium">
                          <Check className="w-4 h-4" /> ICU Equipped
                        </span>
                      ) : (
                        <span className="text-[#4A5D7A]">No ICU</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-medium text-[#4A5D7A] bg-[#F7FAFC]">Hospital Ambulance</td>
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200">
                      {h.hasAmbulance ? (
                        <span className="inline-flex items-center gap-1 text-[#0F8F81] font-medium">
                          <Check className="w-4 h-4" /> Dispatch Ready
                        </span>
                      ) : (
                        <span className="text-[#4A5D7A]">Not listed</span>
                      )}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 font-medium text-[#4A5D7A] bg-[#F7FAFC]">Facilities</td>
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200 text-xs text-[#4A5D7A] leading-relaxed">
                      {h.facilities.join(' · ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="p-4 bg-[#F7FAFC]" />
                  {items.map((h) => (
                    <td key={h.id} className="p-4 border-l border-slate-200">
                      <Link
                        to={`/hospitals/${h.slug}`}
                        className="inline-flex items-center justify-center gap-1.5 w-full px-4 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-xs font-semibold"
                      >
                        <span>View Doctors &amp; Book</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Mobile Stacked Comparison Cards */}
          <div className="md:hidden space-y-4">
            {items.map((h) => (
              <div key={h.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-[#172B4D]">{h.name}</h2>
                    <p className="text-xs text-[#4A5D7A]">
                      {h.distanceKm !== null ? `${h.distanceKm} km away · ` : ''}
                      {h.rating.toFixed(1)} ★ ({h.reviewCount})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeCompare(h.id)}
                    aria-label={`Remove ${h.name}`}
                    className="p-1 text-slate-400"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                  <div>
                    <dt className="text-[#4A5D7A]">Fee Range</dt>
                    <dd className="font-mono font-semibold text-[#172B4D] tabular-nums">
                      ₹{h.minFee} – ₹{h.maxFee}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#4A5D7A]">Doctors</dt>
                    <dd className="font-mono font-semibold text-[#172B4D] tabular-nums">
                      {h.availableDoctorsCount ?? 0} available
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#4A5D7A]">Next Slot</dt>
                    <dd className="font-mono text-[#0F8F81] tabular-nums">
                      {h.nextAvailableSlot ? `${h.nextAvailableSlot.date} ${h.nextAvailableSlot.time}` : 'Check'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#4A5D7A]">Critical Care</dt>
                    <dd className="text-[#172B4D]">
                      {[h.hasEmergency && 'Emergency', h.hasIcu && 'ICU', h.hasAmbulance && 'Ambulance']
                        .filter(Boolean)
                        .join(' · ') || 'Outpatient'}
                    </dd>
                  </div>
                </dl>

                <Link
                  to={`/hospitals/${h.slug}`}
                  className="block text-center w-full py-2.5 rounded-xl bg-[#1769AA] text-white text-sm font-semibold"
                >
                  View Doctors &amp; Book
                </Link>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
