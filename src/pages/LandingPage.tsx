import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Brain,
  HeartPulse,
  Activity,
  Sparkles,
  Wind,
  Siren,
  ShieldCheck,
  Clock,
  MapPin,
  CheckCircle2,
  PhoneCall,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { TiltCard } from '../components/TiltCard';
import { SafeImage } from '../components/SafeImage';
import { useToast } from '../context/ToastContext';
import type { Hospital, HospitalSettings } from '../types';

const HeroDNA3D = lazy(() => import('../components/HeroDNA3D'));

interface LandingSummary {
  stats: {
    hospitals: number;
    doctors: number;
    departments: number;
    ambulances: number;
  };
  featuredHospitals: Hospital[];
  settings: HospitalSettings;
}

const HEALTH_CATEGORIES = [
  {
    key: 'head_neuro',
    title: 'Head & Neurological',
    desc: 'Migraines, recurring headaches, vertigo, dizziness, or nerve tingling.',
    symptoms: 'Headache · Vertigo · Numbness',
    Icon: Brain,
  },
  {
    key: 'heart_chest',
    title: 'Heart & Chest',
    desc: 'Chest pressure, palpitations, rapid pulse, or blood pressure follow-ups.',
    symptoms: 'Chest tightness · Palpitations · High BP',
    Icon: HeartPulse,
  },
  {
    key: 'stomach_digestive',
    title: 'Stomach & Digestive',
    desc: 'Abdominal pain, chronic acidity, reflux, bloating, or digestive upset.',
    symptoms: 'Abdominal pain · Acidity · Nausea',
    Icon: Activity,
  },
  {
    key: 'skin_hair',
    title: 'Skin & Hair',
    desc: 'Rashes, allergic flare-ups, eczema, acne, or scalp and hair thinning.',
    symptoms: 'Rashes · Eczema · Hair thinning',
    Icon: Sparkles,
  },
  {
    key: 'general_respiratory',
    title: 'General & Respiratory',
    desc: 'Persistent cough, wheezing, fever, fatigue, wounds, or primary checkups.',
    symptoms: 'Cough · Breathing · Fever & fatigue',
    Icon: Wind,
  },
];

