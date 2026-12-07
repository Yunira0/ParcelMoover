import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useAuth } from '@/lib/auth';
import type { Parcel } from '@/hub/lib/types';

type ScanValue = {
  parcels: Parcel[];
  add: (parcel: Parcel) => void;
  has: (id: string) => boolean;
  remove: (ids: string[]) => void;
  clear: () => void;
};

const ScanContext = createContext<ScanValue | null>(null);

/** The parcels scanned in this round, shared by the scanner and the Scanned page. */
export function ScanProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  // A new login starts with an empty scan list.
  useEffect(() => setParcels([]), [user?.id]);

  const add = useCallback((parcel: Parcel) => {
    setParcels((current) => (current.some((p) => p.id === parcel.id) ? current : [...current, parcel]));
  }, []);
  const has = useCallback((id: string) => parcels.some((p) => p.id === id), [parcels]);
  const remove = useCallback((ids: string[]) => setParcels((current) => current.filter((p) => !ids.includes(p.id))), []);
  const clear = useCallback(() => setParcels([]), []);

  const value = useMemo(() => ({ parcels, add, has, remove, clear }), [parcels, add, has, remove, clear]);
  return <ScanContext.Provider value={value}>{children}</ScanContext.Provider>;
}

export function useScan() {
  const value = useContext(ScanContext);
  if (!value) throw new Error('useScan must be used inside ScanProvider');
  return value;
}
