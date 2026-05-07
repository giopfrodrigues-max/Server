import { useState } from "react";
import {
  useListNpcs,
  useCreateNpc,
  useUpdateNpc,
  useDeleteNpc,
  getListNpcsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { SessionData } from "@/lib/session";
import type { Npc } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";

const PIN_COLORS = [
  { label: "Vermelho", value: "#dc2626" }, { label: "Azul", value: "#2563eb" },
  { label: "Verde", value: "#16a34a" }, { label: "Roxo", value: "#9333ea" },
  { label: "Laranja", value: "#ea580c" }, { label: "Rosa", value: "#db2777" },
  { label: "Ciano", value: "#0891b2" }, { label: "Amarelo", value: "#ca8a04" },
];

const ATTR_KEYS = ["forca", "resistencia", "destreza", "inteligencia", "carisma", "percepcao", "furtividade", "iniciativa"];
const ATTR_LABELS: Record<string, string> = {
  forca: "Força", resistencia: "Resistência", destreza: "Destreza",
  inteligencia: "Inteligência", carisma: "Carisma", percepcao: "Percepção",
  furtividade: "Furtividade", iniciativa: "Iniciativa",
};

interface Props {
  session: SessionData;
  onNpcUpdate?: () => void;
}

interface CreateForm {
  name: string;
  maxHp: number;
  pinColor: string;
  randomize: boolean;
  randomizeMin: number;
  randomizeMax: number;
  genImage: boolean;
  imageDesc: string;
}

const DEFAULT_CREATE: CreateForm = {
  name: "", maxHp: 50, pinColor: "#dc2626",
  randomize: true, randomizeMin: 5, randomizeMax: 20,
  genImage: false, imageDesc: "",
};

export default function Npcs({ session, onNpcUpdate }: Props) {
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [editingHp, setEditingHp] = useState<Record<number, string>>({});
  const [form, setForm] = useState<CreateForm>(DEFAULT_CREATE);
  const [genLoading, setGenLoading] = useState(false);

  // Inline delete confirmation — stores npc.id pending deletion
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const { data: npcs = [], isLoading } = useListNpcs(
    session.sessionId,
    { token: session.token },
    { query: { queryKey: getListNpcsQueryKey(session.sessionId, { token: session.token }) } }
  );

  const createNpc = useCreateNpc({
    mutation: {
      onSuccess: () => {
        toast.success("PNJ criado com sucesso");
        qc.invalidateQueries({ queryKey: getListNpcsQueryKey(session.sessionId, { token: session.token }) });
        setShowCreate(false);
        setForm(DEFAULT_CREATE);
        onNpcUpdate?.();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Erro ao criar PNJ"),
    },
  });

  const updateNpc = useUpdateNpc({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListNpcsQueryKey(session.sessionId, { token: session.token }) });
        onNpcUpdate?.();
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Erro ao atualizar PNJ"),
    },
  });

  const deleteNpc = useDeleteNpc({
    mutation: {
      onSuccess: () => {
        toast.success("PNJ removido");
        qc.invalidateQueries({ queryKey: getListNpcsQueryKey(session.sessionId, { token: session.token }) });
        setConfirmDeleteId(null);
        onNpcUpdate?.();
      },
      onError: (err: unknown) => {
        toast.error(err instanceof Error ? err.message : "Erro ao remover PNJ");
        setConfirmDeleteId(null);
      },
    },
  });

  function setF<K extends keyof CreateForm>(key: K, val: CreateForm[K]) {
    setForm((p) => ({ ...p, [key]: val }));
  }

  async function handleCreate() {
    if (!form.name.trim()) { toast.error("Nome do PNJ é obrigatório"); return; }
    if (form.maxHp <= 0) { toast.error("HP máximo deve ser maior que 0"); return; }

    let pinImageUrl: string | null = null;
    if (form.genImage && form.imageDesc.trim()) {
      setGenLoading(true);
      try {
        const res = await fetch(`/api/generate-image?prompt=${encodeURIComponent(form.imageDesc + ", RPG NPC portrait, fantasy art")}&width=300&height=300`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json() as { url: string };
        pinImageUrl = json.url;
      } catch {
        toast.error("Erro ao gerar imagem, continuando sem imagem");
      } finally {
        setGenLoading(false);
      }
    }

    createNpc.mutate({
      sessionId: session.sessionId,
      data: {
        token: session.token,
        name: form.name.trim(),
        maxHp: form.maxHp,
        currentHp: form.maxHp,
        pinColor: form.pinColor,
        pinImageUrl,
        randomize: form.randomize,
        randomizeMin: form.randomizeMin,
        randomizeMax: form.randomizeMax,
      },
    });
  }

  function handleHpBlur(npc: Npc) {
    const val = Number(editingHp[npc.id] ?? npc.currentHp);
    const clamped = Math.max(0, Math.min(npc.maxHp, isNaN(val) ? npc.currentHp : val));
    updateNpc.mutate({
      sessionId: session.sessionId,
      npcId: npc.id,
      data: { token: session.token, currentHp: clamped },
    });
    setEditingHp((p) => { const n = { ...p }; delete n[npc.id]; return n; });
  }

  function handleConfirmDelete(npcId: number) {
    deleteNpc.mutate({
      sessionId: session.sessionId,
      npcId,
      data: { token: session.token },
    });
  }

  if (isLoading) return <p className="text-muted-foreground text-sm">Carregando PNJs...</p>;

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-rpg text-primary text-xl">Personagens Não-Jogáveis</h2>
        <Button className="bg-primary text-primary-foreground font-rpg text-sm" onClick={() => setShowCreate(true)} data-testid="button-create-npc">
          + Criar PNJ
        </Button>
      </div>

      {npcs.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <p className="text-lg mb-1">Nenhum PNJ criado</p>
          <p className="text-sm">Crie inimigos, aliados e figuras do mundo</p>
        </div>
      )}

      <div className="space-y-3">
        {npcs.map((npc) => {
          const attrs = npc.attributes as Record<string, number>;
          const hpPct = Math.max(0, Math.min(100, (npc.currentHp / npc.maxHp) * 100));
          const hpColor = hpPct > 50 ? "#16a34a" : hpPct > 25 ? "#ca8a04" : "#dc2626";
          const editVal = editingHp[npc.id] ?? String(npc.currentHp);
          const pendingDelete = confirmDeleteId === npc.id;

          return (
            <div key={npc.id} className="bg-card border border-border rounded-lg p-4" data-testid={`card-npc-${npc.id}`}>
              <div className="flex items-start gap-3">
                {npc.pinImageUrl ? (
                  <img src={npc.pinImageUrl} alt={npc.name} className="w-12 h-12 rounded-full object-cover border-2 border-destructive/40 shrink-0" />
                ) : (
                  <div className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold text-white border-2 border-destructive/40 shrink-0"
                    style={{ background: npc.pinColor ?? "#dc2626" }}>
                    {npc.name.charAt(0)}
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
                    <p className="font-rpg font-semibold text-foreground">{npc.name}</p>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">HP:</span>
                      <input
                        type="number" min={0} max={npc.maxHp}
                        value={editVal}
                        onChange={(e) => setEditingHp((p) => ({ ...p, [npc.id]: e.target.value }))}
                        onBlur={() => handleHpBlur(npc)}
                        className="w-14 text-center bg-background border border-input rounded px-1 py-0.5 text-sm font-code text-foreground"
                        data-testid={`input-npc-hp-${npc.id}`}
                      />
                      <span className="text-xs text-muted-foreground">/ {npc.maxHp}</span>
                    </div>
                  </div>

                  <div className="h-2 rounded-full bg-muted overflow-hidden mb-3">
                    <div className="h-full rounded-full transition-all" style={{ width: `${hpPct}%`, background: hpColor }} />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {ATTR_KEYS.filter((k) => attrs[k] != null).map((k) => (
                      <span key={k} className="text-xs bg-background border border-border px-1.5 py-0.5 rounded text-muted-foreground">
                        {ATTR_LABELS[k]}: <span className="text-foreground font-medium">{attrs[k]}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Delete button / inline confirmation */}
                <div className="shrink-0 flex flex-col items-end gap-1 mt-1">
                  {pendingDelete ? (
                    <div className="flex items-center gap-1 bg-destructive/10 border border-destructive/40 rounded px-2 py-1">
                      <span className="text-destructive text-xs">Remover?</span>
                      <button
                        className="text-destructive text-xs font-bold hover:text-destructive/80 px-1"
                        onClick={() => handleConfirmDelete(npc.id)}
                        disabled={deleteNpc.isPending}
                        data-testid={`button-confirm-delete-npc-${npc.id}`}
                      >
                        Sim
                      </button>
                      <span className="text-muted-foreground text-xs">|</span>
                      <button
                        className="text-muted-foreground text-xs hover:text-foreground px-1"
                        onClick={() => setConfirmDeleteId(null)}
                        data-testid={`button-cancel-delete-npc-${npc.id}`}
                      >
                        Não
                      </button>
                    </div>
                  ) : (
                    <button
                      className="text-destructive/60 text-xs hover:text-destructive transition-colors"
                      onClick={() => setConfirmDeleteId(npc.id)}
                      data-testid={`button-delete-npc-${npc.id}`}
                    >
                      Remover
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ─── Modal: Criar PNJ ─── */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="bg-card border-border max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-rpg text-primary text-xl">Criar PNJ</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            <div>
              <Label className="text-foreground">Nome</Label>
              <Input value={form.name} onChange={(e) => setF("name", e.target.value)} placeholder="Guarda Imperial" className="mt-1 bg-background border-input" data-testid="input-npc-name" />
            </div>

            <div>
              <Label className="text-foreground">HP Máximo: <span className="text-primary font-code">{form.maxHp}</span></Label>
              <Slider min={1} max={500} step={1} value={[form.maxHp]} onValueChange={([v]) => setF("maxHp", v)} className="mt-2" data-testid="slider-npc-hp" />
            </div>

            <div>
              <Label className="text-foreground text-xs">Cor do Pin</Label>
              <div className="flex gap-2 flex-wrap mt-1">
                {PIN_COLORS.map((c) => (
                  <button key={c.value} type="button" title={c.label}
                    className={`w-7 h-7 rounded-full border-2 transition-all ${form.pinColor === c.value ? "border-primary scale-110" : "border-transparent"}`}
                    style={{ background: c.value }}
                    onClick={() => setF("pinColor", c.value)}
                    data-testid={`button-npc-color-${c.label}`}
                  />
                ))}
              </div>
            </div>

            <div className="bg-background/50 rounded-lg border border-border p-3 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-foreground">Gerar Atributos Aleatórios</Label>
                <Switch checked={form.randomize} onCheckedChange={(v) => setF("randomize", v)} data-testid="switch-randomize" />
              </div>
              {form.randomize && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-muted-foreground text-xs">Mínimo: {form.randomizeMin}</Label>
                    <Slider min={1} max={15} step={1} value={[form.randomizeMin]} onValueChange={([v]) => setF("randomizeMin", v)} className="mt-1" />
                  </div>
                  <div>
                    <Label className="text-muted-foreground text-xs">Máximo: {form.randomizeMax}</Label>
                    <Slider min={5} max={30} step={1} value={[form.randomizeMax]} onValueChange={([v]) => setF("randomizeMax", v)} className="mt-1" />
                  </div>
                </div>
              )}
            </div>

            <div className="bg-background/50 rounded-lg border border-border p-3 space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-foreground">Gerar Imagem com IA</Label>
                <Switch checked={form.genImage} onCheckedChange={(v) => setF("genImage", v)} data-testid="switch-gen-image" />
              </div>
              {form.genImage && (
                <div>
                  <Input value={form.imageDesc} onChange={(e) => setF("imageDesc", e.target.value)} placeholder="Ex: guarda medieval com armadura escura" className="bg-background border-input" data-testid="input-npc-image-desc" />
                  <p className="text-muted-foreground text-xs mt-1">A geração pode levar alguns segundos</p>
                </div>
              )}
            </div>

            <Button className="w-full bg-primary text-primary-foreground font-rpg" onClick={handleCreate}
              disabled={createNpc.isPending || genLoading} data-testid="button-submit-npc">
              {createNpc.isPending || genLoading ? "Criando..." : "Criar PNJ"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