export function LandingPage() {
  const { showToast } = useToast();
  const [summary, setSummary] = useState<LandingSummary | null>(null);
  const [loading, setLoading] = useState(true);

  // Contact form state
  const [contact, setContact] = useState({
    fullName: '',
    email: '',
    phone: '',
    subject: 'Patient Assistance',
    message: '',
  });
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<LandingSummary>('/api/landing-summary')
      .then((data) => setSummary(data))
      .catch(() => {
        showToast('Could not load hospital summary data.', 'error');
      })
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);
    if (contact.fullName.trim().length < 2) {
      setContactError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim())) {
      setContactError('Please enter a valid email address.');
      return;
    }
    if (contact.message.trim().length < 10) {
      setContactError('Please share at least 10 characters in your message.');
      return;
    }

    setContactSubmitting(true);
    try {
      await apiFetch('/api/contact', {
        method: 'POST',
        body: JSON.stringify(contact),
      });
      setContactSubmitted(true);
      setContact({ fullName: '', email: '', phone: '', subject: 'Patient Assistance', message: '' });
      showToast('Your message has been sent to our support desk.', 'success');
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setContactSubmitting(false);
    }
  };

  const helpline = summary?.settings.emergencyHelpline || '112';

  return (
    <div className="bg-[#F7FAFC]">
      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: 'easeOut' }}
            className="lg:col-span-7 flex flex-col justify-center"
          >
            <p className="text-sm font-semibold text-[#1769AA] tracking-tight mb-3">
              Hospital Discovery · Specialist Booking · Emergency Dispatch
            </p>
            <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] font-bold text-[#172B4D] leading-[1.1] tracking-tight mb-5">
              Your Health Journey Starts With The Right Doctor.
            </h1>
            <p className="text-base sm:text-lg text-[#4A5D7A] leading-relaxed max-w-2xl mb-8">
              AI-powered healthcare assistance to help you find the right hospital and specialist,
              and get help faster when it matters.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 mb-8">
              <Link
                to="/assessment"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] text-white text-sm sm:text-base font-semibold transition-colors shadow-sm whitespace-nowrap"
              >
                <span>Find Your Hospital</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <Link
                to="/emergency"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-red-50 text-[#DC2626] border border-red-200 text-sm sm:text-base font-semibold transition-colors whitespace-nowrap"
              >
                <Siren className="w-4 h-4" aria-hidden="true" />
                <span>Request Ambulance</span>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[#4A5D7A]">
              <span>Non-diagnostic clinical guidance</span>
              <span aria-hidden="true">·</span>
              <span>Live slot locking</span>
              <span aria-hidden="true">·</span>
              <span>Emergency helpline {helpline}</span>
            </div>
          </motion.div>

          {/* 3D Medical Sculpture Canvas */}
          <div className="lg:col-span-5 min-h-[320px] sm:min-h-[380px] lg:min-h-[420px]">
            <Suspense
              fallback={
                <div className="w-full h-full rounded-2xl bg-slate-200/70 animate-pulse border border-slate-200" />
              }
            >
              <HeroDNA3D />
            </Suspense>
          </div>
        </div>

        {/* Full-Width Hospital Platform Stats Strip */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Verified Partner Hospitals', value: summary ? String(summary.stats.hospitals) : '—', note: 'Sample network' },
            { label: 'Specialist Doctors', value: summary ? String(summary.stats.doctors) : '—', note: 'Live 7-day schedules' },
            { label: 'Clinical Departments', value: summary ? String(summary.stats.departments) : '—', note: 'Symptom-mapped' },
            { label: 'Dispatch-Ready Ambulances', value: summary ? String(summary.stats.ambulances) : '—', note: 'Hospital-operated fleet' },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-white rounded-xl border border-slate-200/80 px-5 py-4"
            >
              <div className="text-2xl sm:text-3xl font-bold text-[#172B4D] font-mono tabular-nums">
                {loading ? <span className="inline-block w-12 h-7 bg-slate-100 rounded animate-pulse" /> : stat.value}
              </div>
              <div className="text-sm font-medium text-[#172B4D] mt-1">{stat.label}</div>
              <div className="text-xs text-[#4A5D7A] mt-0.5">{stat.note}</div>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works (3 Steps) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-200/70">
        <div className="max-w-2xl mb-10">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#172B4D] tracking-tight">
            How SmartCare AI guides your visit
          </h2>
          <p className="text-[#4A5D7A] mt-2 text-base">
            A structured, transparent path from initial symptoms to confirmed care without clinical guesswork.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              step: '01.',
              title: 'Answer short symptom questions',
              body: 'Choose your health concern and answer 3–6 focused questions. Configurable red-flag checks screen immediately for urgent warning signs.',
            },
            {
              step: '02.',
              title: 'Compare nearby matched hospitals',
              body: 'Share your location or select a city to rank hospitals by distance, specialty fit, live 7-day doctor openings, and ICU/ambulance readiness.',
            },
            {
              step: '03.',
              title: 'Book directly or dispatch an ambulance',
              body: 'Reserve a verified time slot protected against double booking, or trigger a real-time hospital ambulance request in emergencies.',
            },
          ].map((item) => (
            <div
              key={item.step}
              className="bg-white rounded-2xl border border-slate-200/80 p-6 flex flex-col justify-between"
            >
              <div>
                <div className="text-sm font-mono font-semibold text-[#14B8A6] mb-3">{item.step}</div>
                <h3 className="text-lg font-bold text-[#172B4D] mb-2">{item.title}</h3>
                <p className="text-sm text-[#4A5D7A] leading-relaxed">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5 Health Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-200/70">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#172B4D] tracking-tight">
              Start by selecting a health area
            </h2>
            <p className="text-[#4A5D7A] mt-2 text-base">
              Pick the category closest to your symptoms to begin the guided hospital finder.
            </p>
          </div>
          <Link
            to="/assessment"
            className="text-sm font-semibold text-[#1769AA] hover:text-[#115287] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Open full symptom guide</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {HEALTH_CATEGORIES.map(({ key, title, desc, symptoms, Icon }) => (
            <TiltCard key={key}>
              <Link
                to={`/assessment?category=${key}`}
                className="block h-full bg-white rounded-2xl border border-slate-200/90 hover:border-[#1769AA]/50 p-6 transition-colors shadow-xs hover:shadow-md"
              >
                <div className="w-11 h-11 rounded-xl bg-[#1769AA]/10 text-[#1769AA] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-lg font-bold text-[#172B4D] mb-1.5">{title}</h3>
                <p className="text-sm text-[#4A5D7A] leading-relaxed mb-4">{desc}</p>
                <div className="text-xs font-medium text-[#1769AA] flex items-center justify-between pt-3 border-t border-slate-100">
                  <span>{symptoms}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </div>
              </Link>
            </TiltCard>
          ))}
        </div>
      </section>

      {/* Featured Hospitals */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-200/70">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-9">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#172B4D] tracking-tight">
              Featured hospitals
            </h2>
            <p className="text-[#4A5D7A] mt-2 text-base">
              Sample hospital directory demonstrating live slot availability, emergency capabilities, and department coverage.
            </p>
          </div>
          <Link
            to="/hospitals"
            className="text-sm font-semibold text-[#1769AA] hover:text-[#115287] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>Browse all hospitals &amp; map</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-80 rounded-2xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {(summary?.featuredHospitals ?? []).map((hospital) => (
              <TiltCard key={hospital.id}>
                <article className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden h-full flex flex-col hover:border-[#1769AA]/40 transition-colors shadow-xs">
                  <div className="aspect-16/9 w-full overflow-hidden bg-slate-100 relative">
                    <SafeImage
                      src={hospital.imageUrl}
                      alt={`${hospital.name} exterior`}
                      className="w-full h-full object-cover"
                      fallbackType="hospital"
                      fallbackLabel={hospital.name}
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#4A5D7A] mb-2">
                        <span className="font-semibold text-[#172B4D] tabular-nums">
                          {hospital.rating.toFixed(1)} ★ ({hospital.reviewCount})
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{hospital.city}</span>
                        {hospital.isSampleData && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Sample hospital data</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-xl font-bold text-[#172B4D] mb-2">
                        <Link to={`/hospitals/${hospital.slug}`} className="hover:text-[#1769AA] transition-colors">
                          {hospital.name}
                        </Link>
                      </h3>
                      <p className="text-sm text-[#4A5D7A] leading-relaxed mb-4 line-clamp-2">
                        {hospital.description}
                      </p>
                      <div className="text-xs text-[#4A5D7A] space-y-1.5 mb-5">
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#1769AA] shrink-0" aria-hidden="true" />
                          <span className="truncate">{hospital.address}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#172B4D] font-medium">
                          {hospital.hasEmergency && <span>24x7 Emergency</span>}
                          {hospital.hasIcu && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>ICU Available</span>
                            </>
                          )}
                          {hospital.hasAmbulance && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Hospital Ambulance</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                      <div className="text-xs text-[#4A5D7A]">
                        Consultation from{' '}
                        <span className="font-mono font-semibold text-[#172B4D] tabular-nums">
                          ₹{hospital.minFee || 600}
                        </span>
                      </div>
                      <Link
                        to={`/hospitals/${hospital.slug}`}
                        className="text-sm font-semibold text-[#1769AA] hover:text-[#115287] inline-flex items-center gap-1"
                      >
                        <span>View Doctors</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </article>
              </TiltCard>
            ))}
          </div>
        )}
      </section>

      {/* Why Choose SmartCare AI */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-200/70">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#172B4D] tracking-tight mb-3">
              Built for clinical clarity, not guesswork
            </h2>
            <p className="text-[#4A5D7A] leading-relaxed">
              Every recommendation shows why a hospital matched your symptoms, distance, and schedule—and every emergency flow prioritizes speed and honest dispatch updates.
            </p>
          </div>
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {[
              {
                Icon: ShieldCheck,
                title: 'Hospital-approved red-flag screening',
                text: 'Configurable emergency rules immediately surface national helpline numbers and one-tap ambulance requests when urgent symptoms appear.',
              },
              {
                Icon: Clock,
                title: 'Zero double-booked slots',
                text: 'Appointments are locked inside database transactions with unique slot constraints so confirmed times stay reliably yours.',
              },
              {
                Icon: MapPin,
                title: 'Transparent distance & specialty ranking',
                text: 'See exact kilometer distance, department coverage, fees, and next open slots side by side across up to 3 hospitals.',
              },
              {
                Icon: PhoneCall,
                title: 'Honest hospital ambulance dispatch',
                text: 'Real-time dispatch statuses reflect only confirmed hospital-entered driver and unit assignments—never fabricated GPS locations.',
              },
            ].map(({ Icon, title, text }) => (
              <div key={title} className="bg-white rounded-2xl border border-slate-200/80 p-5">
                <Icon className="w-5 h-5 text-[#14B8A6] mb-3" aria-hidden="true" />
                <h3 className="text-base font-bold text-[#172B4D] mb-1.5">{title}</h3>
                <p className="text-sm text-[#4A5D7A] leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-t border-slate-200/70">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#172B4D] tracking-tight mb-3">
              Hospital onboarding &amp; patient support
            </h2>
            <p className="text-[#4A5D7A] leading-relaxed mb-6">
              Need help coordinating an appointment or connecting your hospital to SmartCare AI? Reach our desk directly.
            </p>
            <div className="space-y-2.5 text-sm text-[#172B4D]">
              <p>
                <span className="text-[#4A5D7A]">Patient Desk:</span>{' '}
                <span className="font-mono tabular-nums">{summary?.settings.supportPhone || '+91-80-4000-1100'}</span>
              </p>
              <p>
                <span className="text-[#4A5D7A]">Email:</span>{' '}
                <span>{summary?.settings.supportEmail || 'support@smartcare-health.org'}</span>
              </p>
              <p>
                <span className="text-[#4A5D7A]">Life-Threatening Emergency:</span>{' '}
                <a href={`tel:${helpline}`} className="font-semibold text-[#DC2626] underline">
                  Call {helpline} immediately
                </a>
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-6 sm:p-8">
            {contactSubmitted ? (
              <div className="py-8 text-center">
                <CheckCircle2 className="w-10 h-10 text-[#14B8A6] mx-auto mb-3" aria-hidden="true" />
                <h3 className="text-lg font-bold text-[#172B4D] mb-1">Inquiry received</h3>
                <p className="text-sm text-[#4A5D7A] mb-5">
                  Our support coordinator will respond shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setContactSubmitted(false)}
                  className="px-4 py-2 text-sm font-semibold text-[#1769AA] hover:bg-[#1769AA]/10 rounded-lg"
                >
                  Send another message
                </button>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="block text-sm font-medium text-[#172B4D] mb-1">
                      Full Name
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      required
                      value={contact.fullName}
                      onChange={(e) => setContact({ ...contact, fullName: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#172B4D] focus:border-[#1769AA] focus:outline-none"
                      placeholder="Your name"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-sm font-medium text-[#172B4D] mb-1">
                      Email Address
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={contact.email}
                      onChange={(e) => setContact({ ...contact, email: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#172B4D] focus:border-[#1769AA] focus:outline-none"
                      placeholder="you@example.com"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-phone" className="block text-sm font-medium text-[#172B4D] mb-1">
                      Phone (optional)
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      value={contact.phone}
                      onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#172B4D] focus:border-[#1769AA] focus:outline-none"
                      placeholder="+91-98..."
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-subject" className="block text-sm font-medium text-[#172B4D] mb-1">
                      Topic
                    </label>
                    <select
                      id="contact-subject"
                      value={contact.subject}
                      onChange={(e) => setContact({ ...contact, subject: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#172B4D] bg-white focus:border-[#1769AA] focus:outline-none"
                    >
                      <option value="Patient Assistance">Patient Assistance</option>
                      <option value="Hospital Onboarding">Hospital Onboarding</option>
                      <option value="Ambulance Partnership">Ambulance Partnership</option>
                      <option value="Feedback">Platform Feedback</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="contact-message" className="block text-sm font-medium text-[#172B4D] mb-1">
                    Message
                  </label>
                  <textarea
                    id="contact-message"
                    rows={3}
                    required
                    value={contact.message}
                    onChange={(e) => setContact({ ...contact, message: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-[#172B4D] focus:border-[#1769AA] focus:outline-none"
                    placeholder="How can our team help you?"
                  />
                </div>
                {contactError && (
                  <p role="alert" className="text-sm text-[#DC2626] font-medium">
                    {contactError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={contactSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-[#1769AA] hover:bg-[#115287] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {contactSubmitting ? 'Sending...' : 'Send Inquiry'}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
