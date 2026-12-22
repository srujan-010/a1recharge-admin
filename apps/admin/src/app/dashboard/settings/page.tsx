"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useSettings, useUpdateSettings, AppSettings } from "@/hooks/useSettings";
import { Save, Loader2, Settings2, Smartphone, ShieldAlert, Zap, Phone, CheckCircle, Image as ImageIcon, Plus, Trash2, Clock, UserCheck, History } from "lucide-react";

// UI Components
import { PageHeader } from "@/components/layout/PageHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function formatISTDateTime(value?: string | null): string {
  if (!value) return "Never updated";
  const date = new Date(value);
  if (isNaN(date.getTime())) return "Never updated";
  const d = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
  const t = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
  return `${d}, ${t}`;
}

export default function SettingsPage() {
  const { data: initialSettings, isLoading } = useSettings();
  const { mutate: updateSettings, isPending } = useUpdateSettings();

  const [settings, setSettings] = useState<Partial<AppSettings>>({});
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false);
  const [pendingActionMode, setPendingActionMode] = useState<'enable' | 'disable' | null>(null);

  const normalizeSettings = (raw: AppSettings): Partial<AppSettings> => ({
    ...raw,
    maintenanceTitle: raw.maintenanceTitle || "We're Under Maintenance!",
    maintenanceMessage:
      raw.maintenanceMessage ||
      "A1Recharge is temporarily unavailable while we perform important system improvements. We will be back shortly.",
    expectedRestorationMessage:
      raw.expectedRestorationMessage !== undefined
        ? raw.expectedRestorationMessage
        : "We'll be back soon.",
    maintenanceIllustration: raw.maintenanceIllustration || "",
  });

  useEffect(() => {
    if (initialSettings) {
      setSettings(normalizeSettings(initialSettings));
    }
  }, [initialSettings]);

  const executeSave = () => {
    setSaveError(null);
    updateSettings(settings, {
      onSuccess: (result) => {
        const confirmed = result?.confirmedSettings;
        if (confirmed) {
          setSettings(normalizeSettings(confirmed));
          toast.success(
            confirmed.maintenanceMode
              ? "Maintenance Mode is now ON (verified from backend)."
              : "Maintenance Mode is now OFF (verified from backend)."
          );
        } else {
          toast.success("Configurations saved and verified.");
        }
        setConfirmDialogOpen(false);
        setPendingActionMode(null);
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 3000);
      },
      onError: (err: any) => {
        const msg = err?.response?.data?.message || err?.message || "Failed to save configuration.";
        setSaveError(msg);
        if (initialSettings) {
          setSettings(normalizeSettings(initialSettings));
        }
        setConfirmDialogOpen(false);
        setPendingActionMode(null);
        toast.error(msg);
      },
    });
  };

  const handleSave = () => {
    const prevMode = Boolean(initialSettings?.maintenanceMode);
    const nextMode = Boolean(settings.maintenanceMode);

    if (prevMode !== nextMode) {
      setPendingActionMode(nextMode ? 'enable' : 'disable');
      setConfirmDialogOpen(true);
      return;
    }

    executeSave();
  };

  const updateField = (field: string, value: any) => {
    setSettings(prev => ({ ...prev, [field]: value }));
  };

  const updateNestedField = (parent: 'features' | 'appVersion', field: string, value: any) => {
    setSettings(prev => ({
      ...prev,
      [parent]: {
        ...(prev[parent] as any),
        [field]: value
      }
    }));
  };

  const addBanner = () => {
    setSettings(prev => ({
      ...prev,
      banners: [...(prev.banners || []), { imageUrl: '', link: '', isActive: true }]
    }));
  };

  const removeBanner = (index: number) => {
    setSettings(prev => ({
      ...prev,
      banners: (prev.banners || []).filter((_: any, i: number) => i !== index)
    }));
  };

  const updateBanner = (index: number, field: string, value: any) => {
    setSettings(prev => {
      const newBanners = [...(prev.banners || [])];
      newBanners[index] = { ...newBanners[index], [field]: value };
      return { ...prev, banners: newBanners };
    });
  };

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-[calc(100vh-4rem)]">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-32">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PageHeader 
          title="Remote Config"
          description="Configure global app behaviors without requiring a Play Store update."
        />
        <Button
          onClick={handleSave}
          disabled={isPending}
          size="lg"
          className="shadow-md"
        >
          {isPending ? <Loader2 className="w-5 h-5 mr-2 animate-spin" /> : saveSuccess ? <CheckCircle className="w-5 h-5 mr-2" /> : <Save className="w-5 h-5 mr-2" />}
          {saveSuccess ? "Saved Successfully" : "Save Configurations"}
        </Button>
      </div>

      {saveError && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/40 dark:border-red-900 px-4 py-3 text-sm text-red-700 dark:text-red-300 font-medium">
          Failed to save configuration: {saveError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* Maintenance Panel */}
        <div className={`col-span-1 md:col-span-2 rounded-2xl border p-6 transition-colors shadow-sm ${
          settings.maintenanceMode 
            ? 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/30' 
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
        }`}>
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex gap-4">
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${settings.maintenanceMode ? 'bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400' : 'bg-slate-100 dark:bg-slate-800 text-slate-500'}`}>
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className={`text-xl font-bold ${settings.maintenanceMode ? 'text-red-700 dark:text-red-400' : 'text-slate-900 dark:text-white'}`}>
                    System Maintenance Mode
                  </h2>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wider border ${
                    settings.maintenanceMode
                      ? 'bg-red-100 text-red-700 border-red-300 dark:bg-red-950 dark:text-red-300 dark:border-red-800'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800'
                  }`}>
                    {settings.maintenanceMode ? 'ON — ACTIVE' : 'OFF — LIVE'}
                  </span>
                </div>
                <p className="text-muted-foreground text-sm mt-1 max-w-2xl font-medium">
                  Enabling this immediately blocks all retailer logins, active sessions, mobile/DTH recharges, and wallet transactions while keeping Super Admin access uninterrupted.
                </p>
                <div className="flex flex-wrap items-center gap-4 mt-2.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Last updated: <strong className="text-slate-700 dark:text-slate-200">{formatISTDateTime(initialSettings?.maintenanceUpdatedAt || initialSettings?.updatedAt)}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5" />
                    Changed by: <strong className="text-slate-700 dark:text-slate-200">{initialSettings?.maintenanceUpdatedByName || initialSettings?.maintenanceUpdatedBy?.name || initialSettings?.updatedBy?.name || 'Super Admin'}</strong>
                  </span>
                </div>
              </div>
            </div>
            
            <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
              <input 
                type="checkbox" 
                className="sr-only peer"
                checked={settings.maintenanceMode || false}
                onChange={(e) => updateField('maintenanceMode', e.target.checked)}
              />
              <div className="w-14 h-7 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-red-500"></div>
            </label>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4 pt-5 border-t border-slate-200/70 dark:border-slate-800/70">
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5 block">
                Maintenance Title
              </label>
              <Input
                type="text"
                placeholder="We're Under Maintenance!"
                value={settings.maintenanceTitle || ''}
                onChange={(e) => updateField('maintenanceTitle', e.target.value)}
                className="bg-white dark:bg-slate-950"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5 block">
                Expected Restoration Message (Optional)
              </label>
              <Input
                type="text"
                placeholder="We'll be back soon."
                value={settings.expectedRestorationMessage || ''}
                onChange={(e) => updateField('expectedRestorationMessage', e.target.value)}
                className="bg-white dark:bg-slate-950"
              />
            </div>

            <div className="md:col-span-2">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5 block">
                Maintenance Description
              </label>
              <textarea
                rows={2}
                placeholder="A1Recharge is temporarily unavailable while we perform important system improvements. We will be back shortly."
                className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-primary"
                value={settings.maintenanceMessage || ''}
                onChange={(e) => updateField('maintenanceMessage', e.target.value)}
              />
            </div>

            <div className="md:col-span-2">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider mb-1.5 block">
                Maintenance Illustration URL (Optional)
              </label>
              <Input
                type="text"
                placeholder="https://example.com/maintenance-illustration.png"
                value={settings.maintenanceIllustration || ''}
                onChange={(e) => updateField('maintenanceIllustration', e.target.value)}
                className="bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          {initialSettings?.maintenanceHistory && initialSettings.maintenanceHistory.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800/70 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-500">
                <History className="w-3.5 h-3.5" />
                Recent Maintenance Audit History
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 pr-1">
                {[...initialSettings.maintenanceHistory].reverse().slice(0, 6).map((entry, idx) => (
                  <div
                    key={entry._id || idx}
                    className="flex items-center justify-between text-xs bg-white/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 rounded-lg px-3 py-2"
                  >
                    <div>
                      <span className={`font-bold ${
                        entry.action === 'ENABLED'
                          ? 'text-red-600 dark:text-red-400'
                          : entry.action === 'DISABLED'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-blue-600 dark:text-blue-400'
                      }`}>
                        {entry.action}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400"> by {entry.changedByName}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500">{formatISTDateTime(entry.changedAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Feature Toggles */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                <Zap className="w-4 h-4 text-amber-600 dark:text-amber-500" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Feature Switches</h2>
            </div>
            <p className="text-sm text-muted-foreground font-medium">Instantly hide services in the app if providers go down.</p>
          </div>

          <div className="space-y-3">
            {['bbps', 'aeps', 'dmt', 'insurance', 'pan'].map((feature) => (
              <div key={feature} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800 hover:border-slate-200 dark:hover:border-slate-700 transition-colors">
                <span className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-sm">{feature}</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input 
                    type="checkbox" 
                    className="sr-only peer"
                    checked={settings.features?.[feature as keyof typeof settings.features] || false}
                    onChange={(e) => updateNestedField('features', feature, e.target.checked)}
                  />
                  <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                </label>
              </div>
            ))}
          </div>
        </div>

        {/* App Version Control */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-900/30 flex items-center justify-center">
                <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">App Version Control</h2>
            </div>
            <p className="text-sm text-muted-foreground font-medium">Force users to update the Flutter app to the latest build.</p>
          </div>

          <div className="space-y-5">
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">Latest Version Code</label>
              <Input 
                type="text" 
                value={settings.appVersion?.latestVersion || ''}
                onChange={(e) => updateNestedField('appVersion', 'latestVersion', e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">Minimum Supported Version</label>
              <Input 
                type="text" 
                value={settings.appVersion?.minimumSupportedVersion || ''}
                onChange={(e) => updateNestedField('appVersion', 'minimumSupportedVersion', e.target.value)}
              />
            </div>
            <div className="flex items-start gap-3 p-4 bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/30 rounded-xl">
               <input 
                  type="checkbox" 
                  className="w-5 h-5 mt-0.5 rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                  checked={settings.appVersion?.forceUpdate || false}
                  onChange={(e) => updateNestedField('appVersion', 'forceUpdate', e.target.checked)}
                />
                <div>
                  <span className="font-bold text-indigo-900 dark:text-indigo-300 block text-sm mb-1">Strict Force Update</span>
                  <span className="text-xs font-medium text-indigo-700/80 dark:text-indigo-400/80 leading-relaxed">If checked, ignores minimum versions and forces EVERYONE to the latest version immediately on app launch.</span>
                </div>
            </div>
          </div>
        </div>

        {/* Content Management (Banners) */}
        <div className="col-span-1 md:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-8 h-8 rounded-lg bg-pink-100 dark:bg-pink-900/30 flex items-center justify-center">
                  <ImageIcon className="w-4 h-4 text-pink-600 dark:text-pink-400" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">App Banners</h2>
              </div>
              <p className="text-sm text-muted-foreground font-medium">Configure the dynamic banners displayed on the mobile app home screen.</p>
            </div>
            <Button onClick={addBanner} variant="outline" className="shrink-0">
              <Plus className="w-4 h-4 mr-2" /> Add Banner
            </Button>
          </div>
          
          <div className="space-y-4">
            {settings.banners?.length === 0 ? (
              <div className="text-center p-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50 dark:bg-slate-900/50">
                <ImageIcon className="w-8 h-8 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                <p className="text-slate-500 font-medium">No banners configured.</p>
              </div>
            ) : (
              settings.banners?.map((banner: any, idx: number) => (
                <div key={idx} className="flex flex-col sm:flex-row items-start gap-4 p-5 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="flex-1 w-full space-y-4">
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5 block">Image URL</label>
                      <Input 
                        type="text" 
                        placeholder="https://example.com/image.png"
                        value={banner.imageUrl}
                        onChange={(e) => updateBanner(idx, 'imageUrl', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1.5 block">Link (Optional)</label>
                      <Input 
                        type="text" 
                        placeholder="e.g. /offers or external URL"
                        value={banner.link}
                        onChange={(e) => updateBanner(idx, 'link', e.target.value)}
                      />
                    </div>
                  </div>
                  
                  <div className="flex sm:flex-col items-center justify-between sm:justify-start gap-4 w-full sm:w-auto sm:pt-6 border-t sm:border-t-0 border-slate-200 dark:border-slate-800 pt-4 mt-2 sm:mt-0">
                    <label className="relative inline-flex items-center cursor-pointer" title="Toggle active status">
                      <input 
                        type="checkbox" 
                        className="sr-only peer"
                        checked={banner.isActive}
                        onChange={(e) => updateBanner(idx, 'isActive', e.target.checked)}
                      />
                      <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500"></div>
                    </label>
                    <Button 
                      variant="destructive"
                      size="icon"
                      onClick={() => removeBanner(idx)}
                      title="Remove Banner"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Contact Info */}
        <div className="col-span-1 md:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 space-y-6">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                <Phone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">Customer Support Details</h2>
            </div>
            <p className="text-sm text-muted-foreground font-medium">Contact information displayed in the retailer app help section.</p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">Support Phone</label>
              <Input 
                type="text" 
                value={settings.supportNumber || ''}
                onChange={(e) => updateField('supportNumber', e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">WhatsApp Number</label>
              <Input 
                type="text" 
                value={settings.whatsappNumber || ''}
                onChange={(e) => updateField('whatsappNumber', e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2 block">Support Email</label>
              <Input 
                type="text" 
                value={settings.supportEmail || ''}
                onChange={(e) => updateField('supportEmail', e.target.value)}
              />
            </div>
          </div>
        </div>

      </div>

      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent className="max-w-md bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <DialogHeader>
            <DialogTitle className={`text-base font-bold ${pendingActionMode === 'enable' ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
              {pendingActionMode === 'enable' ? 'Enable System Maintenance Mode?' : 'Disable System Maintenance Mode?'}
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-600 dark:text-slate-300 pt-1">
              {pendingActionMode === 'enable'
                ? 'Are you sure you want to enable maintenance mode? All retailers will temporarily lose access to A1Recharge.'
                : 'Are you sure you want to disable maintenance mode? All retailers will immediately regain access to A1Recharge.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="pt-3 gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setConfirmDialogOpen(false);
                setPendingActionMode(null);
              }}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={executeSave}
              disabled={isPending}
              className={pendingActionMode === 'enable' ? 'bg-red-600 hover:bg-red-700 text-white' : 'bg-emerald-600 hover:bg-emerald-700 text-white'}
            >
              {isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {pendingActionMode === 'enable' ? 'Yes, Enable Maintenance' : 'Yes, Disable Maintenance'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
