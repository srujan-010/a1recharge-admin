"use client";

import { useState } from "react";
import {
  Megaphone,
  Plus,
  Search,
  RotateCcw,
  Eye,
  Pencil,
  Copy,
  Power,
  PowerOff,
  Trash2,
  Loader2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Radio,
  Smartphone,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import {
  useAnnouncements,
  useCreateAnnouncement,
  useUpdateAnnouncement,
  useToggleAnnouncementStatus,
  useDuplicateAnnouncement,
  useDeleteAnnouncement,
  AnnouncementItem,
  AnnouncementAudience,
  AnnouncementPriority,
  AnnouncementFrequency,
  AnnouncementStatus,
} from "@/hooks/useAnnouncements";
import { useRetailersList } from "@/hooks/useRetailers";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const DEFAULT_CATEGORIES = [
  "General Announcement",
  "Service Unavailable",
  "Recharge Plan Update",
  "Maintenance Notice",
  "Payment Update",
  "Emergency Alert",
];

const DEFAULT_OPERATORS = [
  "All Operators",
  "Jio",
  "Airtel",
  "Vi",
  "BSNL",
  "Tata Play",
  "Dish TV",
  "Videocon D2H",
  "Sun Direct",
];

const OPERATOR_LOGO_MAP: Record<string, string> = {
  Jio: "https://res.cloudinary.com/dixbhnqnf/image/upload/v1795887697/jiologo_zjyrmz.jpg",
  Airtel: "https://res.cloudinary.com/dixbhnqnf/image/upload/v1795887698/airtellogo_zkdtst.jpg",
  Vi: "https://res.cloudinary.com/dixbhnqnf/image/upload/v1795887697/vilogo_xljxmw.jpg",
  BSNL: "https://res.cloudinary.com/dixbhnqnf/image/upload/v1795888563/bsnllogo_bsyasg.jpg",
  "Tata Play": "https://res.cloudinary.com/dixbhnqnf/image/upload/v1795892080/Tata_Sky_Satellite_Logo_rap0sk.png",
  "Dish TV": "https://res.cloudinary.com/dixbhnqnf/image/upload/v1795887697/dishtvlogojpg_knnvbu.jpg",
  "Sun Direct": "https://res.cloudinary.com/dixbhnqnf/image/upload/v1795887697/sundirectlogo_pprjm3.jpg",
  "Videocon D2H": "https://res.cloudinary.com/dixbhnqnf/image/upload/v1795887697/videoconlogojpg_c0yjws.jpg",
};

const RETAILER_GROUPS = ["PERSONAL", "BUSINESS", "RETAILER", "DISTRIBUTOR"];

const ACTION_DESTINATIONS = [
  { label: "None", value: "" },
  { label: "Dashboard", value: "/shell/dashboard" },
  { label: "Mobile Recharge", value: "/recharge/mobile" },
  { label: "DTH Recharge", value: "/recharge/dth" },
  { label: "Wallet Top-up", value: "/shell/wallet/topup" },
  { label: "Wallet Statement", value: "/shell/wallet/statement" },
  { label: "Support", value: "/support" },
];

function formatISTDateTime(value?: string | null): string {
  if (!value) return "No Expiry";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "—";
  const datePart = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
  const timePart = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(d);
  return `${datePart}, ${timePart}`;
}

function toDatetimeLocalInput(value?: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

interface FormState {
  title: string;
  message: string;
  category: string;
  customCategory: string;
  targetAudience: AnnouncementAudience;
  targetRetailers: string[];
  targetGroups: string[];
  operator: string;
  customOperator: string;
  priority: AnnouncementPriority;
  imageUrl: string;
  actionLabel: string;
  actionDestination: string;
  displayFrequency: AnnouncementFrequency;
  isMandatory: boolean;
  isBlockingEmergency: boolean;
  status: AnnouncementStatus;
  startAt: string;
  expiresAt: string;
}

function getInitialFormState(): FormState {
  return {
    title: "",
    message: "",
    category: "General Announcement",
    customCategory: "",
    targetAudience: "ALL_RETAILERS",
    targetRetailers: [],
    targetGroups: ["PERSONAL", "BUSINESS"],
    operator: "All Operators",
    customOperator: "",
    priority: "MEDIUM",
    imageUrl: "",
    actionLabel: "",
    actionDestination: "",
    displayFrequency: "ONCE_PER_DAY",
    isMandatory: false,
    isBlockingEmergency: false,
    status: "ACTIVE",
    startAt: toDatetimeLocalInput(new Date().toISOString()),
    expiresAt: "",
  };
}

export default function AnnouncementsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [operatorFilter, setOperatorFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnnouncementItem | null>(null);
  const [viewingItem, setViewingItem] = useState<AnnouncementItem | null>(null);
  const [deletingItem, setDeletingItem] = useState<AnnouncementItem | null>(null);
  const [retailerSearch, setRetailerSearch] = useState("");
  const [mobileTab, setMobileTab] = useState<"form" | "preview">("form");
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(getInitialFormState);

  const { data: response, isLoading } = useAnnouncements({
    page,
    limit: 15,
    search,
    status: statusFilter,
    category: categoryFilter,
    operator: operatorFilter,
    priority: priorityFilter,
  });

  const { data: retailersRes } = useRetailersList(1, 50, retailerSearch);
  const createMutation = useCreateAnnouncement();
  const updateMutation = useUpdateAnnouncement();
  const toggleStatusMutation = useToggleAnnouncementStatus();
  const duplicateMutation = useDuplicateAnnouncement();
  const deleteMutation = useDeleteAnnouncement();

  const stats = response?.stats || { total: 0, active: 0, scheduled: 0, expired: 0, draft: 0, inactive: 0 };
  const items = response?.data || [];
  const pagination = response?.pagination || { page: 1, limit: 15, total: 0, pages: 1 };

  const effectiveCategory = form.category === "__custom__" ? form.customCategory.trim() || "General Announcement" : form.category;
  const effectiveOperator = form.operator === "__custom__" ? form.customOperator.trim() || "All Operators" : form.operator;

  const openCreateModal = () => {
    setEditingItem(null);
    setForm(getInitialFormState());
    setFormError(null);
    setMobileTab("form");
    setIsFormOpen(true);
  };

  const openEditModal = (item: AnnouncementItem) => {
    setEditingItem(item);
    setFormError(null);
    setMobileTab("form");
    const isKnownCat = DEFAULT_CATEGORIES.includes(item.category);
    const isKnownOp = DEFAULT_OPERATORS.includes(item.operator);
    setForm({
      title: item.title,
      message: item.message,
      category: isKnownCat ? item.category : "__custom__",
      customCategory: isKnownCat ? "" : item.category,
      targetAudience: item.targetAudience,
      targetRetailers: (item.targetRetailers || []).map((r) => (typeof r === "string" ? r : r._id)),
      targetGroups: item.targetGroups || [],
      operator: isKnownOp ? item.operator : "__custom__",
      customOperator: isKnownOp ? "" : item.operator,
      priority: item.priority,
      imageUrl: item.imageUrl || "",
      actionLabel: item.actionLabel || "",
      actionDestination: item.actionDestination || "",
      displayFrequency: item.displayFrequency,
      isMandatory: Boolean(item.isMandatory),
      isBlockingEmergency: Boolean(item.isBlockingEmergency),
      status: item.effectiveStatus === "EXPIRED" ? "INACTIVE" : item.status,
      startAt: toDatetimeLocalInput(item.startAt),
      expiresAt: toDatetimeLocalInput(item.expiresAt),
    });
    setIsFormOpen(true);
  };

  const handleSubmitForm = () => {
    setFormError(null);
    if (!form.title.trim()) {
      setFormError("Announcement Title is required.");
      return;
    }
    if (!form.message.trim()) {
      setFormError("Announcement Description is required.");
      return;
    }
    if (form.startAt && form.expiresAt && new Date(form.expiresAt) <= new Date(form.startAt)) {
      setFormError("Expiry Date & Time must be later than Start Date & Time.");
      return;
    }

    const payload: any = {
      title: form.title,
      message: form.message,
      category: effectiveCategory,
      targetAudience: form.targetAudience,
      targetRetailers: form.targetAudience === "SELECTED_RETAILERS" ? form.targetRetailers : [],
      targetGroups: form.targetAudience === "SELECTED_GROUPS" ? form.targetGroups : [],
      operator: effectiveOperator,
      priority: form.priority,
      imageUrl: form.imageUrl,
      actionLabel: form.actionLabel,
      actionDestination: form.actionDestination,
      displayFrequency: form.displayFrequency,
      isMandatory: form.isMandatory,
      isBlockingEmergency: form.isBlockingEmergency,
      status: form.status,
      startAt: form.startAt ? new Date(form.startAt).toISOString() : new Date().toISOString(),
      expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
    };

    if (editingItem) {
      updateMutation.mutate(
        { id: editingItem._id, payload },
        { onSuccess: () => setIsFormOpen(false) }
      );
    } else {
      createMutation.mutate(payload, {
        onSuccess: () => setIsFormOpen(false),
      });
    }
  };

  const getStatusBadge = (st: AnnouncementStatus) => {
    switch (st) {
      case "ACTIVE":
        return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-400 dark:border-emerald-800";
      case "SCHEDULED":
        return "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-400 dark:border-blue-800";
      case "EXPIRED":
        return "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700";
      case "DRAFT":
        return "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-400 dark:border-amber-800";
      default:
        return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-400 dark:border-rose-800";
    }
  };

  const getPriorityBadge = (p: AnnouncementPriority) => {
    switch (p) {
      case "CRITICAL":
        return "bg-red-100 text-red-700 border-red-300 dark:bg-red-950/70 dark:text-red-300 dark:border-red-800";
      case "HIGH":
        return "bg-orange-100 text-orange-700 border-orange-300 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800";
      case "MEDIUM":
        return "bg-blue-100 text-blue-700 border-blue-300 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800";
      default:
        return "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
    }
  };

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-16 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader
          title="Announcements & Alerts"
          description="Publish targeted in-app popups, operator updates, and emergency notices to the Flutter Retailer App."
        />
        <Button onClick={openCreateModal} className="bg-blue-600 hover:bg-blue-700 text-white shadow-sm">
          <Plus className="w-4 h-4 mr-2" />
          Create Announcement
        </Button>
      </div>

      {/* 1. Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Total Announcements</span>
            <Megaphone className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">{stats.total}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Active</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600 mt-2">{stats.active}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Scheduled</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-extrabold text-blue-600 mt-2">{stats.scheduled}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Expired</span>
            <AlertTriangle className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-600 dark:text-slate-300 mt-2">{stats.expired}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 uppercase">
            <span>Drafts</span>
            <FileText className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-extrabold text-amber-600 mt-2">{stats.draft}</div>
        </div>
      </div>

      {/* 2. Filters Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search title, message, operator..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-9 h-9 text-xs"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
        >
          <option value="all">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="SCHEDULED">Scheduled</option>
          <option value="EXPIRED">Expired</option>
          <option value="DRAFT">Draft</option>
          <option value="INACTIVE">Inactive</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
        >
          <option value="all">All Categories</option>
          {DEFAULT_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={operatorFilter}
          onChange={(e) => {
            setOperatorFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
        >
          <option value="all">All Operators</option>
          {DEFAULT_OPERATORS.filter((o) => o !== "All Operators").map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(1);
          }}
          className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs font-medium"
        >
          <option value="all">All Priorities</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSearch("");
            setStatusFilter("all");
            setCategoryFilter("all");
            setOperatorFilter("all");
            setPriorityFilter("all");
            setPage(1);
          }}
          className="h-9 text-xs"
        >
          <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Reset
        </Button>
      </div>

      {/* 3. Management Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xs overflow-hidden">
        {isLoading ? (
          <div className="py-16 text-center space-y-2">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600 mx-auto" />
            <p className="text-xs text-slate-400">Loading announcements...</p>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center space-y-2">
            <Megaphone className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">No Announcements Found</h3>
            <p className="text-xs text-slate-400">Create your first announcement to notify retailers inside the app.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50/70 dark:bg-slate-950 text-slate-500 uppercase font-bold text-[11px] tracking-wider border-b border-slate-200 dark:border-slate-800">
                    <th className="py-3 px-4">Announcement Title</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Target Operator</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Start Date</th>
                    <th className="py-3 px-4">Expiry Date</th>
                    <th className="py-3 px-4">Created By</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {items.map((item) => {
                    const effStatus = item.effectiveStatus || item.status;
                    return (
                      <tr key={item._id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-3.5 px-4 max-w-[260px]">
                          <div className="font-bold text-slate-900 dark:text-white truncate">{item.title}</div>
                          <div className="text-[11px] text-slate-400 truncate">{item.message}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                          {item.category}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                            <Radio className="w-3 h-3 text-blue-500" />
                            {item.operator || "All Operators"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getPriorityBadge(item.priority)}`}>
                            {item.priority}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getStatusBadge(effStatus)}`}>
                            {effStatus}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {formatISTDateTime(item.startAt)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {formatISTDateTime(item.expiresAt)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-slate-700 dark:text-slate-300">
                          {item.createdByName || "Super Admin"}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => setViewingItem(item)}
                              title="View"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => openEditModal(item)}
                              title="Edit"
                              className="p-1.5 rounded-lg border border-blue-200 dark:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-950/40 text-blue-600 dark:text-blue-400"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => duplicateMutation.mutate(item._id)}
                              title="Duplicate"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {effStatus === "ACTIVE" || effStatus === "SCHEDULED" ? (
                              <button
                                onClick={() => toggleStatusMutation.mutate({ id: item._id, status: "INACTIVE" })}
                                title="Deactivate"
                                className="p-1.5 rounded-lg border border-amber-200 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-amber-600 dark:text-amber-400"
                              >
                                <PowerOff className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                onClick={() => toggleStatusMutation.mutate({ id: item._id, status: "ACTIVE" })}
                                title="Activate"
                                className="p-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400"
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => setDeletingItem(item)}
                              title="Delete"
                              className="p-1.5 rounded-lg border border-rose-200 dark:border-rose-800 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>
                Showing {items.length} of {pagination.total} announcements
              </span>
              <div className="flex items-center gap-1">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2.5 font-bold">{page} / {pagination.pages}</span>
                <button
                  disabled={page >= pagination.pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="p-1.5 rounded-md border border-slate-200 dark:border-slate-800 disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 4. Create / Edit Modal with Live Mobile Preview */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="w-[95vw] max-w-[950px] sm:max-w-[950px] max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-0 overflow-hidden shadow-2xl">
          <DialogHeader className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
            <DialogTitle className="text-lg font-bold text-slate-900 dark:text-white">
              {editingItem ? "Edit Announcement" : "Create Announcement"}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Configure the announcement details and preview how it appears inside the Flutter Retailer App.
            </DialogDescription>
            {/* Mobile Tab Switcher */}
            <div className="flex lg:hidden gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMobileTab("form")}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  mobileTab === "form"
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                Announcement Form
              </button>
              <button
                type="button"
                onClick={() => setMobileTab("preview")}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  mobileTab === "preview"
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700"
                }`}
              >
                Live Preview
              </button>
            </div>
          </DialogHeader>

          <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* Left Column (~60%): Scrollable Announcement Form */}
            <div className={`lg:col-span-7 overflow-y-auto overflow-x-hidden p-6 space-y-4 text-xs ${mobileTab === "preview" ? "hidden lg:block" : "block"}`}>
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-900 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              {/* Row 1: Announcement Title (full width) */}
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Announcement Title <span className="text-red-500">*</span>
                </label>
                <Input
                  placeholder="e.g. Jio Recharge Plan Update"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="h-10 text-xs"
                />
              </div>

              {/* Row 2: Announcement Description (full width) */}
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Announcement Description <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Important Notice: Jio ₹299 and ₹319 recharge plans are currently unavailable..."
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-3 py-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Row 3: Notification Category & Target Operator */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Notification Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                  >
                    {DEFAULT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                    <option value="__custom__">+ Custom Category</option>
                  </select>
                  {form.category === "__custom__" && (
                    <Input
                      placeholder="Enter custom category"
                      value={form.customCategory}
                      onChange={(e) => setForm({ ...form, customCategory: e.target.value })}
                      className="mt-2 h-9 text-xs"
                    />
                  )}
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Target Operator</label>
                  <select
                    value={form.operator}
                    onChange={(e) => {
                      const nextOp = e.target.value;
                      const mappedLogo = OPERATOR_LOGO_MAP[nextOp] || "";
                      setForm({
                        ...form,
                        operator: nextOp,
                        imageUrl: mappedLogo || (nextOp === "All Operators" ? "" : form.imageUrl),
                      });
                    }}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                  >
                    {DEFAULT_OPERATORS.map((op) => (
                      <option key={op} value={op}>{op}</option>
                    ))}
                    <option value="__custom__">+ Custom Operator</option>
                  </select>
                  {form.operator === "__custom__" && (
                    <Input
                      placeholder="Enter custom operator"
                      value={form.customOperator}
                      onChange={(e) => setForm({ ...form, customOperator: e.target.value })}
                      className="mt-2 h-9 text-xs"
                    />
                  )}
                </div>
              </div>

              {/* Row 4: Priority, Display Frequency, Publish Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value as AnnouncementPriority })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Display Frequency</label>
                  <select
                    value={form.displayFrequency}
                    onChange={(e) => setForm({ ...form, displayFrequency: e.target.value as AnnouncementFrequency })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="ONCE_PER_SESSION">Once per session</option>
                    <option value="ONCE_PER_DAY">Once per day</option>
                    <option value="EVERY_APP_LAUNCH">Every app launch</option>
                    <option value="UNTIL_DISMISSED">Until dismissed</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Publish Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as AnnouncementStatus })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                  >
                    <option value="ACTIVE">Active (Publish / Schedule)</option>
                    <option value="DRAFT">Draft</option>
                    <option value="INACTIVE">Inactive</option>
                  </select>
                </div>
              </div>

              {/* Row 5: Start Date & Time, Expiry Date & Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Start Date and Time</label>
                  <Input
                    type="datetime-local"
                    value={form.startAt}
                    onChange={(e) => setForm({ ...form, startAt: e.target.value })}
                    className="h-10 text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Expiry Date and Time (Optional)</label>
                  <Input
                    type="datetime-local"
                    value={form.expiresAt}
                    onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                    className="h-10 text-xs"
                  />
                </div>
              </div>

              {/* Row 6: Target Audience (full width) */}
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Target Audience</label>
                <select
                  value={form.targetAudience}
                  onChange={(e) => setForm({ ...form, targetAudience: e.target.value as AnnouncementAudience })}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                >
                  <option value="ALL_RETAILERS">All Retailers</option>
                  <option value="SELECTED_RETAILERS">Selected Retailers</option>
                  <option value="SELECTED_GROUPS">Selected Retailer Groups</option>
                </select>

                {form.targetAudience === "SELECTED_GROUPS" && (
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    {RETAILER_GROUPS.map((grp) => {
                      const checked = form.targetGroups.includes(grp);
                      return (
                        <button
                          key={grp}
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              targetGroups: checked
                                ? form.targetGroups.filter((g) => g !== grp)
                                : [...form.targetGroups, grp],
                            })
                          }
                          className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                            checked
                              ? "bg-blue-600 text-white border-blue-600"
                              : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800"
                          }`}
                        >
                          {grp}
                        </button>
                      );
                    })}
                  </div>
                )}

                {form.targetAudience === "SELECTED_RETAILERS" && (
                  <div className="mt-2.5 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-2">
                    <Input
                      placeholder="Search retailers by name or phone..."
                      value={retailerSearch}
                      onChange={(e) => setRetailerSearch(e.target.value)}
                      className="h-9 text-xs"
                    />
                    <div className="max-h-32 overflow-y-auto space-y-1.5">
                      {(retailersRes?.data || []).map((r: any) => {
                        const selected = form.targetRetailers.includes(r._id);
                        return (
                          <label key={r._id} className="flex items-center gap-2 text-xs cursor-pointer py-0.5">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() =>
                                setForm({
                                  ...form,
                                  targetRetailers: selected
                                    ? form.targetRetailers.filter((id) => id !== r._id)
                                    : [...form.targetRetailers, r._id],
                                })
                              }
                            />
                            <span className="font-medium">{r.name}</span>
                            <span className="text-slate-400 font-mono">({r.phone})</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Row 7: Operator Logo URL, Action Button Text, Action Destination */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Operator Logo URL</label>
                  <Input
                    placeholder="https://.../jiologo.jpg"
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    className="h-10 text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Action Button Text</label>
                  <Input
                    placeholder="e.g. Got it"
                    value={form.actionLabel}
                    onChange={(e) => setForm({ ...form, actionLabel: e.target.value })}
                    className="h-10 text-xs"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">Action Destination</label>
                  <select
                    value={form.actionDestination}
                    onChange={(e) => setForm({ ...form, actionDestination: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-xs"
                  >
                    {ACTION_DESTINATIONS.map((dest) => (
                      <option key={dest.value} value={dest.value}>{dest.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 8: Mandatory Announcement & Emergency Blocking Notice */}
              <div className="flex flex-wrap gap-6 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isMandatory}
                    onChange={(e) => setForm({ ...form, isMandatory: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Mandatory Announcement</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isBlockingEmergency}
                    onChange={(e) => setForm({ ...form, isBlockingEmergency: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-rose-600"
                  />
                  <span className="font-semibold text-rose-600 dark:text-rose-400">Emergency Blocking Notice</span>
                </label>
              </div>
            </div>

            {/* Right Column (~40%): Live Flutter App Preview */}
            <div className={`lg:col-span-5 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 p-6 overflow-y-auto ${mobileTab === "form" ? "hidden lg:flex" : "flex"}`}>
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-4">
                <Smartphone className="w-4 h-4 text-blue-600" /> Live Flutter App Preview
              </div>
              <div className="w-full max-w-[330px] bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                <div className={`h-1.5 w-full ${
                  form.priority === "CRITICAL"
                    ? "bg-red-600"
                    : form.priority === "HIGH"
                    ? "bg-orange-500"
                    : form.priority === "MEDIUM"
                    ? "bg-blue-600"
                    : "bg-slate-400"
                }`} />
                <div className="p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${getPriorityBadge(form.priority)}`}>
                      {form.priority}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 rounded-full">
                      {effectiveCategory}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {form.imageUrl ? (
                      <img
                        src={form.imageUrl}
                        alt={effectiveOperator}
                        className="w-12 h-12 rounded-xl object-contain border border-slate-200 dark:border-slate-700 bg-white p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100 dark:border-blue-900">
                        <Megaphone className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                        {effectiveOperator}
                      </div>
                      <h4 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug break-words">
                        {form.title || "Announcement Title"}
                      </h4>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line break-words">
                    {form.message || "Your announcement description will appear here inside the Flutter Retailer App popup."}
                  </p>

                  {form.isMandatory && (
                    <div className="text-[11px] font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950/50 dark:text-amber-300 px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800">
                      {form.isBlockingEmergency
                        ? "Emergency notice: blocks normal app navigation"
                        : "Mandatory: requires acknowledgement"}
                    </div>
                  )}

                  <div className="flex items-center gap-2.5 pt-1">
                    {!form.isBlockingEmergency && (
                      <button
                        type="button"
                        className="flex-1 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                      >
                        {form.isMandatory ? "I Understand" : "Dismiss"}
                      </button>
                    )}
                    {form.actionLabel && (
                      <button
                        type="button"
                        className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold flex items-center justify-center gap-1"
                      >
                        {form.actionLabel}
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900 gap-2">
            <Button variant="outline" onClick={() => setIsFormOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSubmitForm}
              disabled={createMutation.isPending || updateMutation.isPending}
              className="bg-blue-600 hover:bg-blue-700 text-white px-5"
            >
              {(createMutation.isPending || updateMutation.isPending) && (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              )}
              {editingItem ? "Save Changes" : "Publish Announcement"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 5. View Details Modal */}
      <Dialog open={Boolean(viewingItem)} onOpenChange={(open) => !open && setViewingItem(null)}>
        <DialogContent className="max-w-lg bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold">Announcement Details</DialogTitle>
          </DialogHeader>
          {viewingItem && (
            <div className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Title</span>
                <span className="font-bold text-slate-900 dark:text-white">{viewingItem.title}</span>
              </div>
              <div className="py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 block mb-1">Description</span>
                <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line">{viewingItem.message}</p>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Category / Operator</span>
                <span className="font-semibold">{viewingItem.category} • {viewingItem.operator}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Priority / Status</span>
                <span className="font-bold">{viewingItem.priority} • {viewingItem.effectiveStatus}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Audience / Frequency</span>
                <span className="font-medium">{viewingItem.targetAudience} • {viewingItem.displayFrequency}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Start Date & Time</span>
                <span className="font-mono">{formatISTDateTime(viewingItem.startAt)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Expiry Date & Time</span>
                <span className="font-mono">{formatISTDateTime(viewingItem.expiresAt)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500">Created By</span>
                <span className="font-medium">{viewingItem.createdByName} ({formatISTDateTime(viewingItem.createdAt)})</span>
              </div>
              {viewingItem.updatedByName && (
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Last Updated By</span>
                  <span className="font-medium">{viewingItem.updatedByName} ({formatISTDateTime(viewingItem.updatedAt)})</span>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewingItem(null)} className="w-full">
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 6. Delete Confirmation Modal */}
      <Dialog open={Boolean(deletingItem)} onOpenChange={(open) => !open && setDeletingItem(null)}>
        <DialogContent className="max-w-sm bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-rose-600">Delete Announcement?</DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              This will permanently delete "{deletingItem?.title}". Retailers will no longer see it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 pt-2">
            <Button variant="outline" onClick={() => setDeletingItem(null)}>Cancel</Button>
            <Button
              className="bg-rose-600 hover:bg-rose-700 text-white"
              disabled={deleteMutation.isPending}
              onClick={() => {
                if (deletingItem) {
                  deleteMutation.mutate(deletingItem._id, {
                    onSuccess: () => setDeletingItem(null),
                  });
                }
              }}
            >
              {deleteMutation.isPending && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
