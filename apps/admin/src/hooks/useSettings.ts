import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';

export interface AppBanner {
  imageUrl: string;
  link?: string;
  isActive: boolean;
}

export interface MaintenanceHistoryEntry {
  _id?: string;
  action: 'ENABLED' | 'DISABLED' | 'UPDATED';
  previousConfig?: {
    maintenanceMode?: boolean;
    maintenanceTitle?: string;
    maintenanceMessage?: string;
    expectedRestorationMessage?: string;
    maintenanceIllustration?: string;
  };
  newConfig?: {
    maintenanceMode?: boolean;
    maintenanceTitle?: string;
    maintenanceMessage?: string;
    expectedRestorationMessage?: string;
    maintenanceIllustration?: string;
  };
  changedAt: string;
  changedBy?: string | null;
  changedByName: string;
}

export interface AppSettings {
  _id: string;
  appName: string;
  supportNumber: string;
  whatsappNumber: string;
  supportEmail: string;
  maintenanceMode: boolean;
  maintenanceTitle?: string;
  maintenanceMessage: string;
  expectedRestorationMessage?: string;
  maintenanceIllustration?: string;
  maintenanceUpdatedAt?: string | null;
  maintenanceUpdatedBy?: { _id: string; name: string; email?: string; role?: string } | null;
  maintenanceUpdatedByName?: string | null;
  maintenanceHistory?: MaintenanceHistoryEntry[];
  updatedAt?: string;
  updatedBy?: { _id: string; name: string; email?: string; role?: string } | null;
  minimumRecharge: number;
  maximumRecharge: number;
  banners?: AppBanner[];
  features: {
    bbps: boolean;
    aeps: boolean;
    dmt: boolean;
    insurance: boolean;
    pan: boolean;
  };
  appVersion: {
    latestVersion: string;
    minimumSupportedVersion: string;
    forceUpdate: boolean;
    playStoreUrl: string;
  };
}

export function useSettings() {
  return useQuery({
    queryKey: ['app-settings'],
    queryFn: async () => {
      const { data } = await api.get<{ success: boolean; data: AppSettings }>('/admin/settings');
      return data.data;
    },
    staleTime: 0,
    refetchOnWindowFocus: true,
  });
}

export function useUpdateSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Partial<AppSettings>) => {
      const idempotencyKey = `update_settings_${Date.now()}`;
      const { data } = await api.put<{ success: boolean; message?: string; data: AppSettings }>(
        '/admin/settings',
        payload,
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );

      if (!data?.success || !data?.data || typeof data.data.maintenanceMode !== 'boolean') {
        throw new Error(data?.message || 'Backend did not confirm the configuration update.');
      }

      // Re-fetch authoritative saved configuration from backend
      const freshRes = await api.get<{ success: boolean; data: AppSettings }>('/admin/settings');
      const confirmedSettings = freshRes.data?.data || data.data;
      queryClient.setQueryData(['app-settings'], confirmedSettings);

      return {
        putResponse: data,
        confirmedSettings,
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['app-settings'] });
    },
  });
}
