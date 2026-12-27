import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Brain,
  HeartPulse,
  Activity,
  Sparkles,
  Wind,
  ArrowLeft,
  ArrowRight,
  AlertTriangle,
  PhoneCall,
  Siren,
  MapPin,
  Navigation,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { shouldShowQuestion } from '../lib/clinicalEngine';
import { useToast } from '../context/ToastContext';
import type { AssessmentSession, SymptomCategory, SymptomProblem } from '../types';

const ICON_MAP: Record<string, typeof Brain> = {
  Brain,
  HeartPulse,
  Activity,
  Sparkles,
  Wind,
};

const CITY_PRESETS: Array<{ label: string; city: string; lat: number; lng: number }> = [
  { label: 'Central Bengaluru (MG Road / Residency Rd)', city: 'Bengaluru', lat: 12.9718, lng: 77.6054 },
  { label: 'Indiranagar, Bengaluru', city: 'Bengaluru', lat: 12.9784, lng: 77.6408 },
  { label: 'Koramangala, Bengaluru', city: 'Bengaluru', lat: 12.9352, lng: 77.6245 },
  { label: 'Jayanagar, Bengaluru', city: 'Bengaluru', lat: 12.9308, lng: 77.5838 },
  { label: 'Malleshwaram, Bengaluru', city: 'Bengaluru', lat: 13.0031, lng: 77.5692 },
];

