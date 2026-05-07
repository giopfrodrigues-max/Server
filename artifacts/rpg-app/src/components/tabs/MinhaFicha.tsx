import { useState, useEffect } from "react";
import { toast } from "sonner";
import {
  useGetCharacter,
  useUpdateCharacter,
  getGetCharacterQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import type { SessionData } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { ParchmentCard, DivisoriaRolar, NacaoAr, NacaoAgua, NacaoTerra } from "@/components/ui/parchment-card";

interface Props {
  session: SessionData;
  onSheetUpdate?: () => void;
}

const ATTRS = [
  { key: "forca",       label: "Força"        },
  { key: "resistencia", label: "Resistência"   },
  { key: "destreza",    label: "Destreza"      },
  { key: "inteligencia",label: "Inteligência"  },
  { key: "carisma",     label: "Carisma"       },
];

const SKILL_TYPES = ["Dobra", "Sub-dobra", "Especialidade", "Técnica", "Passiva"] as const;

function AttrBar({ value, max = 20 }: { value: number; max?: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="h-2 rounded-full bg-muted overflow-hidden">
      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
    </div>
  );
}

function AttrBarParchment({ value, max = 20 }: { value: number; max?: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="h-2 rounded-full overflow-hidden" style={{ background: "hsl(35,28%,68%)" }}>
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: "hsl(28,42%,38%)" }} />
    </div>
  );
}

export default function MinhaFicha({ session, onSheetUpdate }: Props) {
  const isMaster = session.role === "master";
  const charId = session.characterId;

  if (isMaster && !charId) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <p className="font-rpg text-primary text-lg mb-2">Painel do Mestre</p>
          <p className="text-muted-foreground text-sm">Use as outras abas para gerenciar personagens, PNJs e o mapa.</p>
        </div>
      </div>
    );
  }

  if (!charId) {
    return <p className="text-muted-foreground text-sm">Nenhum personagem associado.</p>;
  }

  return <CharSheet session={session} characterId={charId} onSheetUpdate={onSheetUpdate} />;
}

