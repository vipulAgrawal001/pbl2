import React, { createContext, useContext, useState, useCallback } from 'react';
import type { RankedHospital } from '../types';

interface CompareContextValue {
  items: RankedHospital[];
  toggleCompare: (hospital: RankedHospital) => 'added' | 'removed' | 'limit';
  removeCompare: (hospitalId: string) => void;
  clearCompare: () => void;
  isSelected: (hospitalId: string) => boolean;
}

const CompareContext = createContext<CompareContextValue | null>(null);

const STORAGE_KEY = 'smartcare_compare_items';

function loadInitialItems(): RankedHospital[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
  } catch {
    return [];
  }
}

export function CompareProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<RankedHospital[]>(loadInitialItems);

  const persist = (next: RankedHospital[]) => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const toggleCompare = useCallback((hospital: RankedHospital): 'added' | 'removed' | 'limit' => {
    let outcome: 'added' | 'removed' | 'limit' = 'added';
    setItems((prev) => {
      const exists = prev.some((h) => h.id === hospital.id);
      if (exists) {
        outcome = 'removed';
        const next = prev.filter((h) => h.id !== hospital.id);
        persist(next);
        return next;
      }
      if (prev.length >= 3) {
        outcome = 'limit';
        return prev;
      }
      outcome = 'added';
      const next = [...prev, hospital];
      persist(next);
      return next;
    });
    return outcome;
  }, []);

  const removeCompare = useCallback((hospitalId: string) => {
    setItems((prev) => {
      const next = prev.filter((h) => h.id !== hospitalId);
      persist(next);
      return next;
    });
  }, []);

  const clearCompare = useCallback(() => {
    setItems([]);
    persist([]);
  }, []);

  const isSelected = useCallback(
    (hospitalId: string) => items.some((h) => h.id === hospitalId),
    [items]
  );

  return (
    <CompareContext.Provider
      value={{ items, toggleCompare, removeCompare, clearCompare, isSelected }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare(): CompareContextValue {
  const ctx = useContext(CompareContext);
  if (!ctx) throw new Error('useCompare must be used inside CompareProvider');
  return ctx;
}
