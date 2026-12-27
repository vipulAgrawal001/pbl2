import { Link } from 'react-router-dom';
import { PhoneCall } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-white border-t border-slate-200 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Clinical Medical Disclaimer */}
        <div className="rounded-xl bg-[#F7FAFC] border border-slate-200/90 p-5 mb-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="text-sm text-[#4A5D7A] leading-relaxed max-w-3xl">
            <strong className="text-[#172B4D] font-semibold">Medical Disclaimer:</strong>{' '}
            SmartCare AI provides symptom-based department guidance and hospital discovery only.
            It does not diagnose medical conditions and is not a substitute for professional medical
            advice, diagnosis, or treatment. Sample hospital, doctor, and ambulance records are
            clearly marked as sample data until replaced by partner hospital feeds.
          </div>
          <a
            href="tel:112"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#DC2626] hover:text-[#B91C1C] whitespace-nowrap shrink-0"
          >
            <PhoneCall className="w-4 h-4" aria-hidden="true" />
            <span>Emergency Helpline: 112</span>
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-slate-200/80">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5 text-lg font-bold text-[#172B4D] mb-3">
              <span
                className="w-7 h-7 rounded-md bg-[#1769AA] text-white flex items-center justify-center font-extrabold text-sm"
                aria-hidden="true"
              >
                +
              </span>
              <span>SmartCare AI</span>
            </div>
            <p className="text-sm text-[#4A5D7A] max-w-md leading-relaxed">
              Helping patients reach the right hospital, qualified specialist, and verified
              emergency ambulance dispatch faster and more transparently.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#172B4D] mb-3">Patient Services</h3>
            <ul className="space-y-2 text-sm text-[#4A5D7A]">
              <li>
                <Link to="/assessment" className="hover:text-[#1769AA] transition-colors">
                  Symptom Assessment
                </Link>
              </li>
              <li>
                <Link to="/hospitals" className="hover:text-[#1769AA] transition-colors">
                  Find Hospitals &amp; Map
                </Link>
              </li>
              <li>
                <Link to="/compare" className="hover:text-[#1769AA] transition-colors">
                  Compare Hospitals
                </Link>
              </li>
              <li>
                <Link to="/emergency" className="hover:text-[#DC2626] transition-colors font-medium">
                  Request Ambulance
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#172B4D] mb-3">Portals</h3>
            <ul className="space-y-2 text-sm text-[#4A5D7A]">
              <li>
                <Link to="/dashboard" className="hover:text-[#1769AA] transition-colors">
                  Patient Dashboard
                </Link>
              </li>
              <li>
                <Link to="/doctor-portal" className="hover:text-[#1769AA] transition-colors">
                  Doctor Schedule View
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-[#1769AA] transition-colors">
                  Hospital Admin &amp; Dispatch
                </Link>
              </li>
              <li>
                <Link to="/super-admin" className="hover:text-[#1769AA] transition-colors">
                  Platform Super Admin
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#4A5D7A]">
          <p>&copy; {new Date().getFullYear()} SmartCare AI Healthcare Platform. All rights reserved.</p>
          <p className="tabular-nums">24x7 Patient Support: +91-80-4000-1100 · support@smartcare-health.org</p>
        </div>
      </div>
    </footer>
  );
}
