import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Map as MapIcon,
  List,
  MapPin,
  Navigation,
  Scale,
  ArrowRight,
  SlidersHorizontal,
  Siren,
  Check,
  Building2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { HospitalMap } from '../components/HospitalMap';
import { SafeImage } from '../components/SafeImage';
import { useCompare } from '../context/CompareContext';
import { useToast } from '../context/ToastContext';
import type { Department, RankedHospital } from '../types';

export function HospitalsPage() {
  const [searchParams] = useSearchParams();
  const { toggleCompare, isSelected } = useCompare();
  const { showToast } = useToast();

  const sessionId = searchParams.get('session') || '';
  const initialLat = searchParams.get('lat') ? Number(searchParams.get('lat')) : null;
  const initialLng = searchParams.get('lng') ? Number(searchParams.get('lng')) : null;
  const initialCity = searchParams.get('city') || '';

  const [hospitals, setHospitals] = useState<RankedHospital[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [recommendedDepts, setRecommendedDepts] = useState<
    Array<{ name: string; slug: string; rationale: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [selectedHospitalId, setSelectedHospitalId] = useState<string | null>(null);

  // Location & Filters
  const [userLoc, setUserLoc] = useState<{ lat: number; lng: number } | null>(
    initialLat !== null && initialLng !== null && !Number.isNaN(initialLat) && !Number.isNaN(initialLng)
      ? { lat: initialLat, lng: initialLng }
      : { lat: 12.9718, lng: 77.6054 } // Central Bengaluru default for meaningful distance display
  );
  const [city, setCity] = useState(initialCity || 'Bengaluru');
  const [departmentSlug, setDepartmentSlug] = useState('');
  const [maxDistanceKm, setMaxDistanceKm] = useState<string>('');
  const [maxFee, setMaxFee] = useState<string>('');
  const [minRating, setMinRating] = useState<string>('');
  const [open24x7Only, setOpen24x7Only] = useState(false);
  const [insurance, setInsurance] = useState('');

  useEffect(() => {
    apiFetch<Department[]>('/api/departments')
      .then(setDepartments)
      .catch(() => {});
  }, []);

  const fetchRanked = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{
        hospitals: RankedHospital[];
        recommendedDepartments: Array<{ name: string; slug: string; rationale: string }>;
      }>('/api/recommendations', {
        method: 'POST',
        body: JSON.stringify({
          assessmentSessionId: sessionId || undefined,
          patientLat: userLoc?.lat ?? null,
          patientLng: userLoc?.lng ?? null,
          city: city || undefined,
          departmentSlug: departmentSlug || undefined,
          maxDistanceKm: maxDistanceKm ? Number(maxDistanceKm) : null,
          maxFee: maxFee ? Number(maxFee) : null,
          minRating: minRating ? Number(minRating) : null,
          open24x7Only,
          insurance: insurance || undefined,
        }),
      });
      setHospitals(res.hospitals);
      setRecommendedDepts(res.recommendedDepartments);
    } catch {
      showToast('Failed to fetch hospital recommendations.', 'error');
    } finally {
      setLoading(false);
    }
  }, [sessionId, userLoc, city, departmentSlug, maxDistanceKm, maxFee, minRating, open24x7Only, insurance, showToast]);

  useEffect(() => {
    fetchRanked();
  }, [fetchRanked]);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      showToast('Geolocation not supported. Using selected city.', 'info');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLoc({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setCity('');
        showToast('Updated recommendations for your current GPS location.', 'success');
      },
      () => {
        setUserLoc(null);
        showToast('GPS permission denied — showing hospitals in Bengaluru.', 'info');
      }
    );
  };

  const resetFilters = () => {
    setDepartmentSlug('');
    setMaxDistanceKm('');
    setMaxFee('');
    setMinRating('');
    setOpen24x7Only(false);
    setInsurance('');
    setCity('Bengaluru');
  };

  const handleToggleCompare = (h: RankedHospital) => {
    const res = toggleCompare(h);
    if (res === 'limit') {
      showToast('You can compare up to 3 hospitals at once.', 'info');
    } else if (res === 'added') {
      showToast(`Added ${h.name} to comparison tray.`, 'success');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-7">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172B4D] tracking-tight">
            {sessionId ? 'Recommended Hospitals for Your Symptoms' : 'Hospital Directory & Live Map'}
          </h1>
          <p className="text-sm text-[#4A5D7A] mt-1">
            Ranked transparently by distance, specialty fit, live 7-day doctor openings, and emergency capabilities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={detectLocation}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-[#172B4D]"
          >
            <Navigation className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
            <span>Update GPS</span>
          </button>

          <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'list' ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#4A5D7A] hover:text-[#172B4D]'
              }`}
            >
              <List className="w-3.5 h-3.5" aria-hidden="true" />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                viewMode === 'map' ? 'bg-white text-[#172B4D] shadow-xs' : 'text-[#4A5D7A] hover:text-[#172B4D]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Map</span>
            </button>
          </div>
        </div>
      </div>

      {/* Assessment Specialty Banner */}
      {recommendedDepts.length > 0 && (
        <div className="mb-6 rounded-2xl bg-white border border-[#1769AA]/25 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold text-[#1769AA] mb-1">
              Based on your reported symptoms, these specialties may help:
            </div>
            <div className="text-sm font-bold text-[#172B4D]">
              {recommendedDepts.map((d) => d.name).join(' · ')}
            </div>
            <p className="text-xs text-[#4A5D7A] mt-1">{recommendedDepts[0].rationale}</p>
          </div>
          <Link
            to="/assessment"
            className="text-xs font-semibold text-[#1769AA] hover:underline whitespace-nowrap shrink-0"
          >
            Retake symptom check
          </Link>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-7">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#172B4D] mb-3">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
          <span>Filter Hospitals</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <select
            aria-label="Filter by specialty"
            value={departmentSlug}
            onChange={(e) => setDepartmentSlug(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#172B4D] bg-white"
          >
            <option value="">All Specialties</option>
            {departments.map((d) => (
              <option key={d.id} value={d.slug}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by maximum distance"
            value={maxDistanceKm}
            onChange={(e) => setMaxDistanceKm(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#172B4D] bg-white"
          >
            <option value="">Any Distance</option>
            <option value="5">Within 5 km</option>
            <option value="10">Within 10 km</option>
            <option value="25">Within 25 km</option>
          </select>

          <select
            aria-label="Filter by consultation fee"
            value={maxFee}
            onChange={(e) => setMaxFee(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#172B4D] bg-white"
          >
            <option value="">Any Fee</option>
            <option value="700">Up to ₹700</option>
            <option value="1000">Up to ₹1,000</option>
            <option value="1500">Up to ₹1,500</option>
          </select>

          <select
            aria-label="Filter by minimum rating"
            value={minRating}
            onChange={(e) => setMinRating(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#172B4D] bg-white"
          >
            <option value="">Any Rating</option>
            <option value="4.5">4.5★ &amp; above</option>
            <option value="4.7">4.7★ &amp; above</option>
          </select>

          <select
            aria-label="Filter by insurance"
            value={insurance}
            onChange={(e) => setInsurance(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs text-[#172B4D] bg-white"
          >
            <option value="">Any Insurance</option>
            <option value="Star Health">Star Health</option>
            <option value="HDFC ERGO">HDFC ERGO</option>
            <option value="ICICI Lombard">ICICI Lombard</option>
            <option value="Niva Bupa">Niva Bupa</option>
            <option value="Care Health">Care Health</option>
          </select>

          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-[#F7FAFC] text-xs font-medium text-[#172B4D] cursor-pointer">
            <input
              type="checkbox"
              checked={open24x7Only}
              onChange={(e) => setOpen24x7Only(e.target.checked)}
              className="accent-[#1769AA]"
            />
            <span>Open 24x7 only</span>
          </label>
        </div>
      </div>

      {/* Results Area */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : hospitals.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <Building2 className="w-10 h-10 text-slate-400 mx-auto mb-3" aria-hidden="true" />
          <h2 className="text-lg font-bold text-[#172B4D] mb-1">No hospitals match these filters</h2>
          <p className="text-sm text-[#4A5D7A] mb-5">
            Try widening your distance radius, clearing the fee cap, or viewing all specialties.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-5 py-2.5 rounded-xl bg-[#1769AA] text-white text-sm font-semibold hover:bg-[#115287]"
          >
            Reset Filters
          </button>
        </div>
      ) : viewMode === 'map' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7">
            <HospitalMap
              hospitals={hospitals}
              userLocation={userLoc}
              selectedHospitalId={selectedHospitalId}
              onSelectHospital={setSelectedHospitalId}
              heightClass="h-[540px]"
            />
          </div>
          <div className="lg:col-span-5 space-y-3 max-h-[540px] overflow-y-auto pr-1">
            {hospitals.map((h, idx) => (
              <div
                key={h.id}
                onClick={() => setSelectedHospitalId(h.id)}
                className={`bg-white rounded-xl border p-4 cursor-pointer transition-colors ${
                  selectedHospitalId === h.id
                    ? 'border-[#14B8A6] ring-1 ring-[#14B8A6]'
                    : 'border-slate-200 hover:border-[#1769AA]/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1">
                  <div className="text-sm font-bold text-[#172B4D]">
                    {idx + 1}. {h.name}
                  </div>
                  <span className="text-xs font-mono font-semibold text-[#1769AA] tabular-nums shrink-0">
                    {h.distanceKm !== null ? `${h.distanceKm} km` : h.city}
                  </span>
                </div>
                <p className="text-xs text-[#4A5D7A] mb-2">{h.address}</p>
                <div className="text-xs text-[#172B4D] mb-3">{h.reasons.join(' · ')}</div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleToggleCompare(h);
                    }}
                    className="text-xs font-semibold text-[#4A5D7A] hover:text-[#1769AA]"
                  >
                    {isSelected(h.id) ? '✓ In Compare' : '+ Compare'}
                  </button>
                  <Link
                    to={`/hospitals/${h.slug}`}
                    className="text-xs font-semibold text-[#1769AA] hover:underline"
                  >
                    View Hospital &amp; Doctors →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {hospitals.map((h, idx) => {
            const compared = isSelected(h.id);
            return (
              <article
                key={h.id}
                className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden grid grid-cols-1 md:grid-cols-12 hover:border-[#1769AA]/40 transition-colors shadow-xs"
              >
                <div className="md:col-span-4 lg:col-span-3 bg-slate-100 min-h-[190px]">
                  <SafeImage
                    src={h.imageUrl}
                    alt={`${h.name} building`}
                    className="w-full h-full object-cover"
                    fallbackType="hospital"
                    fallbackLabel={h.name}
                  />
                </div>

                <div className="md:col-span-8 lg:col-span-9 p-5 sm:p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5D7A]">
                        <span className="font-mono font-semibold text-[#1769AA]">#{idx + 1} Match ({h.recommendationScore}/100)</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#172B4D] tabular-nums">
                          {h.rating.toFixed(1)} ★ ({h.reviewCount})
                        </span>
                        {h.distanceKm !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono font-medium text-[#172B4D] tabular-nums">
                              {h.distanceKm} km away
                            </span>
                          </>
                        )}
                        {h.isSampleData && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Sample Data</span>
                          </>
                        )}
                      </div>

                      {h.hasEmergency && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#DC2626]">
                          <Siren className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>24x7 Emergency{h.hasAmbulance ? ' & Ambulance' : ''}</span>
                        </span>
                      )}
                    </div>

                    <h2 className="text-xl font-bold text-[#172B4D] mb-1">
                      <Link to={`/hospitals/${h.slug}`} className="hover:text-[#1769AA]">
                        {h.name}
                      </Link>
                    </h2>

                    <p className="text-xs text-[#4A5D7A] flex items-center gap-1.5 mb-3">
                      <MapPin className="w-3.5 h-3.5 text-[#1769AA] shrink-0" aria-hidden="true" />
                      <span>
                        {h.address}, {h.city}
                      </span>
                    </p>

                    {/* Why this hospital was recommended */}
                    <div className="rounded-xl bg-[#F7FAFC] border border-slate-200/70 px-4 py-3 mb-4">
                      <div className="text-xs font-semibold text-[#172B4D] mb-1">
                        Why this hospital was recommended
                      </div>
                      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#4A5D7A]">
                        {h.reasons.map((reason) => (
                          <li key={reason} className="inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5 text-[#14B8A6] shrink-0" aria-hidden="true" />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#4A5D7A]">
                      <span>
                        <strong className="text-[#172B4D]">Specialties:</strong>{' '}
                        {(h.departments ?? []).map((d) => d.name).join(', ')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">
                        <strong className="text-[#172B4D]">Fee range:</strong> ₹{h.minFee}–₹{h.maxFee}
                      </span>
                      {h.nextAvailableSlot && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#0F8F81] font-medium tabular-nums">
                            Next slot: {h.nextAvailableSlot.date} {h.nextAvailableSlot.time}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleCompare(h)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                        compared
                          ? 'border-[#14B8A6] bg-[#14B8A6]/10 text-[#0F8F81]'
                          : 'border-slate-200 text-[#172B4D] hover:bg-slate-50'
                      }`}
                    >
                      <Scale className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{compared ? 'Added to Compare' : 'Compare Hospital'}</span>
                    </button>

                    <Link
                      to={`/hospitals/${h.slug}`}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-xs sm:text-sm font-semibold transition-colors"
                    >
                      <span>View Hospital &amp; Doctors</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
