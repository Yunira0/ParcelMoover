import api from '../utils/api';

export const CARRIER_HANDOFF_TIMEOUT_MS = 120_000;

// NCM (Nepal Can Move) — the 3PL that carries outside-valley parcels.

export interface NcmBranch {
  name: string;
  code?: string;
  district?: string;
  region?: string;
}

export interface NcmHandoffResult {
  parcelId: string;
  trackingId: string;
  success: boolean;
  ncmOrderId?: number;
  alreadyHandedOff?: boolean;
  branch?: string;
  error?: string;
}

export const handoffToNcm = async (
  parcelIds: string[],
): Promise<{ success: boolean; message: string; data: NcmHandoffResult[] }> => {
  // One NCM call per parcel, each up to 10s server-side: the default 20s cuts it off.
  const response = await api.post('/ncm/handoff', { parcelIds }, { timeout: CARRIER_HANDOFF_TIMEOUT_MS });
  return response.data;
};
