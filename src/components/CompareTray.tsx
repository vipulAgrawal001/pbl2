import { Link, useLocation } from 'react-router-dom';
import { Scale, X, ArrowRight } from 'lucide-react';
import { useCompare } from '../context/CompareContext';

export function CompareTray() {
  const { items, removeCompare, clearCompare } = useCompare();
  const location = useLocation();

  if (items.length === 0 || location.pathname === '/compare' || location.pathname.startsWith('/emergency')) {
    return null;
  }

  return (
    <aside
      aria-label="Hospital comparison tray"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-2rem)] max-w-4xl bg-white border border-slate-200 shadow-xl rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-center gap-3 overflow-x-auto">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#1769AA] whitespace-nowrap shrink-0">
          <Scale className="w-4 h-4" aria-hidden="true" />
          <span className="tabular-nums">Compare ({items.length}/3)</span>
        </div>
        <div className="flex items-center gap-2">
          {items.map((h) => (
            <div
              key={h.id}
              className="inline-flex items-center gap-1.5 bg-[#F7FAFC] border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-[#172B4D] whitespace-nowrap"
            >
              <span className="max-w-[140px] truncate font-medium">{h.name}</span>
              <button
                type="button"
                onClick={() => removeCompare(h.id)}
                aria-label={`Remove ${h.name} from comparison`}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={clearCompare}
          className="text-xs font-medium text-[#4A5D7A] hover:text-[#172B4D] px-2.5 py-2 rounded-lg"
        >
          Clear
        </button>
        <Link
          to="/compare"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1769AA] hover:bg-[#115287] text-white text-xs font-semibold transition-colors whitespace-nowrap"
        >
          <span>Compare Now</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </aside>
  );
}
