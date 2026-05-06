import { useState, useRef, useCallback } from "react";
import {
  useGetMap,
  useUpdateMap,
  useListCharacters,
  useListNpcs,
  useUpdateNpc,
  getGetMapQueryKey,
  getListNpcsQueryKey,
  getListCharactersQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { SessionData } from "@/lib/session";
import type { MapPin } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface Props {
  session: SessionData;
  onMapUpdate?: () => void;
  onNpcHpUpdate?: () => void;
}

export default function Mapa({ session, onMapUpdate, onNpcHpUpdate }: Props) {
  const qc = useQueryClient();
  const isMaster = session.role === "master";
  const canvasRef = useRef<HTMLDivElement>(null);

  const [draggingPin, setDraggingPin] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [editingHp, setEditingHp] = useState<Record<string, string>>({});
  const [imagePrompt, setImagePrompt] = useState("");
  const [genLoading, setGenLoading] = useState(false);

  const { data: mapState } = useGetMap(
    session.sessionId,
    { token: session.token },
    { query: { queryKey: getGetMapQueryKey(session.sessionId, { token: session.token }) } }
  );

  const { data: characters = [] } = useListCharacters(
    session.sessionId,
    { token: session.token },
    { query: { queryKey: getListCharactersQueryKey(session.sessionId, { token: session.token }) } }
  );

  const { data: npcs = [] } = useListNpcs(
    session.sessionId,
    { token: session.token },
    { query: { queryKey: getListNpcsQueryKey(session.sessionId, { token: session.token }) } }
  );

  const updateMap = useUpdateMap({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetMapQueryKey(session.sessionId, { token: session.token }) });
        onMapUpdate?.();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Erro ao salvar mapa"),
    },
  });

  const updateNpc = useUpdateNpc({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListNpcsQueryKey(session.sessionId, { token: session.token }) });
        onNpcHpUpdate?.();
      },
    },
  });

  const pins: MapPin[] = mapState?.pins ?? [];
  const bgImage = mapState?.imageUrl ?? null;

  function saveMap(newPins: MapPin[], newImage?: string | null) {
    if (!isMaster) return;
    updateMap.mutate({
      sessionId: session.sessionId,
      data: {
        token: session.token,
        imageUrl: newImage !== undefined ? newImage : bgImage,
        pins: newPins,
      },
    });
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      saveMap(pins, ev.target?.result as string);
    };
    reader.readAsDataURL(file);
  }

  async function handleGenImage() {
    if (!imagePrompt.trim()) { toast.error("Descreva o cenário"); return; }
    setGenLoading(true);
    try {
      const res = await fetch(`/api/generate-image?prompt=${encodeURIComponent(imagePrompt + ", fantasy RPG battle map, top down view, detailed")}&width=800&height=600`);
      const json = await res.json();
      saveMap(pins, json.url);
      setImagePrompt("");
      toast.success("Cenário gerado");
    } catch {
      toast.error("Erro ao gerar cenário");
    } finally {
      setGenLoading(false);
    }
  }

  function addPin(entityId: number, entityType: "character" | "npc", label: string, color: string | null, imageUrl: string | null, currentHp?: number, maxHp?: number) {
    const already = pins.find((p) => p.entityId === entityId && p.entityType === entityType);
    if (already) { toast.info(`${label} já está no mapa`); return; }
    const newPin: MapPin = {
      id: `${entityType}-${entityId}-${Date.now()}`,
      entityId,
      entityType,
      x: 50,
      y: 50,
      label,
      color,
      imageUrl,
      currentHp: currentHp ?? null,
      maxHp: maxHp ?? null,
    };
    saveMap([...pins, newPin]);
  }

  function removePin(pinId: string) {
    saveMap(pins.filter((p) => p.id !== pinId));
  }

  // Drag logic
  function handlePinMouseDown(e: React.MouseEvent, pinId: string) {
    if (!isMaster) return;
    e.preventDefault();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pin = pins.find((p) => p.id === pinId);
    if (!pin) return;
    const pinX = (pin.x / 100) * rect.width;
    const pinY = (pin.y / 100) * rect.height;
    setDragOffset({ x: e.clientX - rect.left - pinX, y: e.clientY - rect.top - pinY });
    setDraggingPin(pinId);
  }

  function handleCanvasMouseMove(e: React.MouseEvent) {
    if (!draggingPin) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left - dragOffset.x) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top - dragOffset.y) / rect.height) * 100));
    const newPins = pins.map((p) => p.id === draggingPin ? { ...p, x, y } : p);
    // optimistic local update without save (save on mouseup)
    qc.setQueryData(getGetMapQueryKey(session.sessionId, { token: session.token }), (old: unknown) => {
      if (!old || typeof old !== "object") return old;
      return { ...(old as object), pins: newPins };
    });
  }

  function handleCanvasMouseUp() {
    if (!draggingPin) return;
    const current = qc.getQueryData(getGetMapQueryKey(session.sessionId, { token: session.token })) as { pins: MapPin[] } | undefined;
    if (current?.pins) saveMap(current.pins);
    setDraggingPin(null);
  }

  function handleNpcHpBlur(pin: MapPin) {
    const val = Number(editingHp[pin.id] ?? pin.currentHp);
    const clamped = Math.max(0, Math.min(pin.maxHp ?? 9999, isNaN(val) ? (pin.currentHp ?? 0) : val));
    // update NPC in DB
    updateNpc.mutate({
      sessionId: session.sessionId,
      npcId: pin.entityId,
      data: { token: session.token, currentHp: clamped },
    });
    // update pin locally
    const newPins = pins.map((p) => p.id === pin.id ? { ...p, currentHp: clamped } : p);
    saveMap(newPins);
    setEditingHp((p) => { const n = { ...p }; delete n[pin.id]; return n; });
  }

  return (
    <div className="max-w-6xl mx-auto flex gap-4 h-[calc(100vh-200px)]">
      {/* ─── Sidebar ─── */}
      <div className="w-56 shrink-0 flex flex-col gap-3 overflow-y-auto">
        {/* Controls */}
        {isMaster && (
          <div className="bg-card border border-border rounded-lg p-3 space-y-2">
            <p className="font-rpg text-xs text-muted-foreground uppercase tracking-wider">Fundo do Mapa</p>
            <label className="block">
              <span className="text-xs text-primary cursor-pointer hover:underline">Carregar imagem</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} data-testid="input-map-image" />
            </label>
            <div className="flex gap-1">
              <Input
                value={imagePrompt}
                onChange={(e) => setImagePrompt(e.target.value)}
                placeholder="Descreva o cenário..."
                className="text-xs bg-background border-input h-7 px-2"
                data-testid="input-map-prompt"
              />
              <Button size="sm" className="bg-primary text-primary-foreground h-7 px-2 text-xs shrink-0" onClick={handleGenImage} disabled={genLoading} data-testid="button-gen-map">
                {genLoading ? "..." : "IA"}
              </Button>
            </div>
          </div>
        )}

        {/* Characters */}
        <div className="bg-card border border-border rounded-lg p-3">
          <p className="font-rpg text-xs text-muted-foreground uppercase tracking-wider mb-2">Personagens</p>
          <div className="space-y-1">
            {characters.map((c) => {
              const onMap = pins.some((p) => p.entityId === c.id && p.entityType === "character");
              return (
                <button
                  key={c.id}
                  onClick={() => isMaster && !onMap && addPin(c.id, "character", c.name, c.pinColor ?? null, c.pinImageUrl ?? null)}
                  disabled={onMap || !isMaster}
                  className={`w-full text-left flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors ${onMap ? "opacity-40" : isMaster ? "hover:bg-accent/30 cursor-pointer" : "cursor-default"}`}
                  data-testid={`button-add-char-pin-${c.id}`}
                >
                  <div className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-white text-xs font-bold" style={{ background: c.pinColor ?? "#2563eb" }}>
                    {c.name.charAt(0)}
                  </div>
                  <span className="truncate text-foreground">{c.name}</span>
                  {onMap && <span className="text-muted-foreground ml-auto shrink-0">no mapa</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* NPCs */}
        <div className="bg-card border border-border rounded-lg p-3">
          <p className="font-rpg text-xs text-muted-foreground uppercase tracking-wider mb-2">PNJs</p>
          <div className="space-y-1">
            {npcs.map((n) => {
              const onMap = pins.some((p) => p.entityId === n.id && p.entityType === "npc");
              return (
                <button
                  key={n.id}
                  onClick={() => isMaster && !onMap && addPin(n.id, "npc", n.name, n.pinColor ?? null, n.pinImageUrl ?? null, n.currentHp, n.maxHp)}
                  disabled={onMap || !isMaster}
                  className={`w-full text-left flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors ${onMap ? "opacity-40" : isMaster ? "hover:bg-accent/30 cursor-pointer" : "cursor-default"}`}
                  data-testid={`button-add-npc-pin-${n.id}`}
                >
                  <div className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-white text-xs font-bold" style={{ background: n.pinColor ?? "#dc2626" }}>
                    {n.name.charAt(0)}
                  </div>
                  <span className="truncate text-foreground">{n.name}</span>
                  {onMap && <span className="text-muted-foreground ml-auto shrink-0">no mapa</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ─── Canvas ─── */}
      <div className="flex-1 bg-card border border-border rounded-lg overflow-hidden relative select-none"
        ref={canvasRef}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp}
        style={{ cursor: draggingPin ? "grabbing" : "default" }}
        data-testid="map-canvas"
      >
        {bgImage ? (
          <img src={bgImage} alt="Mapa" className="w-full h-full object-cover" draggable={false} />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <div className="text-center text-muted-foreground">
              <p className="font-rpg text-lg mb-2">Mapa vazio</p>
              {isMaster && <p className="text-sm">Carregue uma imagem ou gere um cenário com IA</p>}
            </div>
          </div>
        )}

        {/* Pins */}
        {pins.map((pin) => {
          const hpPct = pin.maxHp ? Math.max(0, Math.min(100, ((pin.currentHp ?? 0) / pin.maxHp) * 100)) : null;
          const hpColor = hpPct != null ? (hpPct > 50 ? "#16a34a" : hpPct > 25 ? "#ca8a04" : "#dc2626") : null;
          const editVal = editingHp[pin.id] ?? String(pin.currentHp ?? "");

          return (
            <div
              key={pin.id}
              className="absolute flex flex-col items-center"
              style={{ left: `${pin.x}%`, top: `${pin.y}%`, transform: "translate(-50%, -100%)", zIndex: draggingPin === pin.id ? 100 : 10 }}
              onMouseDown={(e) => handlePinMouseDown(e, pin.id)}
              data-testid={`pin-${pin.id}`}
            >
              {/* Pin circle */}
              <div className={`relative ${isMaster ? "cursor-grab" : "cursor-default"}`}>
                {pin.imageUrl ? (
                  <img src={pin.imageUrl} alt={pin.label} className="w-10 h-10 rounded-full object-cover border-2 border-white shadow-lg" draggable={false} />
                ) : (
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm border-2 border-white shadow-lg"
                    style={{ background: pin.color ?? "#2563eb" }}
                  >
                    {pin.label.charAt(0)}
                  </div>
                )}
                {isMaster && (
                  <button
                    className="absolute -top-1 -right-1 w-4 h-4 bg-destructive text-white rounded-full text-xs flex items-center justify-center leading-none hover:bg-destructive/80"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => { e.stopPropagation(); removePin(pin.id); }}
                    data-testid={`button-remove-pin-${pin.id}`}
                  >
                    ×
                  </button>
                )}
              </div>

              {/* Label + HP */}
              <div className="mt-1 bg-black/70 rounded px-1.5 py-0.5 text-center min-w-max">
                <p className="text-white text-xs font-semibold leading-none mb-0.5">{pin.label}</p>
                {pin.entityType === "npc" && pin.maxHp && (
                  <>
                    {isMaster ? (
                      <input
                        type="number"
                        value={editVal}
                        onChange={(e) => setEditingHp((p) => ({ ...p, [pin.id]: e.target.value }))}
                        onBlur={() => handleNpcHpBlur(pin)}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="w-12 text-center bg-transparent text-xs font-code border-b border-white/50 text-white outline-none"
                        data-testid={`input-pin-hp-${pin.id}`}
                      />
                    ) : (
                      <p className="text-xs font-code" style={{ color: hpColor ?? "white" }}>{pin.currentHp}/{pin.maxHp}</p>
                    )}
                    <div className="h-1 w-full rounded-full bg-white/20 mt-0.5 overflow-hidden">
                      <div className="h-full rounded-full" style={{ width: `${hpPct ?? 0}%`, background: hpColor ?? "#16a34a" }} />
                    </div>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
