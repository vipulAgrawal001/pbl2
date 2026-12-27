import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PhoneCall, ShieldAlert, CheckCircle2, Truck, MapPin, RefreshCw } from 'lucide-react';
import { apiFetch, getDispatchWebSocketUrl } from '../lib/api';
import type { AmbulanceRequest, AmbulanceStatus } from '../types';

const STATUS_STEPS: Array<{ key: AmbulanceStatus; label: string; desc: string }> = [
  { key: 'requested', label: 'Requested', desc: 'Alert logged in hospital dispatch queue' },
  { key: 'accepted', label: 'Accepted', desc: 'Hospital dispatch acknowledged request' },
  { key: 'dispatched', label: 'Dispatched', desc: 'Ambulance unit & driver assigned by hospital' },
  { key: 'arrived', label: 'Arrived', desc: 'Ambulance confirmed arrival at pickup location' },
  { key: 'completed', label: 'Completed', desc: 'Emergency transfer completed' },
];

export function AmbulanceTrackPage() {
  const { code } = useParams<{ code: string }>();
  const [request, setRequest] = useState<AmbulanceRequest | null>(null);
  const [helpline, setHelpline] = useState('112');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRequest = async () => {
    if (!code) return;
    try {
      const res = await apiFetch<{ request: AmbulanceRequest; emergencyHelpline: string }>(
        `/api/ambulance/track/${code}`
      );
      setRequest(res.request);
      setHelpline(res.emergencyHelpline || '112');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request not found.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRequest();
  }, [code]);

  // Real-time WebSocket subscription for hospital dispatch status updates
  useEffect(() => {
    if (!request?.requestCode) return;
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(getDispatchWebSocketUrl());
      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: 'subscribe', room: `request:${request.requestCode}` }));
      };
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data) as { event?: string; payload?: AmbulanceRequest };
          if (msg.event === 'ambulance:updated' && msg.payload) {
            setRequest(msg.payload);
          }
        } catch {
          // ignore malformed event
        }
      };
    } catch {
      // Fallback refresh button remains available
    }
    return () => {
      ws?.close();
    };
  }, [request?.requestCode]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !request) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="text-xl font-bold text-[#172B4D] mb-2">Ambulance request not found</h1>
        <p className="text-sm text-[#4A5D7A] mb-5">{error}</p>
        <Link to="/emergency" className="text-sm font-semibold text-[#DC2626] underline">
          Return to Emergency Ambulance Form
        </Link>
      </div>
    );
  }

  const currentIdx = STATUS_STEPS.findIndex((s) => s.key === request.status);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8">
      {/* Permanent life-threatening callout */}
      <div
        role="alert"
        className="rounded-2xl bg-[#DC2626] text-white p-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <ShieldAlert className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>If this is life-threatening, call {helpline} immediately.</span>
        </div>
        <a
          href={`tel:${helpline}`}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#DC2626] text-xs font-bold whitespace-nowrap"
        >
          <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Call {helpline}</span>
        </a>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
          <div>
            <div className="text-xs font-mono font-semibold text-[#DC2626]">
              Request ID: {request.requestCode}
            </div>
            <h1 className="text-2xl font-bold text-[#172B4D] mt-1">
              Status: <span className="capitalize">{request.status}</span>
            </h1>
            <p className="text-xs text-[#4A5D7A] mt-1">
              Updated directly by {request.hospitalName} dispatch desk in real time.
            </p>
          </div>
          <button
            type="button"
            onClick={loadRequest}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-[#172B4D] hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Status Step Timeline */}
        {request.status === 'cancelled' ? (
          <div className="rounded-xl bg-slate-100 border border-slate-200 p-4 text-sm text-[#172B4D]">
            This ambulance request was marked as <strong>cancelled</strong>. If you still need help, call{' '}
            <a href={`tel:${helpline}`} className="font-bold text-[#DC2626] underline">
              {helpline}
            </a>{' '}
            or submit a new request.
          </div>
        ) : (
          <ol className="space-y-3">
            {STATUS_STEPS.map((st, idx) => {
              const done = idx <= currentIdx;
              const isCurrent = idx === currentIdx;
              return (
                <li
                  key={st.key}
                  className={`flex items-start gap-3 p-3 rounded-xl border ${
                    isCurrent
                      ? 'border-[#1769AA] bg-[#1769AA]/[0.04]'
                      : done
                      ? 'border-teal-200 bg-teal-50/40'
                      : 'border-slate-100 bg-white opacity-60'
                  }`}
                >
                  <CheckCircle2
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      done ? 'text-[#14B8A6]' : 'text-slate-300'
                    }`}
                    aria-hidden="true"
                  />
                  <div>
                    <div className="text-sm font-bold text-[#172B4D]">{st.label}</div>
                    <div className="text-xs text-[#4A5D7A]">{st.desc}</div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {/* Hospital Contact & Assigned Ambulance (only hospital-entered data, never fake GPS/ETA) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
          <div className="rounded-xl bg-[#F7FAFC] border border-slate-200 p-4">
            <div className="text-xs font-semibold text-[#4A5D7A] uppercase tracking-wider mb-2">
              Assigned Hospital Desk
            </div>
            <div className="font-bold text-sm text-[#172B4D]">{request.hospitalName}</div>
            <div className="text-xs text-[#4A5D7A] mt-1">{request.hospitalAddress}</div>
            <a
              href={`tel:${request.hospitalEmergencyPhone || request.hospitalPhone}`}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1769AA] hover:bg-[#115287] text-white text-xs font-semibold"
            >
              <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Call Hospital ({request.hospitalEmergencyPhone || request.hospitalPhone})</span>
            </a>
          </div>

          <div className="rounded-xl bg-[#F7FAFC] border border-slate-200 p-4">
            <div className="text-xs font-semibold text-[#4A5D7A] uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
              <span>Hospital-Assigned Unit &amp; Driver</span>
            </div>
            {request.assignedVehicleNumber ? (
              <div className="space-y-1 text-sm text-[#172B4D]">
                <div className="font-mono font-bold">
                  {request.assignedVehicleNumber}{' '}
                  {request.assignedAmbulanceType ? `(${request.assignedAmbulanceType})` : ''}
                </div>
                <div>Driver: {request.assignedDriverName}</div>
                {request.assignedDriverPhone && (
                  <a
                    href={`tel:${request.assignedDriverPhone}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1769AA] underline mt-1"
                  >
                    <PhoneCall className="w-3 h-3" /> Call Driver ({request.assignedDriverPhone})
                  </a>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#4A5D7A] leading-relaxed">
                Waiting for the hospital dispatcher to assign an ambulance unit and driver. Only confirmed hospital-entered details appear here—live vehicle GPS tracking is not simulated.
              </p>
            )}
          </div>
        </div>

        {/* Pickup & Request Summary */}
        <div className="text-xs text-[#4A5D7A] pt-3 border-t border-slate-100 space-y-1">
          <div className="flex items-start gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#1769AA] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong className="text-[#172B4D]">Pickup:</strong> {request.pickupAddress}
            </span>
          </div>
          <div>
            <strong className="text-[#172B4D]">Emergency Type:</strong> {request.emergencyType} ·{' '}
            <strong className="text-[#172B4D]">Patient:</strong> {request.patientName} ({request.patientPhone})
          </div>
        </div>
      </div>
    </div>
  );
}
