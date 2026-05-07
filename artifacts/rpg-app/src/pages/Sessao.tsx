import { useState, useCallback, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { loadSession, clearSession, isMaster, type SessionData } from "@/lib/session";
import { useWebSocket } from "@/hooks/useWebSocket";
import MinhaFicha from "@/components/tabs/MinhaFicha";
import TodosPersonagens from "@/components/tabs/TodosPersonagens";
import Npcs from "@/components/tabs/Npcs";
import Mapa from "@/components/tabs/Mapa";
import Dados from "@/components/tabs/Dados";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type Tab = "ficha" | "personagens" | "npcs" | "mapa" | "dados";

interface DiceHistoryItem {
  roller: string;
  dice: string;
  results: number[];
  total: number;
  timestamp: Date;
}

export default function Sessao() {
  const params = useParams<{ sessionId: string }>();
  const [, setLocation] = useLocation();
  const sessionId = Number(params.sessionId);

  const session: SessionData | null = loadSession();

  const [tab, setTab] = useState<Tab>("ficha");
  const [wsConnected, setWsConnected] = useState(false);
  const [diceHistory, setDiceHistory] = useState<DiceHistoryItem[]>([]);

  useEffect(() => {
    if (session?.sessionName) {
      document.title = session.sessionName;
    }
    return () => {
      document.title = "Sistema de RPG Online";
    };
  }, [session?.sessionName]);

  const onDiceRolled = useCallback((evt: { roller: string; dice: string; results: number[]; total: number }) => {
    setDiceHistory((h) => [{ ...evt, timestamp: new Date() }, ...h].slice(0, 20));
  }, []);

  const onConnect = useCallback(() => setWsConnected(true), []);
  const onDisconnect = useCallback(() => setWsConnected(false), []);

  const { send } = useWebSocket({
    sessionId,
    role: session?.role ?? "player",
    token: session?.token ?? "",
    characterId: session?.characterId,
    onDiceRolled,
    onConnect,
    onDisconnect,
  });

  // Guard: no session or wrong session
  if (!session || session.sessionId !== sessionId) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-4">
        <p className="font-rpg text-primary text-xl">Acesso negado</p>
        <p className="text-muted-foreground text-sm">Você não tem acesso a esta sessão.</p>
        <Button className="bg-primary text-primary-foreground font-rpg" onClick={() => setLocation("/")}>
          Voltar ao Início
        </Button>
      </div>
    );
  }

  const master = isMaster(session);

  const tabs: { key: Tab; label: string; masterOnly?: boolean }[] = [
    { key: "ficha",       label: "Minha Ficha" },
    { key: "personagens", label: "Personagens", masterOnly: true },
    { key: "npcs",        label: "PNJs",        masterOnly: true },
    { key: "mapa",        label: "Mapa" },
    { key: "dados",       label: "Dados" },
  ];

  const visibleTabs = tabs.filter((t) => !t.masterOnly || master);

  function handleLeave() {
    clearSession();
    setLocation("/");
  }

  function handleSendDice(evt: { roller: string; dice: string; results: number[]; total: number }) {
    send({ type: "dice-rolled", sessionId, ...evt });
    setDiceHistory((h) => [{ ...evt, timestamp: new Date() }, ...h].slice(0, 20));
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* ─── Header ─── */}
      <header className="bg-card border-b border-border px-4 py-3 flex items-center justify-between no-print sticky top-0 z-50">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-rpg text-primary font-semibold text-base md:text-lg truncate">
            {session.sessionName}
          </h1>
          <span className="font-code text-xs text-muted-foreground bg-muted px-2 py-0.5 rounded hidden sm:inline">
            {session.sessionCode}
          </span>
          <Badge
            variant="outline"
            className={`text-xs border-none ${master ? "bg-primary/15 text-primary" : "bg-secondary text-secondary-foreground"}`}
          >
            {master ? "Mestre" : "Jogador"}
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`w-2 h-2 rounded-full transition-colors ${wsConnected ? "bg-green-500" : "bg-red-500"}`}
            title={wsConnected ? "Conectado" : "Desconectado — reconectando..."}
            data-testid="status-ws"
          />
          <Button
            size="sm"
            variant="ghost"
            className="text-muted-foreground hover:text-destructive text-xs"
            onClick={handleLeave}
            data-testid="button-leave-session"
          >
            Sair
          </Button>
        </div>
      </header>

      {/* ─── Tabs ─── */}
      <nav className="bg-card border-b border-border px-4 flex gap-1 overflow-x-auto no-print">
        {visibleTabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            data-testid={`tab-${t.key}`}
            className={`px-4 py-2.5 text-sm font-rpg tracking-wide whitespace-nowrap transition-colors border-b-2 ${
              tab === t.key
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* ─── Content ─── */}
      <main className="flex-1 overflow-auto p-4 md:p-6">
        {tab === "ficha" && (
          <MinhaFicha session={session} onSheetUpdate={() => send({ type: "character-updated", sessionId })} />
        )}
        {tab === "personagens" && master && (
          <TodosPersonagens session={session} />
        )}
        {tab === "npcs" && master && (
          <Npcs session={session} onNpcUpdate={() => send({ type: "npc-updated", sessionId })} />
        )}
        {tab === "mapa" && (
          <Mapa session={session} onMapUpdate={() => send({ type: "map-updated", sessionId })} onNpcHpUpdate={() => send({ type: "hp-updated", sessionId })} />
        )}
        {tab === "dados" && (
          <Dados session={session} onRoll={handleSendDice} history={diceHistory} />
        )}
      </main>
    </div>
  );
}
