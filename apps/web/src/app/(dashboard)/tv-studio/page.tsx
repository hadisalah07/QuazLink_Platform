"use client";

import * as React from "react";
import Link from "next/link";
import {
  Tv,
  Sliders,
  ArrowUp,
  ArrowDown,
  Pencil,
  Check,
  X,
  Eye,
  EyeOff,
  Power,
  RefreshCw,
  Save,
  Sparkles,
  GripVertical,
  Search,
  PanelRight,
  PanelLeft,
  Columns2,
  Rows2,
  Music,
  Volume2,
  Snowflake,
  Film,
  Zap,
  Lamp,
  Clock,
  CheckCircle2,
  Loader2,
  ExternalLink,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";

type GroupId = "lights" | "triggers" | "switches" | "climate" | "curtains" | "media";

interface SubButton {
  entityId: string;
  name?: string;
  state: string;
  isOn: boolean;
}

interface LightSubButtons {
  musicMode?: SubButton | null;
  reactBass?: SubButton | null;
  reactMids?: SubButton | null;
  reactTreble?: SubButton | null;
}

interface StudioEntity {
  entityId: string;
  name: string;
  customName?: string | null;
  type: "light" | "switch" | "climate" | "scene" | "automation" | "script" | "cover" | "media_player";
  category: GroupId | string;
  icon: string;
  state: string;
  isOn: boolean;
  selected: boolean;
  brightnessPercent?: number;
  subButtons?: LightSubButtons | null;
  currentTemp?: number;
  targetTemp?: number;
  minTemp?: number;
  maxTemp?: number;
}

interface TvLayoutConfig {
  quickbarSide: "right" | "left";
  quickbarWidthDp: number;
  quickbarOpacity: number;
  autoCloseSeconds: number;
  showEntityId: boolean;
  showMusicMode: boolean;
  showGroupHeaders: boolean;
  groupOrder: GroupId[];
  mainGridColumns: 1 | 2;
  lightSpanFullWidth: boolean;
}

interface TvDevice {
  deviceToken: string;
  shortId?: string;
  name: string;
  haUrl: string;
  pairedAt: string;
  lastSeenAt: string;
  isOnline?: boolean;
  appVersion?: string;
  selectedCount: number;
  layoutVersion?: number;
  layoutConfig?: TvLayoutConfig;
}

const API_BASE = "https://api.quazlink.site/api/tv";

const DEFAULT_LAYOUT: TvLayoutConfig = {
  quickbarSide: "right",
  quickbarWidthDp: 440,
  quickbarOpacity: 94,
  autoCloseSeconds: 15,
  showEntityId: false,
  showMusicMode: true,
  showGroupHeaders: true,
  groupOrder: ["lights", "triggers", "switches", "climate", "curtains", "media"],
  mainGridColumns: 2,
  lightSpanFullWidth: true,
};

const GROUP_LABELS: Record<GroupId, { title: string; enShort: string; arShort: string }> = {
  lights: {
    title: "الإضاءة والتحكم بالسطوع (Lights & Dimmers)",
    enShort: "Lights & Dimmers",
    arShort: "الإضاءة والسطوع",
  },
  triggers: {
    title: "المحفزات والأتمتة (Automations & Triggers)",
    enShort: "Automations & Triggers",
    arShort: "الأتمتة والمشاهد",
  },
  switches: {
    title: "الأجهزة والمقابس الذكية (Connected Devices)",
    enShort: "Smart Switches",
    arShort: "المفاتيح والأجهزة",
  },
  climate: {
    title: "التكييف والمناخ (AC-Power Control)",
    enShort: "AC & Climate",
    arShort: "التكييف والمناخ",
  },
  curtains: {
    title: "الستائر الذكية (Smart Curtain)",
    enShort: "Smart Curtains",
    arShort: "الستائر الذكية",
  },
  media: {
    title: "أجهزة الترفيه والصوتيات (Media Control)",
    enShort: "Media Players",
    arShort: "الصوتيات والترفيه",
  },
};

export default function TvMirrorStudioPage() {
  const { isAr } = useLanguage();

  const [loadingDevices, setLoadingDevices] = React.useState(true);
  const [devices, setDevices] = React.useState<TvDevice[]>([]);
  const [selectedToken, setSelectedToken] = React.useState<string>("");

  const [loadingEntities, setLoadingEntities] = React.useState(false);
  const [entities, setEntities] = React.useState<StudioEntity[]>([]);
  const [selectedSet, setSelectedSet] = React.useState<Set<string>>(new Set());
  const [entityOrder, setEntityOrder] = React.useState<string[]>([]);
  const [customNames, setCustomNames] = React.useState<Record<string, string>>({});
  const [layoutConfig, setLayoutConfig] = React.useState<TvLayoutConfig>(DEFAULT_LAYOUT);

  const [viewMode, setViewMode] = React.useState<"split" | "main" | "quickbar">("split");
  const [autoPush, setAutoPush] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [syncVersion, setSyncVersion] = React.useState<number | null>(null);
  const [syncMessage, setSyncMessage] = React.useState<string>("");
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editingDraft, setEditingDraft] = React.useState<string>("");
  const [draggedEntityId, setDraggedEntityId] = React.useState<string | null>(null);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [busyEntity, setBusyEntity] = React.useState<string | null>(null);

  const hasHydratedRef = React.useRef(false);
  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadDevices = React.useCallback(async (silent = false) => {
    try {
      if (!silent) setLoadingDevices(true);
      const res = await fetch(`${API_BASE}/devices`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.devices)) {
        const list: TvDevice[] = data.devices;
        setDevices(list);
        setSelectedToken((prev) => {
          if (prev && list.some((d) => d.deviceToken === prev)) {
            return prev;
          }
          return list[0]?.deviceToken || "";
        });
      }
    } catch (err) {
      console.error("Failed to fetch TV devices", err);
    } finally {
      if (!silent) setLoadingDevices(false);
    }
  }, []);

  React.useEffect(() => {
    loadDevices(false);
    const timer = setInterval(() => {
      loadDevices(true);
    }, 6000);
    return () => clearInterval(timer);
  }, [loadDevices]);

  const handleDeletePairing = async (token: string) => {
    try {
      const res = await fetch(`${API_BASE}/devices/${token}`, { method: "DELETE" });
      if (res.ok) {
        setSelectedToken("");
        await loadDevices(false);
      }
    } catch (err) {
      console.error("Failed to delete TV pairing", err);
    }
  };

  const loadEntities = React.useCallback(async (token: string) => {
    if (!token) return;
    try {
      setLoadingEntities(true);
      hasHydratedRef.current = false;
      const res = await fetch(`${API_BASE}/devices/${token}/entities`);
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.entities)) {
        const list: StudioEntity[] = data.entities;
        setEntities(list);

        const rawSel: string[] = Array.isArray(data.selectedEntities) ? data.selectedEntities : [];
        setSelectedSet(rawSel.length > 0 ? new Set(rawSel) : new Set(list.map((e) => e.entityId)));

        const existingOrder: string[] = Array.isArray(data.entityOrder) ? data.entityOrder : [];
        const allIds = list.map((e) => e.entityId);
        const mergedOrder = [
          ...existingOrder.filter((id) => allIds.includes(id)),
          ...allIds.filter((id) => !existingOrder.includes(id)),
        ];
        setEntityOrder(mergedOrder);
        setCustomNames(data.customNames || {});
        if (data.layoutConfig) {
          setLayoutConfig({ ...DEFAULT_LAYOUT, ...data.layoutConfig });
        }
        if (data.layoutVersion) {
          setSyncVersion(data.layoutVersion);
        }
        setTimeout(() => {
          hasHydratedRef.current = true;
        }, 50);
      }
    } catch (err) {
      console.error("Failed to load entities", err);
    } finally {
      setLoadingEntities(false);
    }
  }, []);

  React.useEffect(() => {
    if (selectedToken) {
      loadEntities(selectedToken);
    }
  }, [selectedToken, loadEntities]);

  const pushCustomization = React.useCallback(
    async (
      nextSelected: Set<string>,
      nextOrder: string[],
      nextNames: Record<string, string>,
      nextLayout: TvLayoutConfig
    ) => {
      if (!selectedToken) return;
      try {
        setSaving(true);
        const orderedVisible = nextOrder.filter((id) => nextSelected.has(id));
        const res = await fetch(`${API_BASE}/devices/${selectedToken}/customize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            selectedEntities: orderedVisible,
            entityOrder: nextOrder,
            customNames: nextNames,
            layoutConfig: nextLayout,
          }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          setSyncVersion(data.layoutVersion || Date.now());
          setSyncMessage(isAr ? "انعكس على التلفزيون فوراً" : "Synced live to TV");
        }
      } catch (err) {
        console.error("Sync failed", err);
        setSyncMessage(isAr ? "تعذر الاتصال بالتلفزيون" : "Sync failed");
      } finally {
        setSaving(false);
      }
    },
    [selectedToken, isAr]
  );

  // Auto-sync debounced on every layout/order/rename/visibility mutation
  React.useEffect(() => {
    if (!hasHydratedRef.current || !autoPush || !selectedToken) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      pushCustomization(selectedSet, entityOrder, customNames, layoutConfig);
    }, 380);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [selectedSet, entityOrder, customNames, layoutConfig, autoPush, selectedToken, pushCustomization]);

  const currentTv = devices.find((d) => d.deviceToken === selectedToken);

  const entityMap = React.useMemo(() => {
    const map = new Map<string, StudioEntity>();
    entities.forEach((e) => map.set(e.entityId, e));
    return map;
  }, [entities]);

  const orderedEntities = React.useMemo(() => {
    const out: StudioEntity[] = [];
    for (const id of entityOrder) {
      const e = entityMap.get(id);
      if (e) out.push(e);
    }
    for (const e of entities) {
      if (!entityOrder.includes(e.entityId)) out.push(e);
    }
    return out;
  }, [entities, entityOrder, entityMap]);

  const groupedVisible = React.useMemo(() => {
    const groups: { id: GroupId; title: string; items: StudioEntity[] }[] = [];
    const byCat: Record<string, StudioEntity[]> = {};
    for (const e of orderedEntities) {
      if (!selectedSet.has(e.entityId)) continue;
      if (!byCat[e.category]) byCat[e.category] = [];
      byCat[e.category].push(e);
    }
    for (const gid of layoutConfig.groupOrder) {
      const items = byCat[gid];
      if (items && items.length > 0) {
        groups.push({ id: gid, title: GROUP_LABELS[gid]?.title || gid, items });
      }
    }
    return groups;
  }, [orderedEntities, selectedSet, layoutConfig.groupOrder]);

  const getDisplayName = (e: StudioEntity) =>
    customNames[e.entityId]?.trim() ? customNames[e.entityId] : e.name;

  const moveEntityInGroup = (entityId: string, category: string, direction: -1 | 1) => {
    const groupIds = orderedEntities
      .filter((e) => e.category === category && selectedSet.has(e.entityId))
      .map((e) => e.entityId);
    const idx = groupIds.indexOf(entityId);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= groupIds.length) return;

    const targetId = groupIds[swapIdx];
    const nextOrder = [...entityOrder];
    const p1 = nextOrder.indexOf(entityId);
    const p2 = nextOrder.indexOf(targetId);
    if (p1 >= 0 && p2 >= 0) {
      [nextOrder[p1], nextOrder[p2]] = [nextOrder[p2], nextOrder[p1]];
      setEntityOrder(nextOrder);
    }
  };

  const handleDropEntity = (targetId: string) => {
    if (!draggedEntityId || draggedEntityId === targetId) {
      setDraggedEntityId(null);
      return;
    }
    const nextOrder = [...entityOrder];
    const fromIdx = nextOrder.indexOf(draggedEntityId);
    const toIdx = nextOrder.indexOf(targetId);
    if (fromIdx >= 0 && toIdx >= 0) {
      const [moved] = nextOrder.splice(fromIdx, 1);
      nextOrder.splice(toIdx, 0, moved);
      setEntityOrder(nextOrder);
    }
    setDraggedEntityId(null);
  };

  const moveGroup = (gid: GroupId, dir: -1 | 1) => {
    const order = [...layoutConfig.groupOrder];
    const idx = order.indexOf(gid);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= order.length) return;
    [order[idx], order[target]] = [order[target], order[idx]];
    setLayoutConfig((prev) => ({ ...prev, groupOrder: order }));
  };

  const toggleVisibility = (entityId: string) => {
    const next = new Set(selectedSet);
    if (next.has(entityId)) next.delete(entityId);
    else next.add(entityId);
    setSelectedSet(next);
  };

  const startRename = (e: StudioEntity) => {
    setEditingId(e.entityId);
    setEditingDraft(getDisplayName(e));
  };

  const commitRename = (entityId: string) => {
    const trimmed = editingDraft.trim();
    setCustomNames((prev) => {
      const next = { ...prev };
      if (trimmed) next[entityId] = trimmed;
      else delete next[entityId];
      return next;
    });
    setEditingId(null);
  };

  // Real Home Assistant Live Control straight from the TV Mirror
  const handleLiveToggle = async (entity: StudioEntity) => {
    if (!selectedToken) return;
    setBusyEntity(entity.entityId);
    try {
      if (entity.type === "scene" || entity.type === "automation" || entity.type === "script") {
        const res = await fetch(`${API_BASE}/device/scene/trigger`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-device-token": selectedToken },
          body: JSON.stringify({ sceneId: entity.entityId }),
        });
        if (res.ok) {
          setSyncMessage(
            isAr
              ? `تم تشغيل ${getDisplayName(entity)} ✨`
              : `Triggered ${getDisplayName(entity)} ✨`
          );
        }
      } else {
        const res = await fetch(`${API_BASE}/device/toggle`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-device-token": selectedToken },
          body: JSON.stringify({ entityId: entity.entityId }),
        });
        if (res.ok) {
          setEntities((prev) =>
            prev.map((e) =>
              e.entityId === entity.entityId
                ? {
                    ...e,
                    isOn: !e.isOn,
                    state: !e.isOn ? "on" : "off",
                    brightnessPercent: !e.isOn ? e.brightnessPercent || 100 : 0,
                  }
                : e
            )
          );
        }
      }
    } finally {
      setBusyEntity(null);
    }
  };

  const handleLiveBrightness = async (entity: StudioEntity, pct: number) => {
    if (!selectedToken) return;
    setEntities((prev) =>
      prev.map((e) =>
        e.entityId === entity.entityId
          ? { ...e, brightnessPercent: pct, isOn: pct > 0, state: pct > 0 ? "on" : "off" }
          : e
      )
    );
    await fetch(`${API_BASE}/device/light/set-brightness`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-device-token": selectedToken },
      body: JSON.stringify({ entityId: entity.entityId, brightnessPercent: pct }),
    });
  };

  const handleLiveTemp = async (entity: StudioEntity, delta: number) => {
    if (!selectedToken) return;
    const min = entity.minTemp ?? 16;
    const max = entity.maxTemp ?? 30;
    const nextTemp = Math.max(min, Math.min(max, (entity.targetTemp ?? 22) + delta));
    setEntities((prev) =>
      prev.map((e) => (e.entityId === entity.entityId ? { ...e, targetTemp: nextTemp } : e))
    );
    await fetch(`${API_BASE}/device/climate/set-temp`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-device-token": selectedToken },
      body: JSON.stringify({ entityId: entity.entityId, temperature: nextTemp }),
    });
  };

  const handleLiveSubToggle = async (parentId: string, subKey: keyof LightSubButtons, sub: SubButton) => {
    if (!selectedToken) return;
    const res = await fetch(`${API_BASE}/device/toggle`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-device-token": selectedToken },
      body: JSON.stringify({ entityId: sub.entityId }),
    });
    if (res.ok) {
      setEntities((prev) =>
        prev.map((e) => {
          if (e.entityId !== parentId || !e.subButtons) return e;
          const cur = e.subButtons[subKey];
          if (!cur) return e;
          return {
            ...e,
            subButtons: {
              ...e.subButtons,
              [subKey]: { ...cur, isOn: !cur.isOn, state: !cur.isOn ? "on" : "off" },
            },
          };
        })
      );
    }
  };

  const renderTvCard = (entity: StudioEntity, context: "main" | "quickbar") => {
    const displayName = getDisplayName(entity);
    const isEditing = editingId === entity.entityId;
    const pct = entity.brightnessPercent ?? (entity.isOn ? 100 : 0);

    const controlStrip = (
      <div
        className={`${
          context === "quickbar"
            ? "hidden group-hover/card:flex"
            : "flex opacity-85 group-hover/card:opacity-100"
        } items-center gap-1 transition-opacity shrink-0`}
        onClick={(ev) => ev.stopPropagation()}
      >
        <button
          type="button"
          title={isAr ? "تحريك لأعلى" : "Move up"}
          onClick={() => moveEntityInGroup(entity.entityId, entity.category, -1)}
          className="p-1 rounded bg-white/5 hover:bg-cyan-500/20 text-gray-400 hover:text-cyan-300 cursor-pointer"
        >
          <ArrowUp className="w-3 h-3" />
        </button>
        <button
          type="button"
          title={isAr ? "تحريك لأسفل" : "Move down"}
          onClick={() => moveEntityInGroup(entity.entityId, entity.category, 1)}
          className="p-1 rounded bg-white/5 hover:bg-cyan-500/20 text-gray-400 hover:text-cyan-300 cursor-pointer"
        >
          <ArrowDown className="w-3 h-3" />
        </button>
        <button
          type="button"
          title={isAr ? "تعديل الاسم" : "Rename"}
          onClick={() => startRename(entity)}
          className="p-1 rounded bg-white/5 hover:bg-amber-500/20 text-gray-400 hover:text-amber-300 cursor-pointer"
        >
          <Pencil className="w-3 h-3" />
        </button>
        <button
          type="button"
          title={isAr ? "إخفاء من التلفزيون" : "Hide from TV"}
          onClick={() => toggleVisibility(entity.entityId)}
          className="p-1 rounded bg-white/5 hover:bg-red-500/20 text-gray-400 hover:text-red-300 cursor-pointer"
        >
          <EyeOff className="w-3 h-3" />
        </button>
      </div>
    );

    if (entity.type === "light") {
      const subs = entity.subButtons;
      const hasSubs =
        layoutConfig.showMusicMode &&
        subs &&
        (subs.musicMode || subs.reactBass || subs.reactMids || subs.reactTreble);

      return (
        <div
          key={`${context}-${entity.entityId}`}
          draggable
          onDragStart={() => setDraggedEntityId(entity.entityId)}
          onDragOver={(ev) => ev.preventDefault()}
          onDrop={() => handleDropEntity(entity.entityId)}
          className={`group/card relative rounded-2xl border transition-all p-2.5 ${
            draggedEntityId === entity.entityId
              ? "border-cyan-400 ring-2 ring-cyan-400/40 opacity-70"
              : "border-white/15 bg-[#0D1322]/90 hover:border-cyan-400/50"
          } ${context === "main" && layoutConfig.lightSpanFullWidth && layoutConfig.mainGridColumns === 2 ? "col-span-2" : ""}`}
        >
          {/* Bubble Dimmer Slider Zone */}
          <div
            onClick={() => handleLiveToggle(entity)}
            className="relative overflow-hidden rounded-xl border border-white/10 bg-[#080C17] px-3 py-2.5 cursor-pointer flex items-center justify-between gap-2"
          >
            {/* Orange Bubble Fill */}
            <div
              className="absolute inset-y-0 left-0 transition-all duration-300 pointer-events-none"
              style={{
                width: `${entity.isOn ? Math.max(4, pct) : 0}%`,
                background: "linear-gradient(90deg, rgba(245,158,11,0.92) 0%, rgba(251,146,60,0.65) 100%)",
              }}
            />

            <div className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1">
              <GripVertical className="w-3.5 h-3.5 text-white/40 shrink-0 cursor-grab" />
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border ${
                  entity.isOn
                    ? "bg-amber-400/20 border-amber-300/50 text-amber-200"
                    : "bg-white/5 border-white/10 text-gray-400"
                }`}
              >
                <Lamp className="w-4 h-4" />
              </div>

              <div className="min-w-0 flex-1">
                {isEditing ? (
                  <div className="flex items-center gap-1" onClick={(ev) => ev.stopPropagation()}>
                    <input
                      autoFocus
                      value={editingDraft}
                      onChange={(ev) => setEditingDraft(ev.target.value)}
                      onKeyDown={(ev) => {
                        if (ev.key === "Enter") commitRename(entity.entityId);
                        if (ev.key === "Escape") setEditingId(null);
                      }}
                      onBlur={() => commitRename(entity.entityId)}
                      className="w-full px-2 py-0.5 text-xs rounded bg-black/80 border border-cyan-400 text-white outline-none"
                    />
                  </div>
                ) : (
                  <div className="text-xs font-bold text-white truncate">{displayName}</div>
                )}
                {layoutConfig.showEntityId && (
                  <div className="text-[10px] font-mono text-gray-400/90 truncate">{entity.entityId}</div>
                )}
              </div>
            </div>

            <div className="relative z-10 flex items-center gap-1.5 shrink-0" onClick={(ev) => ev.stopPropagation()}>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                  entity.isOn
                    ? "bg-black/40 border-amber-300/40 text-amber-200"
                    : "bg-white/5 border-white/10 text-gray-400"
                }`}
              >
                {entity.isOn ? `${pct}%` : "OFF"}
              </span>
              <button
                type="button"
                onClick={() => handleLiveToggle(entity)}
                disabled={busyEntity === entity.entityId}
                className={`w-7 h-7 rounded-full flex items-center justify-center border cursor-pointer transition-colors ${
                  entity.isOn
                    ? "bg-cyan-500/20 border-cyan-400/60 text-cyan-300"
                    : "bg-white/5 border-white/15 text-gray-400 hover:text-white"
                }`}
              >
                <Power className="w-3.5 h-3.5" />
              </button>
              {controlStrip}
            </div>
          </div>

          {/* Interactive Dimmer Range Bar */}
          <div className="mt-1.5 px-1 flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={pct}
              onChange={(ev) => handleLiveBrightness(entity, Number(ev.target.value))}
              className="w-full accent-amber-400 h-1 cursor-pointer"
            />
          </div>

          {/* Companion Sub-buttons Row */}
          {hasSubs && subs && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
              {subs.musicMode && (
                <button
                  type="button"
                  onClick={() => handleLiveSubToggle(entity.entityId, "musicMode", subs.musicMode!)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer transition-all ${
                    subs.musicMode.isOn
                      ? "bg-amber-500/25 border-amber-400/60 text-amber-200"
                      : "bg-white/5 border-white/10 text-gray-300"
                  }`}
                >
                  ♪ MUSIC MODE • {subs.musicMode.isOn ? "ON" : "OFF"}
                </button>
              )}
              {subs.reactBass && (
                <button
                  type="button"
                  onClick={() => handleLiveSubToggle(entity.entityId, "reactBass", subs.reactBass!)}
                  title="React to Bass"
                  className={`w-7 h-7 rounded-full flex items-center justify-center border text-xs cursor-pointer ${
                    subs.reactBass.isOn
                      ? "bg-amber-400 text-black border-amber-300"
                      : "bg-white/5 border-white/10 text-gray-400"
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              )}
              {subs.reactMids && (
                <button
                  type="button"
                  onClick={() => handleLiveSubToggle(entity.entityId, "reactMids", subs.reactMids!)}
                  title="React to Mids"
                  className={`w-7 h-7 rounded-full flex items-center justify-center border text-xs cursor-pointer ${
                    subs.reactMids.isOn
                      ? "bg-amber-400 text-black border-amber-300"
                      : "bg-white/5 border-white/10 text-gray-400"
                  }`}
                >
                  <Music className="w-3.5 h-3.5" />
                </button>
              )}
              {subs.reactTreble && (
                <button
                  type="button"
                  onClick={() => handleLiveSubToggle(entity.entityId, "reactTreble", subs.reactTreble!)}
                  title="React to Treble"
                  className={`w-7 h-7 rounded-full flex items-center justify-center border text-xs cursor-pointer ${
                    subs.reactTreble.isOn
                      ? "bg-amber-400 text-black border-amber-300"
                      : "bg-white/5 border-white/10 text-gray-400"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      );
    }

    // Standard Switch / Trigger / Scene / Climate / Curtain card
    return (
      <div
        key={`${context}-${entity.entityId}`}
        draggable
        onDragStart={() => setDraggedEntityId(entity.entityId)}
        onDragOver={(ev) => ev.preventDefault()}
        onDrop={() => handleDropEntity(entity.entityId)}
        className={`group/card rounded-2xl border px-3 py-2.5 flex items-center justify-between gap-2 transition-all ${
          draggedEntityId === entity.entityId
            ? "border-cyan-400 ring-2 ring-cyan-400/40 opacity-70"
            : "border-white/15 bg-[#0D1322]/90 hover:border-cyan-400/50"
        }`}
      >
        <div
          onClick={() => handleLiveToggle(entity)}
          className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
        >
          <GripVertical className="w-3.5 h-3.5 text-white/35 shrink-0 cursor-grab" />
          <div
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 border ${
              entity.isOn
                ? "bg-cyan-500/20 border-cyan-400/50 text-cyan-300"
                : "bg-white/5 border-white/10 text-gray-400"
            }`}
          >
            {entity.type === "climate" ? (
              <Snowflake className="w-4 h-4" />
            ) : entity.type === "automation" || entity.type === "script" ? (
              <Sparkles className="w-4 h-4 text-amber-300" />
            ) : entity.type === "scene" ? (
              <Film className="w-4 h-4 text-purple-300" />
            ) : (
              <Zap className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            {isEditing ? (
              <input
                autoFocus
                value={editingDraft}
                onChange={(ev) => setEditingDraft(ev.target.value)}
                onKeyDown={(ev) => {
                  if (ev.key === "Enter") commitRename(entity.entityId);
                  if (ev.key === "Escape") setEditingId(null);
                }}
                onBlur={() => commitRename(entity.entityId)}
                onClick={(ev) => ev.stopPropagation()}
                className="w-full px-2 py-0.5 text-xs rounded bg-black/80 border border-cyan-400 text-white outline-none"
              />
            ) : (
              <div className="text-xs font-bold text-white truncate">{displayName}</div>
            )}
            {layoutConfig.showEntityId && (
              <div className="text-[10px] font-mono text-gray-400 truncate">{entity.entityId}</div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {entity.type === "climate" ? (
            <div className="flex items-center gap-1 bg-cyan-500/10 border border-cyan-500/30 rounded-full px-2 py-0.5 text-[11px] font-mono text-cyan-300">
              <button type="button" onClick={() => handleLiveTemp(entity, -1)} className="px-1 hover:text-white cursor-pointer">
                -
              </button>
              <span>{Math.round(entity.targetTemp ?? 22)}°C</span>
              <button type="button" onClick={() => handleLiveTemp(entity, 1)} className="px-1 hover:text-white cursor-pointer">
                +
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => handleLiveToggle(entity)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer ${
                entity.type === "automation" || entity.type === "script"
                  ? "bg-amber-500/20 border-amber-400/40 text-amber-200 hover:bg-amber-500/30"
                  : entity.type === "scene"
                  ? "bg-purple-500/20 border-purple-400/40 text-purple-300"
                  : entity.isOn
                  ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
                  : "bg-white/5 border-white/10 text-gray-400"
              }`}
            >
              {entity.type === "automation" || entity.type === "script"
                ? isAr
                  ? "تشغيل"
                  : "RUN"
                : entity.type === "scene"
                ? "PLAY"
                : entity.isOn
                ? "ON"
                : "OFF"}
            </button>
          )}
          {controlStrip}
        </div>
      </div>
    );
  };

  const filteredCatalog = orderedEntities.filter((e) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      getDisplayName(e).toLowerCase().includes(q) ||
      e.entityId.toLowerCase().includes(q)
    );
  });

  const quickbarWidthPct = Math.round(((layoutConfig.quickbarWidthDp - 360) / (540 - 360)) * 12 + 30);

  return (
    <div className="space-y-6 pb-16" dir={isAr ? "rtl" : "ltr"}>
      {/* Top Studio Header Bar */}
      <div className="rounded-2xl border border-cyan-500/25 bg-gradient-to-r from-[#0A1120] via-[#070B16] to-[#0D1324] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0 shadow-[0_0_24px_rgba(34,211,238,0.25)]">
            <Tv className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-white">
                {isAr ? "مرآة واستوديو شاشة التلفزيون (Live Mirror)" : "QuazHome TV Mirror & Layout Studio"}
              </h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold border flex items-center gap-1.5 ${
                  currentTv?.isOnline
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : "bg-slate-500/15 text-slate-300 border-white/15"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    currentTv?.isOnline ? "bg-emerald-400 animate-pulse" : "bg-slate-400"
                  }`}
                />
                {currentTv?.isOnline
                  ? isAr
                    ? "🟢 متصل الآن (LIVE ONLINE)"
                    : "LIVE ONLINE"
                  : isAr
                  ? "⚪ غير متصل (OFFLINE)"
                  : "OFFLINE"}
                {currentTv?.appVersion ? ` • v${currentTv.appVersion}` : ""}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-gray-400 mt-1">
              {isAr
                ? "نفس تصميم شاشة التلفزيون والـ QuickBar لايف على جهازك — اسحب ورتّب وعدّل الأسماء والمقاسات وهيتعكس على التلفزيون خلال ثانيتين."
                : "1:1 interactive mirror of your QuazHome TV Main Screen and Floating QuickBar. Drag, rename, resize, and changes reflect on TV within 2 seconds."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {devices.length > 0 && (
            <select
              value={selectedToken}
              onChange={(ev) => setSelectedToken(ev.target.value)}
              className="px-3 py-2 rounded-xl bg-black/50 border border-white/15 text-xs font-semibold text-white outline-none"
            >
              {devices.map((d) => (
                <option key={d.deviceToken} value={d.deviceToken}>
                  {d.isOnline ? "🟢 LIVE" : "⚪ Offline"} • {d.name} [#{d.shortId || d.deviceToken.slice(-6)}]
                </option>
              ))}
            </select>
          )}

          <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={autoPush}
              onChange={(ev) => setAutoPush(ev.target.checked)}
              className="accent-cyan-400"
            />
            <span>{isAr ? "مزامنة فورية تلقائية" : "Auto-Sync to TV"}</span>
          </label>

          <button
            type="button"
            onClick={() => loadEntities(selectedToken)}
            disabled={loadingEntities || !selectedToken}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-gray-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingEntities ? "animate-spin" : ""}`} />
            <span>{isAr ? "تحديث الحالات" : "Refresh"}</span>
          </button>

          <button
            type="button"
            onClick={() => pushCustomization(selectedSet, entityOrder, customNames, layoutConfig)}
            disabled={saving || !selectedToken}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-cyan-500/25 cursor-pointer"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{isAr ? "حفظ وعكس على التلفزيون" : "Push to TV Now"}</span>
          </button>
        </div>
      </div>

      {/* Offline / Duplicate TV Warning Banner */}
      {currentTv && !currentTv.isOnline && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {isAr
                ? `هذا الربط [#${currentTv.shortId || currentTv.deviceToken.slice(-6)}] غير متصل حالياً (ربط قديم). لن يظهر التعديل على التلفزيون إلا عند اختيار الربط الأخضر LIVE أو تشغيل التطبيق على الشاشة.`
                : `Pairing [#${currentTv.shortId || currentTv.deviceToken.slice(-6)}] is currently OFFLINE. Switch to an online LIVE TV or open QuazHome on your TV.`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {devices.find((d) => d.isOnline) && (
              <button
                type="button"
                onClick={() => setSelectedToken(devices.find((d) => d.isOnline)!.deviceToken)}
                className="px-3 py-1.5 rounded-xl bg-emerald-500 text-black font-bold hover:bg-emerald-400 cursor-pointer"
              >
                {isAr ? "التحويل إلى الشاشة المتصلة LIVE" : "Switch to LIVE TV"}
              </button>
            )}
            {devices.length > 1 && (
              <button
                type="button"
                onClick={() => handleDeletePairing(currentTv.deviceToken)}
                className="px-3 py-1.5 rounded-xl bg-red-500/20 border border-red-400/40 text-red-200 hover:bg-red-500/30 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isAr ? "حذف الربط القديم" : "Delete Old Pairing"}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Sync Banner & View Mode Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1.5 p-1 rounded-2xl bg-[#0A101E] border border-white/10">
          {(
            [
              { id: "split", label: isAr ? "الشاشة + QuickBar معاً" : "Split Mirror (Screen + QuickBar)" },
              { id: "main", label: isAr ? "الشاشة الرئيسية فقط" : "Main TV Screen" },
              { id: "quickbar", label: isAr ? "الـ QuickBar فقط" : "QuickBar Sidebar Only" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setViewMode(m.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                viewMode === m.id
                  ? "bg-cyan-500 text-black shadow-md shadow-cyan-500/30"
                  : "text-gray-400 hover:text-white"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 text-xs">
          {saving ? (
            <span className="px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-400/30 text-amber-300 font-semibold flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {isAr ? "جاري الإرسال للتلفزيون..." : "Syncing to TV..."}
            </span>
          ) : syncMessage ? (
            <span className="px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {syncMessage} {syncVersion ? `(v${syncVersion % 100000})` : ""}
            </span>
          ) : null}

          <Link
            href="/tv/portal"
            className="text-gray-400 hover:text-cyan-300 flex items-center gap-1 text-xs"
          >
            <span>{isAr ? "البوابة الكلاسيكية" : "Classic Portal"}</span>
            <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* Main Split Workspace: Left 1:1 TV Mirror (68%) | Right Layout Inspector (32%) */}
      {loadingDevices ? (
        <div className="p-16 rounded-3xl border border-white/10 bg-[#070B16] flex items-center justify-center gap-3 text-gray-400">
          <Loader2 className="w-5 h-5 animate-spin text-cyan-400" />
          <span>{isAr ? "جاري تحميل أجهزة التلفزيون المرتبطة..." : "Loading paired TVs..."}</span>
        </div>
      ) : devices.length === 0 ? (
        <div className="p-12 rounded-3xl border border-white/10 bg-[#070B16] text-center space-y-3">
          <Tv className="w-12 h-12 text-gray-500 mx-auto" />
          <h3 className="text-lg font-bold text-white">{isAr ? "لا توجد شاشة مربوطة" : "No Paired TV Found"}</h3>
          <Link href="/tv/pair" className="inline-flex px-5 py-2.5 rounded-xl bg-cyan-500 text-black font-bold text-xs">
            {isAr ? "ربط التلفزيون الآن" : "Pair TV Now"}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT STAGE: 1:1 INTERACTIVE TV MIRROR */}
          <div className="xl:col-span-8">
            <div
              className="relative w-full rounded-3xl border-2 border-cyan-500/30 bg-[#060913] overflow-hidden shadow-[0_0_60px_rgba(0,0,0,0.8)]"
              style={{ minHeight: "640px" }}
              dir="ltr"
            >
              {/* Subtle Cosmic Constellation SVG Backdrop matching QuazHome TV */}
              <svg
                className="absolute inset-0 w-full h-full opacity-25 pointer-events-none"
                viewBox="0 0 1200 680"
                preserveAspectRatio="none"
              >
                <g stroke="#38BDF8" strokeWidth="0.9" strokeOpacity="0.45" fill="none">
                  <polyline points="80,580 260,440 420,250 560,360 720,290 920,420 1120,180" />
                  <polyline points="260,440 410,590 560,360 460,510" />
                  <polyline points="720,290 880,140 1050,260 920,420" />
                </g>
                {[
                  [80, 580],
                  [260, 440],
                  [420, 250],
                  [560, 360],
                  [720, 290],
                  [920, 420],
                  [1120, 180],
                  [410, 590],
                  [880, 140],
                  [1050, 260],
                ].map(([cx, cy], idx) => (
                  <circle key={idx} cx={cx} cy={cy} r="3" fill="#38BDF8" />
                ))}
              </svg>

              {/* TV MAIN SCREEN LAYER */}
              {viewMode !== "quickbar" && (
                <div className="relative z-10 p-6 md:p-8">
                  {/* Top Bar matching tv_main.png */}
                  <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
                    <div className="flex items-center gap-3">
                      <img src="/logo.png" alt="QuazHome" className="w-10 h-10 object-contain" />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-2xl font-black tracking-tight bg-gradient-to-r from-cyan-400 via-sky-200 to-white bg-clip-text text-transparent">
                            QuazHome
                          </span>
                          <span className="px-2 py-0.5 text-[10px] font-black rounded-md bg-cyan-500/15 border border-cyan-400/40 text-cyan-300">
                            TV
                          </span>
                        </div>
                        <div className="text-[10px] tracking-[0.22em] text-gray-400 font-semibold">
                          AUTOMATE • CONNECT • CONTROL
                        </div>
                        <div className="text-[11px] text-gray-500">
                          منظومة التحكم بالمنزل الذكي عبر شاشة التلفزيون والبروجكتور
                        </div>
                      </div>
                    </div>

                    <div className="px-3.5 py-1.5 rounded-full bg-white/5 border border-white/10 text-xs text-gray-300 font-mono">
                      الإصدار: v{currentTv?.appVersion || "1.2.13"} (Official Edition)
                    </div>
                  </div>

                  {/* Connection Pill + Action Buttons Bar matching tv_main.png */}
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-white/10">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" />
                      <span>متصل بـ {currentTv?.haUrl || "https://home.quazlink.site"} بنجاح ✨</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => loadEntities(selectedToken)}
                        className="px-3 py-1.5 rounded-xl bg-sky-500/10 border border-sky-400/35 text-xs font-bold text-sky-200 hover:bg-sky-500/20 cursor-pointer"
                      >
                        🔄 تحديث الأجهزة
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode(viewMode === "split" ? "main" : "split")}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/50 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                      >
                        ⚡ القائمة العائمة
                      </button>
                      <span className="px-3 py-1.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-xs font-bold text-cyan-200 opacity-85">
                        🎮 تجربة شريط الترجمة
                      </span>
                      <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/15 text-xs font-bold text-gray-300 opacity-85">
                        ⚙️ إعدادات الريموت والربط
                      </span>
                    </div>
                  </div>

                  {/* Main TV Dashboard Grid */}
                  <div className="space-y-5 max-h-[540px] overflow-y-auto pr-1">
                    {groupedVisible.length === 0 ? (
                      <div className="py-16 text-center text-gray-500 text-sm">
                        {isAr ? "كل الأجهزة مخفية — فعّل جهاز من القائمة الجانبية." : "All entities hidden — enable devices from the inspector."}
                      </div>
                    ) : (
                      groupedVisible.map((grp) => (
                        <div key={`main-grp-${grp.id}`} className="space-y-2.5">
                          {layoutConfig.showGroupHeaders && (
                            <div className="text-xs font-bold text-cyan-300 tracking-wide px-1">
                              {grp.title}
                            </div>
                          )}
                          <div
                            className={`grid gap-3 ${
                              layoutConfig.mainGridColumns === 1 ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"
                            }`}
                          >
                            {grp.items.map((item) => renderTvCard(item, "main"))}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* FLOATING SIDE QUICKBAR OVERLAY LAYER (1:1 Mirror of tv_quickbar_live.png) */}
              {viewMode !== "main" && (
                <div
                  className={`${
                    viewMode === "split"
                      ? `absolute top-0 bottom-0 z-20 ${
                          layoutConfig.quickbarSide === "left" ? "left-0 border-r" : "right-0 border-l"
                        }`
                      : "relative z-20 mx-auto my-4 border rounded-3xl"
                  } border-cyan-400/30 flex flex-col shadow-[0_0_50px_rgba(0,0,0,0.9)] transition-all duration-300`}
                  style={{
                    width: viewMode === "split" ? `${quickbarWidthPct}%` : `${Math.min(540, layoutConfig.quickbarWidthDp)}px`,
                    minWidth: viewMode === "split" ? "300px" : undefined,
                    height: viewMode === "quickbar" ? "620px" : "100%",
                    backgroundColor: `rgba(8, 12, 23, ${layoutConfig.quickbarOpacity / 100})`,
                    backdropFilter: "blur(16px)",
                  }}
                >
                  {/* QuickBar Header */}
                  <div className="px-4 pt-4 pb-3 border-b border-cyan-400/20 flex items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-2">
                      <img src="/logo.png" alt="Logo" className="w-5 h-5 object-contain" />
                      <span className="text-sm font-black bg-gradient-to-r from-cyan-400 to-white bg-clip-text text-transparent">
                        QuazHome
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-[9px] font-black text-cyan-300">
                        TV
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono text-gray-400">LIVE</span>
                      <span className="px-2.5 py-1 rounded-lg bg-red-500/20 border border-red-400/40 text-[10px] font-bold text-red-200">
                        ✕ إغلاق
                      </span>
                    </div>
                  </div>

                  {/* QuickBar Scrollable Cards */}
                  <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
                    {groupedVisible.map((grp) => (
                      <div key={`qb-grp-${grp.id}`} className="space-y-2">
                        {layoutConfig.showGroupHeaders && (
                          <div className="text-[11px] font-bold text-cyan-300 px-1">{grp.title}</div>
                        )}
                        <div className="space-y-2">{grp.items.map((item) => renderTvCard(item, "quickbar"))}</div>
                      </div>
                    ))}
                  </div>

                  {/* QuickBar Non-Overlapping Footer */}
                  <div className="px-3 py-2.5 border-t border-white/10 bg-black/40 text-center text-[10px] text-gray-400 shrink-0">
                    {layoutConfig.autoCloseSeconds > 0
                      ? `⏳ إغلاق تلقائي بعد ${layoutConfig.autoCloseSeconds} ثوانٍ • [Back] للإغلاق • ◄ ► لحرارة التكييف`
                      : "✕ اضغط [Back] للإغلاق • ◄ ► للتحكم في التكييف والسطوع"}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT INSPECTOR PANEL (32%): LAYOUT, SIDEBAR SIDE/WIDTH/OPACITY, GROUP ORDER, ENTITY VISIBILITY */}
          <div className="xl:col-span-4 space-y-5">
            {/* QuickBar & Screen Layout Settings */}
            <div className="rounded-2xl border border-white/10 bg-[#0A101E]/90 p-5 space-y-4">
              <div className="flex items-center gap-2 text-sm font-extrabold text-white">
                <Sliders className="w-4 h-4 text-cyan-400" />
                <span>{isAr ? "تخصيص شكل الـ QuickBar والشاشة" : "QuickBar & Screen Layout"}</span>
              </div>

              {/* Side Picker */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-gray-400">
                  {isAr ? "مكان القائمة العائمة (QuickBar Side)" : "QuickBar Dock Side"}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLayoutConfig((p) => ({ ...p, quickbarSide: "left" }))}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      layoutConfig.quickbarSide === "left"
                        ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                        : "bg-white/5 border-white/10 text-gray-400"
                    }`}
                  >
                    <PanelLeft className="w-3.5 h-3.5" />
                    <span>{isAr ? "يسار الشاشة" : "Left"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutConfig((p) => ({ ...p, quickbarSide: "right" }))}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      layoutConfig.quickbarSide === "right"
                        ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                        : "bg-white/5 border-white/10 text-gray-400"
                    }`}
                  >
                    <PanelRight className="w-3.5 h-3.5" />
                    <span>{isAr ? "يمين الشاشة" : "Right"}</span>
                  </button>
                </div>
              </div>

              {/* QuickBar Width */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400 font-semibold">{isAr ? "عرض الـ QuickBar" : "QuickBar Width"}</span>
                  <span className="font-mono text-cyan-300">{layoutConfig.quickbarWidthDp}dp</span>
                </div>
                <input
                  type="range"
                  min={360}
                  max={540}
                  step={10}
                  value={layoutConfig.quickbarWidthDp}
                  onChange={(ev) =>
                    setLayoutConfig((p) => ({ ...p, quickbarWidthDp: Number(ev.target.value) }))
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              {/* QuickBar Opacity */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-400 font-semibold">{isAr ? "تعتيم الخلفية" : "Background Opacity"}</span>
                  <span className="font-mono text-cyan-300">{layoutConfig.quickbarOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={75}
                  max={100}
                  step={1}
                  value={layoutConfig.quickbarOpacity}
                  onChange={(ev) =>
                    setLayoutConfig((p) => ({ ...p, quickbarOpacity: Number(ev.target.value) }))
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </div>

              {/* Auto-Close Timer */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-400">
                  <Clock className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{isAr ? "إغلاق تلقائي للـ QuickBar" : "Auto-Close Timeout"}</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[0, 10, 15, 30, 60].map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setLayoutConfig((p) => ({ ...p, autoCloseSeconds: sec }))}
                      className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                        layoutConfig.autoCloseSeconds === sec
                          ? "bg-cyan-500 text-black border-cyan-400"
                          : "bg-white/5 border-white/10 text-gray-400"
                      }`}
                    >
                      {sec === 0 ? (isAr ? "يدوي" : "Manual") : `${sec}s`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Main Grid Columns */}
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-gray-400">
                  {isAr ? "تخطيط أعمدة الشاشة الرئيسية" : "Main Screen Grid Columns"}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLayoutConfig((p) => ({ ...p, mainGridColumns: 1 }))}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      layoutConfig.mainGridColumns === 1
                        ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                        : "bg-white/5 border-white/10 text-gray-400"
                    }`}
                  >
                    <Rows2 className="w-3.5 h-3.5" />
                    <span>{isAr ? "عمود واحد" : "1 Column"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutConfig((p) => ({ ...p, mainGridColumns: 2 }))}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                      layoutConfig.mainGridColumns === 2
                        ? "bg-cyan-500/20 border-cyan-400 text-cyan-200"
                        : "bg-white/5 border-white/10 text-gray-400"
                    }`}
                  >
                    <Columns2 className="w-3.5 h-3.5" />
                    <span>{isAr ? "عمودين (Grid)" : "2 Columns"}</span>
                  </button>
                </div>
              </div>

              {/* Visibility Checkboxes */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                {(
                  [
                    {
                      key: "showEntityId",
                      label: isAr ? "إظهار Entity ID تحت اسم الجهاز" : "Show technical Entity ID",
                    },
                    {
                      key: "showMusicMode",
                      label: isAr ? "إظهار أزرار Music Mode أسفل الإضاءة" : "Show Music Mode & Audio React row",
                    },
                    {
                      key: "showGroupHeaders",
                      label: isAr ? "إظهار عناوين الأقسام (Headers)" : "Show category group headers",
                    },
                    {
                      key: "lightSpanFullWidth",
                      label: isAr ? "فرد كروت الديمر بعرض الصف بالكامل" : "Dimmer cards span full row width",
                    },
                  ] as const
                ).map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer hover:border-cyan-400/40"
                  >
                    <span className="text-xs font-semibold text-gray-200">{opt.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(layoutConfig[opt.key])}
                      onChange={(ev) =>
                        setLayoutConfig((p) => ({ ...p, [opt.key]: ev.target.checked }))
                      }
                      className="accent-cyan-400 w-4 h-4"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Group Order Rearranger */}
            <div className="rounded-2xl border border-white/10 bg-[#0A101E]/90 p-5 space-y-3">
              <div className="text-sm font-extrabold text-white">
                {isAr ? "ترتيب الأقسام على التلفزيون" : "Section / Group Order"}
              </div>
              <div className="space-y-1.5">
                {layoutConfig.groupOrder.map((gid, idx) => (
                  <div
                    key={gid}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.03] border border-white/10 text-xs"
                  >
                    <span className="font-semibold text-gray-200">
                      {idx + 1}. {isAr ? GROUP_LABELS[gid]?.arShort : GROUP_LABELS[gid]?.enShort}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => moveGroup(gid, -1)}
                        disabled={idx === 0}
                        className="p-1 rounded bg-white/5 hover:bg-cyan-500/20 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveGroup(gid, 1)}
                        disabled={idx === layoutConfig.groupOrder.length - 1}
                        className="p-1 rounded bg-white/5 hover:bg-cyan-500/20 disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* All Entities Show/Hide Catalog */}
            <div className="rounded-2xl border border-white/10 bg-[#0A101E]/90 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-white">
                  {isAr ? "الأجهزة المتاحة (إظهار / إخفاء)" : "All Entities (Show / Hide)"}
                </span>
                <span className="text-[11px] font-mono text-cyan-300">
                  {selectedSet.size}/{orderedEntities.length}
                </span>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(ev) => setSearchQuery(ev.target.value)}
                  placeholder={isAr ? "بحث بالاسم أو ID..." : "Search entity name or ID..."}
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                {filteredCatalog.map((e) => {
                  const vis = selectedSet.has(e.entityId);
                  return (
                    <div
                      key={`cat-${e.entityId}`}
                      onClick={() => toggleVisibility(e.entityId)}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border text-xs cursor-pointer transition-colors ${
                        vis
                          ? "bg-cyan-500/10 border-cyan-400/30 text-white"
                          : "bg-white/[0.02] border-white/5 text-gray-500 hover:text-gray-300"
                      }`}
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="font-semibold truncate">{getDisplayName(e)}</div>
                        <div className="text-[10px] font-mono opacity-70 truncate">{e.entityId}</div>
                      </div>
                      {vis ? (
                        <Eye className="w-4 h-4 text-cyan-300 shrink-0" />
                      ) : (
                        <EyeOff className="w-4 h-4 text-gray-500 shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
