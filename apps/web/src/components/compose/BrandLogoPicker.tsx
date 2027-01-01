"use client";

import * as React from "react";
import { Upload, X, Check, Loader2 } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import {
  getBrandLogos,
  saveBrandLogo,
  deleteBrandLogo,
  type BrandLogoItem,
} from "@/lib/api";

interface BrandLogoPickerProps {
  enabled: boolean;
  selectedLogoUrl: string;
  onToggleEnabled: (enabled: boolean) => void;
  onSelectLogo: (dataUri: string) => void;
}

export function BrandLogoPicker({
  enabled,
  selectedLogoUrl,
  onToggleEnabled,
  onSelectLogo,
}: BrandLogoPickerProps) {
  const { isAr } = useLanguage();
  const [logos, setLogos] = React.useState<BrandLogoItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [uploading, setUploading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setLoading(true);
    getBrandLogos()
      .then((list) => {
        setLogos(list);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 500 * 1024) {
      setError(isAr ? "حجم اللوجو يجب ألا يتعدى 500 KB" : "Logo must be <= 500 KB.");
      return;
    }

    const defaultName = file.name.replace(/\.[^.]+$/, "").slice(0, 28) || "Brand Logo";
    const entered = window.prompt(
      isAr ? "اكتب اسماً مختصراً لهذا اللوجو (مثال: Hyalos):" : "Enter a short name for this logo:",
      defaultName
    );
    const label = (entered || defaultName).trim();

    setError(null);
    setUploading(true);
    try {
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("Failed to read file."));
        reader.readAsDataURL(file);
      });
      const updated = await saveBrandLogo(label, dataUri);
      setLogos(updated);
      onToggleEnabled(true);
      onSelectLogo(dataUri);
    } catch (err: any) {
      setError(err?.message || "Failed to save logo.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(e: React.MouseEvent, logo: BrandLogoItem) {
    e.stopPropagation();
    try {
      const updated = await deleteBrandLogo(logo.id);
      setLogos(updated);
      if (selectedLogoUrl === logo.dataUri) {
        onSelectLogo("");
      }
    } catch (err: any) {
      setError(err?.message || "Failed to delete logo.");
    }
  }

  return (
    <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onToggleEnabled(!enabled)}
          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 cursor-pointer transition-all ${
            enabled
              ? "bg-amber-500/20 border-amber-400/60 text-amber-100"
              : "bg-white/[0.03] border-white/10 text-gray-400"
          }`}
        >
          {enabled && <Check className="w-3.5 h-3.5 text-amber-300" />}
          <span>{isAr ? "تضمين اللوجو (Include Logo)" : "Include Logo"}</span>
        </button>

        <label className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[11px] font-bold cursor-pointer hover:bg-amber-500/25 flex items-center gap-1 shrink-0">
          {uploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
          <span>{isAr ? "إضافة لوجو" : "Add Logo"}</span>
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            disabled={uploading}
            onChange={handleFileSelect}
          />
        </label>
      </div>

      {loading ? (
        <div className="text-[10px] text-gray-500">
          {isAr ? "جاري تحميل اللوجوهات المحفوظة..." : "Loading saved logos..."}
        </div>
      ) : logos.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {logos.map((logo) => {
            const isSelected = enabled && selectedLogoUrl === logo.dataUri;
            return (
              <div
                key={logo.id}
                onClick={() => {
                  onToggleEnabled(true);
                  onSelectLogo(logo.dataUri);
                }}
                className={`group flex items-center gap-1.5 px-2 py-1 rounded-lg border cursor-pointer transition-all ${
                  isSelected
                    ? "bg-amber-500/20 border-amber-400 text-white"
                    : "bg-black/40 border-white/10 text-gray-300 hover:border-white/25"
                }`}
              >
                <img
                  src={logo.dataUri}
                  alt={logo.name}
                  className="w-5 h-5 rounded object-cover bg-black shrink-0"
                />
                <span className="text-[10px] font-semibold max-w-[90px] truncate">{logo.name}</span>
                <button
                  type="button"
                  onClick={(e) => handleDelete(e, logo)}
                  className="text-gray-500 hover:text-red-400 ml-0.5 cursor-pointer"
                  title={isAr ? "حذف اللوجو" : "Delete logo"}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-[10px] text-gray-500">
          {isAr
            ? "لم تضف أي لوجو بعد — ارفع لوجو واحد أو أكثر لاستخدامهم لاحقاً في كل الريلز والـ Workflows"
            : "No saved logos yet — upload one or more to reuse across Compose & Workflows."}
        </div>
      )}

      {error && <div className="text-[10px] text-red-400">{error}</div>}
    </div>
  );
}
