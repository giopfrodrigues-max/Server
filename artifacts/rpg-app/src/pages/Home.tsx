import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import {
  useCreateSession,
  useJoinSession,
  useListCharacters,
  useCreateCharacter,
  getListCharactersQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { loadSession, saveSession, clearSession, type SessionData } from "@/lib/session";
import type { Character } from "@workspace/api-client-react";

const PIN_COLORS = [
  { label: "Vermelho", value: "#dc2626" }, { label: "Azul", value: "#2563eb" },
  { label: "Verde", value: "#16a34a" }, { label: "Roxo", value: "#9333ea" },
  { label: "Laranja", value: "#ea580c" }, { label: "Rosa", value: "#db2777" },
  { label: "Ciano", value: "#0891b2" }, { label: "Amarelo", value: "#ca8a04" },
];

// ─── Schemas ─────────────────────────────────────────────────────────────────
const createSessionSchema = z.object({
  name: z.string().min(2, "Mínimo de 2 caracteres"),
  masterName: z.string().min(2, "Mínimo de 2 caracteres"),
  masterPassword: z.string().optional(),
});

const joinSchema = z.object({
  code: z.string().length(8, "O código tem exatamente 8 caracteres"),
  playerName: z.string().min(2, "Seu nome deve ter pelo menos 2 caracteres").optional(),
  password: z.string().optional(),
});

const newCharSchema = z.object({
  name: z.string().min(2, "Nome do personagem: mínimo 2 caracteres"),
  token: z.string().length(6, "Senha deve ter exatamente 6 dígitos").regex(/^\d+$/, "Apenas números"),
  pinColor: z.string().default("#2563eb"),
});

type CreateSessionForm = z.infer<typeof createSessionSchema>;
type JoinForm = z.infer<typeof joinSchema>;
type NewCharForm = z.infer<typeof newCharSchema>;

// ─── Component ───────────────────────────────────────────────────────────────
export default function Home() {
  const [, setLocation] = useLocation();
  const qc = useQueryClient();

  const [existingSession, setExistingSession] = useState<SessionData | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [showCharSelect, setShowCharSelect] = useState(false);
  const [showNewChar, setShowNewChar] = useState(false);

  // Join-as-master flow
  const [joinAsMaster, setJoinAsMaster] = useState(false);
  const [masterTokenInput, setMasterTokenInput] = useState("");
  const [masterTokenError, setMasterTokenError] = useState("");

  const [joinedSessionId, setJoinedSessionId] = useState<number>(0);
  const [joinedSessionName, setJoinedSessionName] = useState("");
  const [joinedSessionCode, setJoinedSessionCode] = useState("");
  const [joinedPlayerToken, setJoinedPlayerToken] = useState("");
  const [joinedPlayerName, setJoinedPlayerName] = useState("");

  const [charPins, setCharPins] = useState<Record<number, string>>({});
  const [pinErrors, setPinErrors] = useState<Record<number, string>>({});

  // Ref to hold the char PIN at mutation time (avoids stale closure)
  const charPinRef = useRef("");

  useEffect(() => {
    setExistingSession(loadSession());
  }, []);

  // ─── Mutations ───────────────────────────────────────────────────────────────
  const createSessionMut = useCreateSession({
    mutation: {
      onSuccess: (session) => {
        saveSession({
          role: "master", sessionId: session.id, sessionName: session.name,
          sessionCode: session.code, token: session.masterToken,
        });
        setShowCreate(false);
        setLocation(`/sessao/${session.id}`);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Erro ao criar campanha"),
    },
  });

  const joinSessionMut = useJoinSession({
    mutation: {
      onSuccess: (res) => {
        setJoinedPlayerToken(res.playerToken);
        setJoinedSessionId(res.sessionId);
        setShowJoin(false);
        setShowCharSelect(true);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Erro ao entrar. Verifique o código e senha."),
    },
  });

  const createCharMut = useCreateCharacter({
    mutation: {
      onSuccess: (character) => {
        // Use charPinRef (the PIN typed during creation) as the session token,
        // NOT joinedPlayerToken — they are different and must match character.playerToken
        saveSession({
          role: "player", sessionId: joinedSessionId, sessionName: joinedSessionName,
          sessionCode: joinedSessionCode, token: charPinRef.current,
          characterId: character.id, characterName: character.name, playerName: joinedPlayerName,
        });
        setShowCharSelect(false);
        setShowNewChar(false);
        setLocation(`/sessao/${joinedSessionId}`);
      },
      onError: (err: unknown) => toast.error(err instanceof Error ? err.message : "Erro ao criar personagem"),
    },
  });

  // ─── Forms ───────────────────────────────────────────────────────────────────
  const createForm = useForm<CreateSessionForm>({
    resolver: zodResolver(createSessionSchema),
    defaultValues: { name: "", masterName: "", masterPassword: "" },
  });

  const joinForm = useForm<JoinForm>({
    resolver: zodResolver(joinSchema),
    defaultValues: { code: "", playerName: "", password: "" },
  });

  const newCharForm = useForm<NewCharForm>({
    resolver: zodResolver(newCharSchema),
    defaultValues: { name: "", token: "", pinColor: "#2563eb" },
  });

  // ─── Handlers ────────────────────────────────────────────────────────────────
  function handleCreateSession(data: CreateSessionForm) {
    createSessionMut.mutate({
      data: {
        name: data.name,
        masterName: data.masterName,
        masterPassword: data.masterPassword || null,
      },
    });
  }

  async function handleJoin(data: JoinForm) {
    const code = data.code.toUpperCase();
    setMasterTokenError("");

    try {
      const res = await fetch(`/api/sessions/${code}`);
      if (!res.ok) { toast.error("Campanha não encontrada. Verifique o código."); return; }
      const session = await res.json() as { id: number; name: string; code: string; hasPassword: boolean };

      if (joinAsMaster) {
        // Master login — validate token by attempting a master-only request
        const tok = masterTokenInput.trim();
        if (!tok) { setMasterTokenError("Informe o token de mestre"); return; }

        // Quick server-side validation: list characters with the token —
        // the server returns full data (including playerTokens) only for master
        const check = await fetch(`/api/sessions/${session.id}/characters?token=${encodeURIComponent(tok)}`);
        if (!check.ok) {
          setMasterTokenError("Token de mestre inválido para esta campanha");
          return;
        }

        saveSession({
          role: "master",
          sessionId: session.id,
          sessionName: session.name,
          sessionCode: code,
          token: tok,
        });
        setShowJoin(false);
        setLocation(`/sessao/${session.id}`);
        return;
      }

      // Player flow
      if (!data.playerName?.trim() || data.playerName.trim().length < 2) {
        joinForm.setError("playerName", { message: "Seu nome deve ter pelo menos 2 caracteres" });
        return;
      }
      if (session.hasPassword && !data.password?.trim()) {
        joinForm.setError("password", { message: "Esta campanha exige senha" });
        return;
      }

      setJoinedSessionName(session.name);
      setJoinedSessionCode(code);
      setJoinedPlayerName(data.playerName.trim());
      joinSessionMut.mutate({
        sessionId: session.id,
        data: { playerName: data.playerName.trim(), password: data.password || null },
      });
    } catch {
      toast.error("Erro ao conectar. Tente novamente.");
    }
  }

  function handleCreateChar(data: NewCharForm) {
    // Store PIN in ref BEFORE firing the mutation so onSuccess can read it
    charPinRef.current = data.token;

    createCharMut.mutate({
      sessionId: joinedSessionId,
      data: {
        token: data.token,          // stored as character.playerToken in DB
        playerName: joinedPlayerName,
        name: data.name,
        pinColor: data.pinColor,
        sheet: {
          pages: [
            { id: "principal", title: "Principal", type: "principal", fields: { nome: data.name, idade: "", nascimento: "", arma: "", forca: 10, resistencia: 10, destreza: 10, inteligencia: 10, carisma: 10 } },
            { id: "habilidades", title: "Habilidades", type: "habilidades", items: [] },
            { id: "lore", title: "Lore", type: "lore", fields: { contextoDeMundo: "", historia: "" } },
          ],
        },
      },
    });
  }

  function handleSelectChar(char: Character) {
    const pin = charPins[char.id] ?? "";
    if (pin.length !== 6 || !/^\d+$/.test(pin)) {
      setPinErrors((p) => ({ ...p, [char.id]: "Senha deve ter 6 dígitos numéricos" }));
      return;
    }
    saveSession({
      role: "player", sessionId: joinedSessionId, sessionName: joinedSessionName,
      sessionCode: joinedSessionCode, token: pin,
      characterId: char.id, characterName: char.name, playerName: joinedPlayerName,
    });
    setShowCharSelect(false);
    setLocation(`/sessao/${joinedSessionId}`);
  }

  // Characters in joined session (for selection)
  const { data: sessionChars = [] } = useListCharacters(
    joinedSessionId,
    { token: "" },
    {
      query: {
        enabled: showCharSelect && joinedSessionId > 0,
        queryKey: getListCharactersQueryKey(joinedSessionId, { token: "" }),
      },
    }
  );

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      {/* Logo / Título */}
      <div className="text-center mb-10">
        <h1 className="font-rpg text-4xl md:text-5xl font-bold text-primary tracking-wide mb-2">
          Sistema de RPG Online
        </h1>
        <p className="text-muted-foreground text-sm tracking-widest uppercase">
          Plataforma de Gestão de Sessões
        </p>
        <div className="mt-4 h-px w-48 mx-auto bg-gradient-to-r from-transparent via-primary/50 to-transparent" />
      </div>

      {/* Continuar sessão anterior */}
      {existingSession && (
        <div className="w-full max-w-md mb-6 p-4 rounded-lg border border-primary/40 bg-primary/5 rpg-glow-sm">
          <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Sessão salva</p>
          <p className="font-rpg text-primary font-semibold text-lg">{existingSession.sessionName}</p>
          <p className="text-xs text-muted-foreground mb-3">
            {existingSession.role === "master" ? "Mestre" : `${existingSession.playerName} — ${existingSession.characterName}`}
            {" · "}
            <span className="font-code">{existingSession.sessionCode}</span>
          </p>
          <div className="flex gap-2">
            <Button className="flex-1 bg-primary text-primary-foreground font-rpg" onClick={() => setLocation(`/sessao/${existingSession.sessionId}`)} data-testid="button-continue-session">
              Continuar Sessão
            </Button>
            <Button variant="outline" className="border-border text-muted-foreground hover:text-foreground" onClick={() => { clearSession(); setExistingSession(null); }} data-testid="button-clear-session">
              Limpar
            </Button>
          </div>
        </div>
      )}

      {/* Ações principais */}
      <div className="w-full max-w-md space-y-3">
        <Button className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-rpg text-base tracking-wide" onClick={() => setShowCreate(true)} data-testid="button-create-campaign">
          Criar Campanha
        </Button>
        <Button variant="outline" className="w-full h-12 border-border text-foreground hover:border-primary/50 font-rpg text-base tracking-wide" onClick={() => { setShowJoin(true); setJoinAsMaster(false); setMasterTokenInput(""); setMasterTokenError(""); }} data-testid="button-join-campaign">
          Entrar em Campanha
        </Button>
      </div>

      {/* ─── Modal: Criar Campanha ─── */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="bg-card border-border max-w-md">
          <DialogHeader>
            <DialogTitle className="font-rpg text-primary text-xl">Nova Campanha</DialogTitle>
          </DialogHeader>
          <form onSubmit={createForm.handleSubmit(handleCreateSession)} className="space-y-4 mt-2">
            <div>
              <Label className="text-foreground">Nome da Campanha</Label>
              <Input {...createForm.register("name")} placeholder="A Queda do Império" className="mt-1 bg-background border-input text-foreground" data-testid="input-campaign-name" />
              {createForm.formState.errors.name && <p className="text-destructive text-xs mt-1">{createForm.formState.errors.name.message}</p>}
            </div>
            <div>
              <Label className="text-foreground">Seu Nome (Mestre)</Label>
              <Input {...createForm.register("masterName")} placeholder="Mestre das Sombras" className="mt-1 bg-background border-input text-foreground" data-testid="input-master-name" />
              {createForm.formState.errors.masterName && <p className="text-destructive text-xs mt-1">{createForm.formState.errors.masterName.message}</p>}
            </div>
            <div>
              <Label className="text-foreground">Senha da Campanha <span className="text-muted-foreground text-xs">(opcional)</span></Label>
              <Input {...createForm.register("masterPassword")} type="password" placeholder="Deixe vazio para campanha aberta" className="mt-1 bg-background border-input text-foreground" data-testid="input-campaign-password" />
            </div>
            <Button type="submit" className="w-full bg-primary text-primary-foreground font-rpg" disabled={createSessionMut.isPending} data-testid="button-submit-create">
              {createSessionMut.isPending ? "Criando..." : "Criar Campanha"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── Modal: Entrar em Campanha ─── */}
      <Dialog open={showJoin} onOpenChange={(open) => { setShowJoin(open); if (!open) { setJoinAsMaster(false); setMasterTokenInput(""); setMasterTokenError(""); }}}>
        <DialogContent className="bg-card border-border max-w-md">
          <DialogHeader>
            <DialogTitle className="font-rpg text-primary text-xl">Entrar na Campanha</DialogTitle>
          </DialogHeader>

          {/* Modo: Jogador / Mestre */}
          <div className="flex gap-1 p-1 bg-muted rounded-lg mt-1">
            <button
              className={`flex-1 py-1.5 rounded text-sm font-rpg transition-colors ${!joinAsMaster ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              onClick={() => { setJoinAsMaster(false); setMasterTokenError(""); }}
              data-testid="tab-join-player"
            >
              Jogador
            </button>
            <button
              className={`flex-1 py-1.5 rounded text-sm font-rpg transition-colors ${joinAsMaster ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
              onClick={() => { setJoinAsMaster(true); setMasterTokenError(""); }}
              data-testid="tab-join-master"
            >
              Mestre
            </button>
          </div>

          <form onSubmit={joinForm.handleSubmit(handleJoin)} className="space-y-4 mt-2">
            <div>
              <Label className="text-foreground">Código da Campanha</Label>
              <Input
                {...joinForm.register("code")}
                maxLength={8}
                placeholder="A3K9MZ2B"
                className="mt-1 bg-background border-input text-foreground font-code tracking-[0.3em] uppercase text-center text-lg"
                data-testid="input-session-code"
                onChange={(e) => joinForm.setValue("code", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""), { shouldValidate: true })}
              />
              {joinForm.formState.errors.code && <p className="text-destructive text-xs mt-1">{joinForm.formState.errors.code.message}</p>}
            </div>

            {joinAsMaster ? (
              /* ── Modo Mestre ── */
              <div>
                <Label className="text-foreground">Token de Mestre</Label>
                <p className="text-muted-foreground text-xs mb-1">O token foi exibido ao criar a campanha. Guarde-o com segurança.</p>
                <Input
                  type="password"
                  value={masterTokenInput}
                  onChange={(e) => { setMasterTokenInput(e.target.value); setMasterTokenError(""); }}
                  placeholder="Token gerado na criação da campanha"
                  className="mt-1 bg-background border-input text-foreground font-code"
                  data-testid="input-master-token"
                />
                {masterTokenError && <p className="text-destructive text-xs mt-1">{masterTokenError}</p>}
              </div>
            ) : (
              /* ── Modo Jogador ── */
              <>
                <div>
                  <Label className="text-foreground">Seu Nome</Label>
                  <Input {...joinForm.register("playerName")} placeholder="João" className="mt-1 bg-background border-input text-foreground" data-testid="input-player-name" />
                  {joinForm.formState.errors.playerName && <p className="text-destructive text-xs mt-1">{joinForm.formState.errors.playerName.message}</p>}
                </div>
                <div>
                  <Label className="text-foreground">Senha da Campanha <span className="text-muted-foreground text-xs">(se exigida)</span></Label>
                  <Input {...joinForm.register("password")} type="password" placeholder="Deixe vazio se não houver" className="mt-1 bg-background border-input text-foreground" data-testid="input-join-password" />
                  {joinForm.formState.errors.password && <p className="text-destructive text-xs mt-1">{joinForm.formState.errors.password.message}</p>}
                </div>
              </>
            )}

            <Button type="submit" className="w-full bg-primary text-primary-foreground font-rpg" disabled={joinSessionMut.isPending} data-testid="button-submit-join">
              {joinSessionMut.isPending ? "Verificando..." : joinAsMaster ? "Entrar como Mestre" : "Entrar como Jogador"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* ─── Modal: Seleção de Personagem ─── */}
      <Dialog open={showCharSelect} onOpenChange={() => {}}>
        <DialogContent className="bg-card border-border max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-rpg text-primary text-xl">Escolha seu Personagem</DialogTitle>
            <p className="text-muted-foreground text-sm">Selecione um personagem existente ou crie um novo</p>
          </DialogHeader>

          <div className="mt-2 space-y-3 max-h-72 overflow-y-auto pr-1">
            {sessionChars.length === 0 && !showNewChar && (
              <p className="text-muted-foreground text-sm text-center py-6">Nenhum personagem criado nesta sessão ainda</p>
            )}
            {sessionChars.map((char) => (
              <div key={char.id} className="p-3 rounded-lg border border-border bg-background/50 space-y-2" data-testid={`card-char-${char.id}`}>
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0" style={{ background: char.pinColor ?? "#2563eb" }}>
                    {char.name.charAt(0)}
                  </div>
                  <div>
                    <p className="font-semibold text-foreground text-sm">{char.name}</p>
                    <p className="text-muted-foreground text-xs">{char.playerName}</p>
                  </div>
                </div>
                <div className="flex gap-2 items-center">
                  <Input
                    type="password" inputMode="numeric" maxLength={6}
                    placeholder="Senha (6 dígitos)"
                    value={charPins[char.id] ?? ""}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                      setCharPins((p) => ({ ...p, [char.id]: v }));
                      setPinErrors((p) => ({ ...p, [char.id]: "" }));
                    }}
                    className="bg-background border-input text-foreground font-code tracking-widest text-center flex-1"
                    data-testid={`input-pin-${char.id}`}
                  />
                  <Button size="sm" className="bg-primary text-primary-foreground whitespace-nowrap shrink-0" onClick={() => handleSelectChar(char)} data-testid={`button-select-${char.id}`}>
                    Entrar
                  </Button>
                </div>
                {pinErrors[char.id] && <p className="text-destructive text-xs">{pinErrors[char.id]}</p>}
              </div>
            ))}
          </div>

          <div className="border-t border-border pt-3 mt-2">
            {!showNewChar ? (
              <Button variant="outline" className="w-full border-primary/40 text-primary hover:bg-primary/10 font-rpg" onClick={() => { setShowNewChar(true); newCharForm.reset(); }} data-testid="button-new-character">
                + Criar Novo Personagem
              </Button>
            ) : (
              <form onSubmit={newCharForm.handleSubmit(handleCreateChar)} className="space-y-3">
                <p className="font-rpg text-sm text-primary">Novo Personagem</p>
                <div>
                  <Label className="text-foreground text-xs">Nome do Personagem</Label>
                  <Input {...newCharForm.register("name")} placeholder="Aang, o Avatar" className="mt-1 bg-background border-input text-foreground" data-testid="input-char-name" />
                  {newCharForm.formState.errors.name && <p className="text-destructive text-xs mt-1">{newCharForm.formState.errors.name.message}</p>}
                </div>
                <div>
                  <Label className="text-foreground text-xs">Senha do Personagem <span className="text-muted-foreground">(6 dígitos — guarde bem!)</span></Label>
                  <Input
                    inputMode="numeric" maxLength={6}
                    placeholder="······"
                    className="mt-1 bg-background border-input text-foreground font-code tracking-widest text-center"
                    value={newCharForm.watch("token")}
                    onChange={(e) => {
                      const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                      newCharForm.setValue("token", v, { shouldValidate: true });
                    }}
                    data-testid="input-char-token"
                  />
                  {newCharForm.formState.errors.token && <p className="text-destructive text-xs mt-1">{newCharForm.formState.errors.token.message}</p>}
                </div>
                <div>
                  <Label className="text-foreground text-xs">Cor do Pin</Label>
                  <div className="flex gap-2 flex-wrap mt-1">
                    {PIN_COLORS.map((c) => (
                      <button key={c.value} type="button" title={c.label}
                        className={`w-7 h-7 rounded-full border-2 transition-all ${newCharForm.watch("pinColor") === c.value ? "border-primary scale-110" : "border-transparent"}`}
                        style={{ background: c.value }}
                        onClick={() => newCharForm.setValue("pinColor", c.value)}
                        data-testid={`btn-color-${c.label}`}
                      />
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" className="flex-1 border-border text-muted-foreground" onClick={() => setShowNewChar(false)}>Cancelar</Button>
                  <Button type="submit" className="flex-1 bg-primary text-primary-foreground font-rpg" disabled={createCharMut.isPending} data-testid="button-submit-char">
                    {createCharMut.isPending ? "Criando..." : "Criar"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