function CharSheet({ session, characterId, onSheetUpdate }: { session: SessionData; characterId: number; onSheetUpdate?: () => void }) {
  const qc = useQueryClient();
  const [genImageUrl, setGenImageUrl] = useState<string | null>(null);
  const [genLoading, setGenLoading] = useState(false);
  const [showAddSkill, setShowAddSkill] = useState(false);
  const [newSkill, setNewSkill] = useState({ nome: "", tipo: "Dobra" as typeof SKILL_TYPES[number], descricao: "", nivel: "1" });
  const [activeTab, setActiveTab] = useState("principal");
  const [localSheet, setLocalSheet] = useState<Record<string, unknown> | null>(null);

  const { data: character, isLoading } = useGetCharacter(
    session.sessionId,
    characterId,
    { token: session.token },
    {
      query: {
        enabled: !!characterId,
        queryKey: getGetCharacterQueryKey(session.sessionId, characterId, { token: session.token }),
      },
    }
  );

  const updateChar = useUpdateCharacter({
    mutation: {
      onSuccess: () => {
        toast.success("Ficha salva com sucesso");
        qc.invalidateQueries({ queryKey: getGetCharacterQueryKey(session.sessionId, characterId, { token: session.token }) });
        onSheetUpdate?.();
      },
      onError: (err: unknown) => {
        toast.error(err instanceof Error ? err.message : "Erro ao salvar");
      },
    },
  });

  useEffect(() => {
    if (character?.sheet) {
      setLocalSheet(character.sheet as Record<string, unknown>);
    }
  }, [character]);

  if (isLoading) return <p className="text-muted-foreground text-sm">Carregando ficha...</p>;
  if (!character || !localSheet || !characterId) return <p className="text-muted-foreground text-sm">Personagem não encontrado.</p>;

  const pages = (localSheet.pages ?? []) as Array<{ id: string; title: string; type: string; fields?: Record<string, unknown>; items?: unknown[] }>;
  const principal   = pages.find((p) => p.type === "principal");
  const habilidades = pages.find((p) => p.type === "habilidades");
  const lore        = pages.find((p) => p.type === "lore");

  function setField(pageType: string, key: string, value: unknown) {
    setLocalSheet((prev) => {
      if (!prev) return prev;
      const updatedPages = (prev.pages as Array<Record<string, unknown>>).map((page) => {
        if (page.type === pageType) {
          return { ...page, fields: { ...(page.fields as Record<string, unknown>), [key]: value } };
        }
        return page;
      });
      return { ...prev, pages: updatedPages };
    });
  }

  function addSkill() {
    if (!newSkill.nome.trim()) { toast.error("Nome da habilidade obrigatório"); return; }
    setLocalSheet((prev) => {
      if (!prev) return prev;
      const updatedPages = (prev.pages as Array<Record<string, unknown>>).map((page) => {
        if (page.type === "habilidades") {
          const items = [...((page.items ?? []) as unknown[]), { ...newSkill, id: Date.now().toString() }];
          return { ...page, items };
        }
        return page;
      });
      return { ...prev, pages: updatedPages };
    });
    setNewSkill({ nome: "", tipo: "Dobra", descricao: "", nivel: "1" });
    setShowAddSkill(false);
    toast.success("Habilidade adicionada");
  }

  function removeSkill(skillId: string) {
    setLocalSheet((prev) => {
      if (!prev) return prev;
      const updatedPages = (prev.pages as Array<Record<string, unknown>>).map((page) => {
        if (page.type === "habilidades") {
          const items = ((page.items ?? []) as Array<{ id: string }>).filter((s) => s.id !== skillId);
          return { ...page, items };
        }
        return page;
      });
      return { ...prev, pages: updatedPages };
    });
  }

  function handleSave() {
    updateChar.mutate({
      sessionId: session.sessionId,
      characterId,
      data: { token: session.token, sheet: localSheet ?? {} },
    });
  }

  async function handleGenImage() {
    if (!principal?.fields) return;
    const nome = String(principal?.fields?.nome ?? character?.name ?? "");
    setGenLoading(true);
    try {
      const res = await fetch(`/api/generate-image?prompt=${encodeURIComponent(`RPG character portrait, ${nome}, fantasy Avatar style, detailed art`)}&width=400&height=400`);
      const json = await res.json();
      setGenImageUrl(json.url);
    } catch {
      toast.error("Erro ao gerar imagem");
    } finally {
      setGenLoading(false);
    }
  }

  function handleUseAsPin() {
    if (!genImageUrl) return;
    updateChar.mutate({
      sessionId: session.sessionId,
      characterId,
      data: { token: session.token, pinImageUrl: genImageUrl, sheet: localSheet ?? {} },
    });
    toast.success("Imagem definida como pin");
  }

  const principalFields = (principal?.fields ?? {}) as Record<string, unknown>;
  const loreFields      = (lore?.fields ?? {}) as Record<string, unknown>;
  const skillItems      = ((habilidades?.items ?? []) as Array<{ id: string; nome: string; tipo: string; descricao: string; nivel: string }>);

  return (
    <div className="max-w-3xl mx-auto">
      {/* ── Cabeçalho da ficha ── */}
      <div className="flex items-start gap-4 mb-6 p-4 bg-card rounded-lg border border-border">
        <div className="flex-shrink-0 flex flex-col items-center gap-1">
          {(genImageUrl ?? character.pinImageUrl) ? (
            <img
              src={genImageUrl ?? character.pinImageUrl!}
              alt={character.name}
              className="w-20 h-20 rounded-full object-cover border-2 border-primary/50"
              data-testid="img-character"
            />
          ) : (
            <div
              className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold text-white border-2 border-primary/50"
              style={{ background: character.pinColor ?? "#2563eb" }}
            >
              {character.name.charAt(0)}
            </div>
          )}
          <button
            className="text-xs text-primary/70 hover:text-primary underline"
            onClick={handleGenImage}
            disabled={genLoading}
            data-testid="button-gen-image"
          >
            {genLoading ? "Gerando..." : "Gerar com IA"}
          </button>
          {genImageUrl && (
            <button
              className="text-xs text-accent-foreground hover:text-primary underline"
              onClick={handleUseAsPin}
              data-testid="button-use-as-pin"
            >
              Usar como Pin
            </button>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <p className="font-rpg text-primary text-xl font-semibold truncate">{character.name}</p>
          <p className="text-muted-foreground text-xs mb-2">{character.playerName}</p>
          <div className="grid grid-cols-3 gap-x-4 gap-y-1">
            {ATTRS.map((a) => (
              <div key={a.key}>
                <div className="flex justify-between text-xs mb-0.5">
                  <span className="text-muted-foreground">{a.label}</span>
                  <span className="text-foreground font-medium">{Number(principalFields[a.key] ?? 10)}</span>
                </div>
                <AttrBar value={Number(principalFields[a.key] ?? 10)} />
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Button
            size="sm"
            className="bg-primary text-primary-foreground font-rpg text-xs"
            onClick={handleSave}
            disabled={updateChar.isPending}
            data-testid="button-save-sheet"
          >
            {updateChar.isPending ? "Salvando..." : "Salvar"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-border text-xs"
            onClick={() => window.print()}
            data-testid="button-print-sheet"
          >
            Baixar PDF
          </Button>
        </div>
      </div>

      {/* ── Abas da ficha ── */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-muted border border-border mb-4">
          <TabsTrigger value="principal"   className="font-rpg text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            Principal
          </TabsTrigger>
          <TabsTrigger value="habilidades" className="font-rpg text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            Habilidades
          </TabsTrigger>
          <TabsTrigger value="lore"        className="font-rpg text-xs data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            Lore
          </TabsTrigger>
        </TabsList>

        {/* ── Principal ── */}
        <TabsContent value="principal">
          <ParchmentCard nacao="ar" className="rpg-sheet-print">
            {/* Símbolo da Nação do Ar — canto superior direito decorativo */}
            <div className="flex items-center justify-between mb-4">
              <p className="parchment-titulo font-rpg text-xs uppercase tracking-widest">Dados do Personagem</p>
              <NacaoAr className="w-7 h-7 text-amber-900/30" />
            </div>
            <DivisoriaRolar className="mb-4" />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-4">
              <div className="sm:col-span-3">
                <Label className="text-xs">Nome</Label>
                <Input
                  value={String(principalFields.nome ?? "")}
                  onChange={(e) => setField("principal", "nome", e.target.value)}
                  className="mt-1"
                  data-testid="input-char-nome"
                />
              </div>
              {[{ key: "idade", label: "Idade" }, { key: "nascimento", label: "Nascimento" }, { key: "arma", label: "Arma Principal" }].map((f) => (
                <div key={f.key}>
                  <Label className="text-xs">{f.label}</Label>
                  <Input
                    value={String(principalFields[f.key] ?? "")}
                    onChange={(e) => setField("principal", f.key, e.target.value)}
                    className="mt-1"
                    data-testid={`input-char-${f.key}`}
                  />
                </div>
              ))}
            </div>

            <DivisoriaRolar className="mb-4" />
            <p className="parchment-titulo font-rpg text-xs uppercase tracking-widest mb-3">Atributos</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {ATTRS.map((a) => (
                <div key={a.key}>
                  <div className="flex justify-between text-sm mb-1">
                    <Label>{a.label}</Label>
                    <span className="font-code font-semibold" style={{ color: "hsl(28,42%,35%)" }}>
                      {Number(principalFields[a.key] ?? 10)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <Slider
                      min={1} max={20} step={1}
                      value={[Number(principalFields[a.key] ?? 10)]}
                      onValueChange={([v]) => setField("principal", a.key, v)}
                      className="flex-1"
                      data-testid={`slider-${a.key}`}
                    />
                    <Input
                      type="number" min={1} max={20}
                      value={Number(principalFields[a.key] ?? 10)}
                      onChange={(e) => setField("principal", a.key, Number(e.target.value))}
                      className="w-14 text-center font-code"
                      data-testid={`input-${a.key}`}
                    />
                  </div>
                  <AttrBarParchment value={Number(principalFields[a.key] ?? 10)} />
                </div>
              ))}
            </div>
          </ParchmentCard>
        </TabsContent>

        {/* ── Habilidades ── */}
        <TabsContent value="habilidades">
          <ParchmentCard nacao="terra">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <p className="parchment-titulo font-rpg text-xs uppercase tracking-widest">Habilidades</p>
                <NacaoTerra className="w-6 h-6 text-amber-900/30" />
              </div>
              <button
                className="parchment-btn-primary font-rpg text-xs"
                onClick={() => setShowAddSkill(true)}
                data-testid="button-add-skill"
              >
                + Adicionar
              </button>
            </div>
            <DivisoriaRolar className="mb-4" />

            <div className="space-y-2">
              {skillItems.length === 0 && (
                <p className="text-center py-8 text-sm" style={{ color: "hsl(30,18%,42%)" }}>
                  Nenhuma habilidade adicionada ainda
                </p>
              )}
              {skillItems.map((s) => (
                <div key={s.id} className="p-3 rounded border flex gap-3" style={{ background: "hsl(40,25%,90%)", borderColor: "hsl(35,28%,58%)" }} data-testid={`card-skill-${s.id}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                      <span className="font-semibold text-sm" style={{ color: "hsl(28,22%,16%)" }}>{s.nome}</span>
                      <span className="parchment-badge">{s.tipo}</span>
                      <span className="text-xs" style={{ color: "hsl(30,18%,40%)" }}>Nível {s.nivel}</span>
                    </div>
                    {s.descricao && <p className="text-xs" style={{ color: "hsl(30,15%,38%)" }}>{s.descricao}</p>}
                  </div>
                  <button
                    className="parchment-destructive text-xs shrink-0 self-start mt-0.5"
                    onClick={() => removeSkill(s.id)}
                    data-testid={`button-remove-skill-${s.id}`}
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>
          </ParchmentCard>

          <Dialog open={showAddSkill} onOpenChange={setShowAddSkill}>
            <DialogContent className="bg-card border-border max-w-md">
              <DialogHeader>
                <DialogTitle className="font-rpg text-primary">Nova Habilidade</DialogTitle>
              </DialogHeader>
              <div className="space-y-3 mt-2">
                <div>
                  <Label className="text-foreground text-xs">Nome</Label>
                  <Input value={newSkill.nome} onChange={(e) => setNewSkill((p) => ({ ...p, nome: e.target.value }))} placeholder="Dobra de Fogo" className="mt-1 bg-background border-input" data-testid="input-skill-name" />
                </div>
                <div>
                  <Label className="text-foreground text-xs">Tipo</Label>
                  <select
                    value={newSkill.tipo}
                    onChange={(e) => setNewSkill((p) => ({ ...p, tipo: e.target.value as typeof SKILL_TYPES[number] }))}
                    className="mt-1 w-full rounded border border-input bg-background text-foreground px-3 py-2 text-sm"
                    data-testid="select-skill-type"
                  >
                    {SKILL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <Label className="text-foreground text-xs">Nível</Label>
                  <Input type="number" min={1} max={10} value={newSkill.nivel} onChange={(e) => setNewSkill((p) => ({ ...p, nivel: e.target.value }))} className="mt-1 bg-background border-input w-24" data-testid="input-skill-level" />
                </div>
                <div>
                  <Label className="text-foreground text-xs">Descrição</Label>
                  <Textarea value={newSkill.descricao} onChange={(e) => setNewSkill((p) => ({ ...p, descricao: e.target.value }))} placeholder="Descreva a habilidade..." className="mt-1 bg-background border-input resize-none" rows={3} data-testid="input-skill-desc" />
                </div>
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1 border-border" onClick={() => setShowAddSkill(false)}>Cancelar</Button>
                  <Button className="flex-1 bg-primary text-primary-foreground font-rpg" onClick={addSkill} data-testid="button-confirm-add-skill">Adicionar</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>
        </TabsContent>

        {/* ── Lore ── */}
        <TabsContent value="lore">
          <ParchmentCard nacao="agua">
            <div className="flex items-center justify-between mb-2">
              <p className="parchment-titulo font-rpg text-xs uppercase tracking-widest">Lore do Personagem</p>
              <NacaoAgua className="w-7 h-7 text-amber-900/30" />
            </div>
            <DivisoriaRolar className="mb-4" />

            <div className="space-y-5">
              <div>
                <Label className="text-sm font-rpg">Contexto de Mundo</Label>
                <Textarea
                  value={String(loreFields.contextoDeMundo ?? "")}
                  onChange={(e) => setField("lore", "contextoDeMundo", e.target.value)}
                  placeholder="O mundo em que seu personagem vive..."
                  className="mt-2 resize-none"
                  rows={5}
                  data-testid="input-lore-context"
                />
              </div>
              <DivisoriaRolar />
              <div>
                <Label className="text-sm font-rpg">História do Personagem</Label>
                <Textarea
                  value={String(loreFields.historia ?? "")}
                  onChange={(e) => setField("lore", "historia", e.target.value)}
                  placeholder="A história de vida do seu personagem..."
                  className="mt-2 resize-none"
                  rows={8}
                  data-testid="input-lore-history"
                />
              </div>
            </div>
          </ParchmentCard>
        </TabsContent>
      </Tabs>
    </div>
  );
}
