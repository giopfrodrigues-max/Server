import { useState } from "react";
import {
  useListCharacters,
  useDeleteCharacter,
  getListCharactersQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { SessionData } from "@/lib/session";
import type { Character } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const ATTRS = [
  { key: "forca",        label: "Força"       },
  { key: "resistencia",  label: "Resistência" },
  { key: "destreza",     label: "Destreza"    },
  { key: "inteligencia", label: "Inteligência"},
  { key: "carisma",      label: "Carisma"     },
];

interface Props { session: SessionData; }

export default function TodosPersonagens({ session }: Props) {
  const qc = useQueryClient();
  const [selectedChar, setSelectedChar] = useState<Character | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const { data: characters = [], isLoading } = useListCharacters(
    session.sessionId,
    { token: session.token },
    { query: { queryKey: getListCharactersQueryKey(session.sessionId, { token: session.token }) } }
  );

  const deleteChar = useDeleteCharacter({
    mutation: {
      onSuccess: () => {
        toast.success("Personagem removido");
        qc.invalidateQueries({ queryKey: getListCharactersQueryKey(session.sessionId, { token: session.token }) });
        setSelectedChar(null);
        setConfirmDeleteId(null);
      },
      onError: (err: unknown) => {
        toast.error(err instanceof Error ? err.message : "Erro ao remover personagem");
        setConfirmDeleteId(null);
      },
    },
  });

  function handleConfirmDelete(char: Character) {
    deleteChar.mutate({
      sessionId: session.sessionId,
      characterId: char.id,
      data: { token: session.token },
    });
  }

  if (isLoading) return <p className="text-muted-foreground text-sm">Carregando personagens...</p>;

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-rpg text-primary text-xl">Personagens da Campanha</h2>
        <span className="text-muted-foreground text-sm">{characters.length} personagem(s)</span>
      </div>

      {characters.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <p className="text-lg mb-1">Nenhum personagem criado ainda</p>
          <p className="text-sm">Jogadores podem criar personagens ao entrar na campanha</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {characters.map((char) => {
          const sheet = char.sheet as Record<string, unknown>;
          const pages = (sheet.pages ?? []) as Array<{ type: string; fields?: Record<string, unknown> }>;
          const principal = pages.find((p) => p.type === "principal");
          const fields = (principal?.fields ?? {}) as Record<string, unknown>;
          const pendingDelete = confirmDeleteId === char.id;

          return (
            <div key={char.id} className="bg-card border border-border rounded-lg p-4 flex flex-col gap-3" data-testid={`card-char-${char.id}`}>
              <div className="flex items-center gap-3">
                {char.pinImageUrl ? (
                  <img src={char.pinImageUrl} alt={char.name} className="w-12 h-12 rounded-full object-cover border-2 border-primary/40" />
                ) : (
                  <div
                    className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold text-white border-2 border-primary/40"
                    style={{ background: char.pinColor ?? "#2563eb" }}
                  >
                    {char.name.charAt(0)}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-rpg font-semibold text-foreground truncate">{char.name}</p>
                  <p className="text-xs text-muted-foreground">{char.playerName}</p>
                  {fields.arma ? <p className="text-xs text-muted-foreground/70">{String(fields.arma)}</p> : null}
                </div>
              </div>

              <div className="space-y-1.5">
                {ATTRS.slice(0, 3).map((a) => {
                  const val = Number(fields[a.key] ?? 10);
                  return (
                    <div key={a.key}>
                      <div className="flex justify-between text-xs mb-0.5">
                        <span className="text-muted-foreground">{a.label}</span>
                        <span className="text-foreground font-medium">{val}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${(val / 20) * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex gap-2 mt-auto">
                <Button size="sm" variant="outline" className="flex-1 border-border text-xs"
                  onClick={() => setSelectedChar(char)} data-testid={`button-view-char-${char.id}`}>
                  Ver Ficha
                </Button>

                {pendingDelete ? (
                  <div className="flex gap-1 items-center bg-destructive/10 border border-destructive/40 rounded px-2 py-1">
                    <span className="text-destructive text-xs">Remover?</span>
                    <button
                      className="text-destructive text-xs font-bold hover:text-destructive/80 px-1"
                      onClick={() => handleConfirmDelete(char)}
                      disabled={deleteChar.isPending}
                      data-testid={`button-confirm-delete-char-${char.id}`}
                    >
                      Sim
                    </button>
                    <span className="text-muted-foreground text-xs">|</span>
                    <button
                      className="text-muted-foreground text-xs hover:text-foreground px-1"
                      onClick={() => setConfirmDeleteId(null)}
                      data-testid={`button-cancel-delete-char-${char.id}`}
                    >
                      Não
                    </button>
                  </div>
                ) : (
                  <Button size="sm" variant="outline"
                    className="border-destructive/50 text-destructive hover:bg-destructive/10 text-xs"
                    onClick={() => setConfirmDeleteId(char.id)}
                    disabled={deleteChar.isPending}
                    data-testid={`button-delete-char-${char.id}`}
                  >
                    Remover
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Ver ficha completa */}
      <Dialog open={!!selectedChar} onOpenChange={() => setSelectedChar(null)}>
        <DialogContent className="bg-card border-border max-w-2xl max-h-[80vh] overflow-y-auto">
          {selectedChar && (
            <>
              <DialogHeader>
                <DialogTitle className="font-rpg text-primary flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-white font-bold text-sm"
                    style={{ background: selectedChar.pinColor ?? "#2563eb" }}>
                    {selectedChar.name.charAt(0)}
                  </div>
                  {selectedChar.name}
                  <span className="text-muted-foreground font-sans font-normal text-sm">({selectedChar.playerName})</span>
                </DialogTitle>
              </DialogHeader>
              <div className="mt-4 space-y-4">
                {(() => {
                  const sheet = selectedChar.sheet as Record<string, unknown>;
                  const pages = (sheet.pages ?? []) as Array<{ type: string; title: string; fields?: Record<string, unknown>; items?: unknown[] }>;
                  const principal   = pages.find((p) => p.type === "principal");
                  const habilidades = pages.find((p) => p.type === "habilidades");
                  const lore        = pages.find((p) => p.type === "lore");
                  const fields      = (principal?.fields ?? {}) as Record<string, unknown>;
                  const skills      = ((habilidades?.items ?? []) as Array<{ id: string; nome: string; tipo: string; nivel: string }>);
                  const loreFields  = (lore?.fields ?? {}) as Record<string, unknown>;

                  return (
                    <>
                      <div className="grid grid-cols-3 gap-2 text-sm">
                        {[{ k: "idade", l: "Idade" }, { k: "nascimento", l: "Nascimento" }, { k: "arma", l: "Arma" }].map((f) =>
                          fields[f.k] ? (
                            <div key={f.k} className="bg-background/50 rounded p-2">
                              <p className="text-muted-foreground text-xs">{f.l}</p>
                              <p className="text-foreground">{String(fields[f.k])}</p>
                            </div>
                          ) : null
                        )}
                      </div>

                      <div>
                        <p className="font-rpg text-xs text-muted-foreground uppercase tracking-wider mb-2">Atributos</p>
                        <div className="grid grid-cols-2 gap-2">
                          {ATTRS.map((a) => {
                            const val = Number(fields[a.key] ?? 10);
                            return (
                              <div key={a.key} className="flex items-center gap-2">
                                <span className="text-muted-foreground text-xs w-20 shrink-0">{a.label}</span>
                                <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden">
                                  <div className="h-full rounded-full bg-primary" style={{ width: `${(val / 20) * 100}%` }} />
                                </div>
                                <span className="text-primary font-code text-xs w-5 text-right">{val}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {skills.length > 0 && (
                        <div>
                          <p className="font-rpg text-xs text-muted-foreground uppercase tracking-wider mb-2">Habilidades</p>
                          <div className="flex flex-wrap gap-2">
                            {skills.map((s) => (
                              <span key={s.id} className="text-xs bg-primary/15 text-primary px-2 py-1 rounded">
                                {s.nome} <span className="opacity-60">({s.tipo} · Nv {s.nivel})</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}

                      {loreFields.historia && (
                        <div>
                          <p className="font-rpg text-xs text-muted-foreground uppercase tracking-wider mb-2">História</p>
                          <p className="text-foreground text-sm leading-relaxed whitespace-pre-wrap">{String(loreFields.historia)}</p>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
