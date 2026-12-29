import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { toast } from 'sonner';

export type AnnouncementAudience = 'ALL_RETAILERS' | 'SELECTED_RETAILERS' | 'SELECTED_GROUPS';
export type AnnouncementPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type AnnouncementFrequency =
  | 'ONCE_PER_SESSION'
  | 'ONCE_PER_DAY'
  | 'EVERY_APP_LAUNCH'
  | 'UNTIL_DISMISSED';
export type AnnouncementStatus = 'DRAFT' | 'SCHEDULED' | 'ACTIVE' | 'INACTIVE' | 'EXPIRED';

export interface AnnouncementItem {
  _id: string;
  title: string;
  message: string;
  category: string;
  targetAudience: AnnouncementAudience;
  targetRetailers: Array<{ _id: string; name: string; retailerId?: string; phone?: string } | string>;
  targetGroups: string[];
  operator: string;
  priority: AnnouncementPriority;
  imageUrl?: string;
  actionLabel?: string;
  actionDestination?: string;
  displayFrequency: AnnouncementFrequency;
  isMandatory: boolean;
  isBlockingEmergency: boolean;
  status: AnnouncementStatus;
  effectiveStatus: AnnouncementStatus;
  startAt: string;
  expiresAt?: string | null;
  createdBy?: { _id: string; name: string; email?: string; role?: string } | string;
  createdByName: string;
  updatedBy?: { _id: string; name: string; email?: string; role?: string } | string;
  updatedByName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AnnouncementStats {
  total: number;
  active: number;
  scheduled: number;
  expired: number;
  draft: number;
  inactive: number;
}

export interface AnnouncementsResponse {
  success: boolean;
  data: AnnouncementItem[];
  stats: AnnouncementStats;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export function useAnnouncements({
  page = 1,
  limit = 20,
  search = '',
  status = 'all',
  category = 'all',
  operator = 'all',
  priority = 'all',
}: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  category?: string;
  operator?: string;
  priority?: string;
}) {
  return useQuery({
    queryKey: ['announcements', page, limit, search, status, category, operator, priority],
    queryFn: async () => {
      const { data } = await api.get<AnnouncementsResponse>('/admin/announcements', {
        params: { page, limit, search, status, category, operator, priority },
      });
      return data;
    },
    placeholderData: (prev) => prev,
  });
}

export function useCreateAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Partial<AnnouncementItem>) => {
      const idempotencyKey = `create_ann_${Date.now()}`;
      const { data } = await api.post<{ success: boolean; message: string; data: AnnouncementItem }>(
        '/admin/announcements',
        payload,
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Announcement created!');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to create announcement.');
    },
  });
}

export function useUpdateAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: Partial<AnnouncementItem> }) => {
      const { data } = await api.put<{ success: boolean; message: string; data: AnnouncementItem }>(
        `/admin/announcements/${id}`,
        payload
      );
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Announcement updated!');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update announcement.');
    },
  });
}

export function useToggleAnnouncementStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: 'ACTIVE' | 'INACTIVE' }) => {
      const { data } = await api.patch<{ success: boolean; message: string; data: AnnouncementItem }>(
        `/admin/announcements/${id}/status`,
        { status }
      );
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Announcement status updated!');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to update status.');
    },
  });
}

export function useDuplicateAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const idempotencyKey = `dup_ann_${id}_${Date.now()}`;
      const { data } = await api.post<{ success: boolean; message: string; data: AnnouncementItem }>(
        `/admin/announcements/${id}/duplicate`,
        {},
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Announcement duplicated!');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to duplicate announcement.');
    },
  });
}

export function useDeleteAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.delete<{ success: boolean; message: string }>(
        `/admin/announcements/${id}`
      );
      return data;
    },
    onSuccess: (data) => {
      toast.success(data.message || 'Announcement deleted!');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to delete announcement.');
    },
  });
}