export function AssessmentPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [categories, setCategories] = useState<SymptomCategory[]>([]);
  const [helpline, setHelpline] = useState('112');
  const [loading, setLoading] = useState(true);

  const [selectedCategoryKey, setSelectedCategoryKey] = useState<string | null>(
    searchParams.get('category')
  );
  const [selectedProblem, setSelectedProblem] = useState<SymptomProblem | null>(null);
  const [session, setSession] = useState<AssessmentSession | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | number | string[]>>({});
  const [questionIdx, setQuestionIdx] = useState(0);
  const [stage, setStage] = useState<'category' | 'problem' | 'questions' | 'location' | 'emergency'>(
    searchParams.get('category') ? 'problem' : 'category'
  );
  const [saving, setSaving] = useState(false);

  // Location step state
  const [locStatus, setLocStatus] = useState<'idle' | 'requesting' | 'granted' | 'denied'>('idle');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [selectedCity, setSelectedCity] = useState('Bengaluru');
  const [selectedAreaLabel, setSelectedAreaLabel] = useState('');

  useEffect(() => {
    apiFetch<{ categories: SymptomCategory[]; emergencyHelpline: string }>('/api/symptoms')
      .then((res) => {
        setCategories(res.categories);
        setHelpline(res.emergencyHelpline || '112');
      })
      .catch(() => showToast('Failed to load symptom questionnaire.', 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const activeCategory = useMemo(
    () => categories.find((c) => c.key === selectedCategoryKey) || null,
    [categories, selectedCategoryKey]
  );

  const visibleQuestions = useMemo(() => {
    if (!selectedProblem) return [];
    return selectedProblem.questionFlow.filter((q) => shouldShowQuestion(q, answers));
  }, [selectedProblem, answers]);

  const currentQuestion = visibleQuestions[questionIdx] || null;

  const startProblem = async (problem: SymptomProblem) => {
    setSelectedProblem(problem);
    setAnswers({ severity: 5 });
    setQuestionIdx(0);
    setSaving(true);
    try {
      const res = await apiFetch<{ session: AssessmentSession; emergencyHelpline: string }>(
        '/api/assessments',
        {
          method: 'POST',
          body: JSON.stringify({
            categoryKey: problem.categoryKey,
            problemCode: problem.problemCode,
            answers: { severity: 5 },
          }),
        }
      );
      setSession(res.session);
      setHelpline(res.emergencyHelpline || '112');
      setStage('questions');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to start assessment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const persistAnswers = async (
    nextAnswers: Record<string, string | number | string[]>,
    finalize = false,
    extraLoc?: { lat?: number | null; lng?: number | null; city?: string }
  ): Promise<AssessmentSession | null> => {
    if (!session) return null;
    setSaving(true);
    try {
      const res = await apiFetch<{ session: AssessmentSession; emergencyHelpline: string }>(
        `/api/assessments/${session.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            answers: nextAnswers,
            finalize,
            patientLat: extraLoc?.lat,
            patientLng: extraLoc?.lng,
            patientCity: extraLoc?.city,
          }),
        }
      );
      setSession(res.session);
      setHelpline(res.emergencyHelpline || '112');
      if (res.session.status === 'emergency_triggered') {
        setStage('emergency');
      }
      return res.session;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not auto-save answer.', 'error');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleNextQuestion = async () => {
    if (!currentQuestion) return;
    const currentVal = answers[currentQuestion.key];
    if (
      currentQuestion.required &&
      (currentVal === undefined ||
        currentVal === '' ||
        (Array.isArray(currentVal) && currentVal.length === 0))
    ) {
      showToast('Please select an answer before continuing.', 'error');
      return;
    }

    const isLast = questionIdx >= visibleQuestions.length - 1;
    const updated = await persistAnswers(answers, isLast);
    if (!updated) return;

    if (updated.status === 'emergency_triggered') {
      setStage('emergency');
      return;
    }

    if (isLast) {
      setStage('location');
    } else {
      setQuestionIdx((i) => i + 1);
    }
  };

  const handleToggleMulti = (qKey: string, val: string) => {
    setAnswers((prev) => {
      const existing = Array.isArray(prev[qKey]) ? (prev[qKey] as string[]) : [];
      if (val === 'none') {
        return { ...prev, [qKey]: ['none'] };
      }
      const withoutNone = existing.filter((x) => x !== 'none');
      const next = withoutNone.includes(val)
        ? withoutNone.filter((x) => x !== val)
        : [...withoutNone, val];
      return { ...prev, [qKey]: next };
    });
  };

  const requestGps = () => {
    if (!navigator.geolocation) {
      setLocStatus('denied');
      showToast('GPS is unavailable in this browser. Choose an area below.', 'info');
      return;
    }
    setLocStatus('requesting');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocStatus('granted');
        setSelectedAreaLabel('Current GPS location');
        showToast('Location detected accurately.', 'success');
      },
      () => {
        setLocStatus('denied');
        showToast('Location permission declined. Please pick your city or neighborhood below.', 'info');
      },
      { enableHighAccuracy: false, timeout: 6000 }
    );
  };

  const proceedToHospitals = async () => {
    const updated = await persistAnswers(answers, true, {
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      city: selectedCity,
    });
    const params = new URLSearchParams();
    if (updated?.id || session?.id) params.set('session', updated?.id || session!.id);
    if (coords) {
      params.set('lat', String(coords.lat));
      params.set('lng', String(coords.lng));
    }
    if (selectedCity) params.set('city', selectedCity);
    navigate(`/hospitals?${params.toString()}`);
  };

  const resetAssessment = () => {
    setSelectedCategoryKey(null);
    setSelectedProblem(null);
    setSession(null);
    setAnswers({});
    setQuestionIdx(0);
    setStage('category');
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-14">
        <div className="h-10 w-64 bg-slate-200 rounded-lg animate-pulse mb-4" />
        <div className="h-64 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      </div>
    );
  }

  // EMERGENCY RED-FLAG SCREEN (Zero decorative animations, immediate action, blocks normal booking)
  if (stage === 'emergency' && session?.triggeredRedFlag) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-10">
        <div
          role="alert"
          data-testid="red-flag-emergency-panel"
          className="bg-white rounded-2xl border-2 border-[#DC2626] p-6 sm:p-8 shadow-sm"
        >
          <div className="flex items-start gap-4 mb-5">
            <div className="w-12 h-12 rounded-xl bg-red-100 text-[#DC2626] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#DC2626] mb-1">
                Emergency Warning — Urgent Medical Attention Recommended
              </p>
              <h1 className="text-2xl font-bold text-[#172B4D]">
                {session.triggeredRedFlag.name}
              </h1>
            </div>
          </div>

          <p className="text-base text-[#172B4D] leading-relaxed mb-6">
            {session.triggeredRedFlag.warningMessage}
          </p>

          <div className="rounded-xl bg-red-50 border border-red-200 p-4 mb-6 text-sm text-[#172B4D]">
            <strong>Normal outpatient appointment booking is paused for your safety.</strong>{' '}
            If this is life-threatening, call <strong>{helpline}</strong> immediately.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-6">
            <a
              href={`tel:${helpline}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-base"
            >
              <PhoneCall className="w-5 h-5" aria-hidden="true" />
              <span>Call Emergency ({helpline})</span>
            </a>
            <Link
              to={`/emergency?type=${encodeURIComponent(session.triggeredRedFlag.name)}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#172B4D] hover:bg-slate-800 text-white font-semibold text-base"
            >
              <Siren className="w-5 h-5" aria-hidden="true" />
              <span>Request Ambulance Now</span>
            </Link>
          </div>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-[#4A5D7A]">
            <span>SmartCare AI does not diagnose medical conditions.</span>
            <button
              type="button"
              onClick={resetAssessment}
              className="inline-flex items-center gap-1 font-semibold text-[#1769AA] hover:underline"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Start over</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#172B4D] tracking-tight">
            Symptom Guidance &amp; Hospital Finder
          </h1>
          <p className="text-sm text-[#4A5D7A] mt-1">
            Answers are auto-saved. This guide helps match specialties and does not provide a medical diagnosis.
          </p>
        </div>
        {stage !== 'category' && (
          <button
            type="button"
            onClick={resetAssessment}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A5D7A] hover:text-[#172B4D] self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Restart</span>
          </button>
        )}
      </div>

      {/* STAGE 1: Choose 1 of 5 Health Categories */}
      {stage === 'category' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {categories.map((cat) => {
            const Icon = ICON_MAP[cat.icon] || Activity;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => {
                  setSelectedCategoryKey(cat.key);
                  setStage('problem');
                }}
                className="text-left bg-white rounded-2xl border border-slate-200 hover:border-[#1769AA] p-6 transition-colors shadow-xs focus-visible:ring-2 focus-visible:ring-[#1769AA]"
              >
                <div className="w-10 h-10 rounded-xl bg-[#1769AA]/10 text-[#1769AA] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-lg font-bold text-[#172B4D] mb-1">{cat.title}</h2>
                <p className="text-sm text-[#4A5D7A] mb-3 leading-relaxed">{cat.shortDescription}</p>
                <div className="text-xs text-[#1769AA] font-medium">
                  {cat.commonSymptoms.join(' · ')}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* STAGE 2: Choose Specific Problem */}
      {stage === 'problem' && activeCategory && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">
          <button
            type="button"
            onClick={() => setStage('category')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4A5D7A] hover:text-[#172B4D] mb-5"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>All categories</span>
          </button>
          <h2 className="text-xl font-bold text-[#172B4D] mb-1">{activeCategory.title}</h2>
          <p className="text-sm text-[#4A5D7A] mb-6">
            Select the specific concern you would like help with today:
          </p>

          <div className="space-y-3">
            {activeCategory.problems.map((prob) => (
              <button
                key={prob.id}
                type="button"
                disabled={saving}
                onClick={() => startProblem(prob)}
                className="w-full text-left p-5 rounded-xl border border-slate-200 hover:border-[#1769AA] hover:bg-[#1769AA]/[0.02] transition-colors flex items-center justify-between gap-4"
              >
                <div>
                  <div className="text-base font-semibold text-[#172B4D]">{prob.title}</div>
                  <div className="text-sm text-[#4A5D7A] mt-0.5">{prob.description}</div>
                </div>
                <ArrowRight className="w-5 h-5 text-[#1769AA] shrink-0" aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* STAGE 3: One Question Per Screen with Progress Bar */}
      {stage === 'questions' && currentQuestion && selectedProblem && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 max-w-2xl mx-auto">
          <div className="flex items-center justify-between text-xs font-medium text-[#4A5D7A] mb-2">
            <span>{selectedProblem.title}</span>
            <span className="font-mono tabular-nums">
              Question {questionIdx + 1} of {visibleQuestions.length}
            </span>
          </div>
          <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mb-7" role="progressbar" aria-valuenow={questionIdx + 1} aria-valuemin={1} aria-valuemax={visibleQuestions.length}>
            <div
              className="h-full bg-[#1769AA] transition-all duration-200"
              style={{ width: `${((questionIdx + 1) / visibleQuestions.length) * 100}%` }}
            />
          </div>

          <h2 className="text-xl font-bold text-[#172B4D] mb-2">{currentQuestion.prompt}</h2>
          {currentQuestion.helpText && (
            <p className="text-sm text-[#4A5D7A] mb-6">{currentQuestion.helpText}</p>
          )}

          {/* Single Choice */}
          {currentQuestion.type === 'single_choice' && (
            <div className="space-y-2.5 mt-5">
              {(currentQuestion.options ?? []).map((opt) => {
                const selected = answers[currentQuestion.key] === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAnswers((p) => ({ ...p, [currentQuestion.key]: opt.value }))}
                    className={`w-full text-left p-4 rounded-xl border transition-colors ${
                      selected
                        ? 'border-[#1769AA] bg-[#1769AA]/5 text-[#172B4D]'
                        : 'border-slate-200 hover:border-slate-300 text-[#172B4D]'
                    }`}
                  >
                    <div className="font-medium text-sm sm:text-base">{opt.label}</div>
                    {opt.hint && <div className="text-xs text-[#4A5D7A] mt-0.5">{opt.hint}</div>}
                  </button>
                );
              })}
            </div>
          )}

          {/* Multi Choice */}
          {currentQuestion.type === 'multi_choice' && (
            <div className="space-y-2.5 mt-5">
              {(currentQuestion.options ?? []).map((opt) => {
                const selectedList = Array.isArray(answers[currentQuestion.key])
                  ? (answers[currentQuestion.key] as string[])
                  : [];
                const checked = selectedList.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => handleToggleMulti(currentQuestion.key, opt.value)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-3 ${
                      checked
                        ? 'border-[#1769AA] bg-[#1769AA]/5 text-[#172B4D]'
                        : 'border-slate-200 hover:border-slate-300 text-[#172B4D]'
                    }`}
                  >
                    <span className="font-medium text-sm sm:text-base">{opt.label}</span>
                    <span
                      className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 ${
                        checked ? 'bg-[#1769AA] border-[#1769AA] text-white' : 'border-slate-300 bg-white'
                      }`}
                      aria-hidden="true"
                    >
                      {checked ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Slider */}
          {currentQuestion.type === 'slider' && (
            <div className="mt-6 py-4 px-5 rounded-xl bg-[#F7FAFC] border border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-medium text-[#4A5D7A]">Selected severity</span>
                <span className="text-2xl font-bold font-mono text-[#1769AA] tabular-nums">
                  {Number(answers[currentQuestion.key] ?? 5)} / {currentQuestion.max ?? 10}
                </span>
              </div>
              <input
                type="range"
                aria-label={currentQuestion.prompt}
                min={currentQuestion.min ?? 1}
                max={currentQuestion.max ?? 10}
                value={Number(answers[currentQuestion.key] ?? 5)}
                onChange={(e) =>
                  setAnswers((p) => ({ ...p, [currentQuestion.key]: Number(e.target.value) }))
                }
                className="w-full accent-[#1769AA] h-2 cursor-pointer"
              />
              <div className="flex justify-between text-xs text-[#4A5D7A] mt-2">
                <span>{currentQuestion.minLabel || 'Mild (1)'}</span>
                <span>{currentQuestion.maxLabel || 'Severe (10)'}</span>
              </div>
            </div>
          )}

          <div className="mt-8 pt-5 border-t border-slate-100 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => {
                if (questionIdx === 0) setStage('problem');
                else setQuestionIdx((i) => i - 1);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-[#172B4D] hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Previous</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleNextQuestion}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] disabled:opacity-60 text-white text-sm font-semibold"
            >
              <span>
                {saving
                  ? 'Saving...'
                  : questionIdx === visibleQuestions.length - 1
                  ? 'Continue to Location'
                  : 'Next'}
              </span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* STAGE 4: Specialty Guidance + Location Step */}
      {stage === 'location' && session && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 max-w-2xl mx-auto">
          <div className="flex items-start gap-3 mb-6 pb-6 border-b border-slate-100">
            <CheckCircle2 className="w-6 h-6 text-[#14B8A6] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-bold text-[#172B4D]">
                Based on your reported symptoms, these specialties may help.
              </h2>
              <p className="text-xs text-[#4A5D7A] mt-1">
                This is non-diagnostic specialty guidance to help you choose an appropriate hospital department.
              </p>
              <div className="mt-4 space-y-2.5">
                {session.recommendedDepartments.map((dept) => (
                  <div key={dept.departmentId} className="rounded-xl bg-[#F7FAFC] border border-slate-200/80 p-3.5">
                    <div className="font-semibold text-sm text-[#1769AA]">{dept.name}</div>
                    <div className="text-xs text-[#4A5D7A] mt-0.5">{dept.rationale}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <h3 className="text-lg font-bold text-[#172B4D] mb-2">
            Share your location to rank the nearest hospitals
          </h3>
          <p className="text-sm text-[#4A5D7A] mb-5">
            Use browser GPS for exact kilometer distances, or choose your area manually if you prefer not to share GPS.
          </p>

          <button
            type="button"
            onClick={requestGps}
            disabled={locStatus === 'requesting'}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#14B8A6] hover:bg-[#0F8F81] text-white text-sm font-semibold transition-colors mb-5"
          >
            <Navigation className="w-4 h-4" aria-hidden="true" />
            <span>
              {locStatus === 'requesting'
                ? 'Detecting location...'
                : locStatus === 'granted'
                ? 'GPS Location Captured ✓'
                : 'Use My Current GPS Location'}
            </span>
          </button>

          {selectedAreaLabel && (
            <p className="text-xs font-medium text-[#0F8F81] mb-4 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Active location: {selectedAreaLabel}</span>
            </p>
          )}

          <div className="space-y-3 mb-7">
            <label htmlFor="area-preset" className="block text-sm font-medium text-[#172B4D]">
              Or choose an area / city manually
            </label>
            <select
              id="area-preset"
              value={selectedAreaLabel}
              onChange={(e) => {
                const preset = CITY_PRESETS.find((p) => p.label === e.target.value);
                if (preset) {
                  setCoords({ lat: preset.lat, lng: preset.lng });
                  setSelectedCity(preset.city);
                  setSelectedAreaLabel(preset.label);
                } else {
                  setCoords(null);
                  setSelectedCity('Bengaluru');
                  setSelectedAreaLabel('');
                }
              }}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white text-[#172B4D]"
            >
              <option value="">Bengaluru (City-wide without coordinates)</option>
              {CITY_PRESETS.map((p) => (
                <option key={p.label} value={p.label}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-4 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStage('questions')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-[#172B4D] hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Review Answers</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={proceedToHospitals}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-sm font-semibold"
            >
              <span>See Recommended Hospitals</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
