import { useState, useRef } from "react";
import type { SessionData } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface DiceHistoryItem {
  roller: string;
  dice: string;
  results: number[];
  total: number;
  timestamp: Date;
}

interface Props {
  session: SessionData;
  onRoll: (evt: { roller: string; dice: string; results: number[]; total: number }) => void;
  history: DiceHistoryItem[];
}

const DICE_TYPES = [4, 6, 8, 10, 12, 20, 100] as const;
type DiceType = typeof DICE_TYPES[number] | "custom";

function rollN(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

function DiceFace({ sides, result, rolling }: { sides: number | string; result: number | null; rolling: boolean }) {
  return (
    <div
      className={`w-16 h-16 relative flex items-center justify-center rounded-lg border-2 border-primary/50 bg-card shadow-md ${rolling ? "animate-dice" : result !== null ? "animate-result-pop" : ""}`}
      style={{ perspective: "200px" }}
    >
      <span className="font-code text-xs text-muted-foreground absolute top-1 left-2">d{sides}</span>
      {result !== null && !rolling ? (
        <span className="font-rpg text-2xl text-primary font-bold">{result}</span>
      ) : rolling ? (
        <span className="font-rpg text-2xl text-primary/40">?</span>
      ) : (
        <span className="font-rpg text-2xl text-muted-foreground/40">—</span>
      )}
    </div>
  );
}

// Slot machine for d1000
function SlotMachine({ value, rolling }: { value: number | null; rolling: boolean }) {
  const hundreds = value != null ? Math.floor(value / 100) % 10 : null;
  const tens = value != null ? Math.floor(value / 10) % 10 : null;
  const ones = value != null ? value % 10 : null;

  function Slot({ digit, label }: { digit: number | null; label: string }) {
    return (
      <div className="flex flex-col items-center">
        <span className="text-xs text-muted-foreground mb-1">{label}</span>
        <div className="w-12 h-14 bg-background border border-primary/40 rounded overflow-hidden flex items-center justify-center shadow-inner">
          <span className={`font-code text-2xl font-bold text-primary ${rolling ? "animate-dice" : digit !== null ? "animate-result-pop" : ""}`}>
            {rolling ? "?" : digit ?? "—"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2 items-end justify-center">
      <Slot digit={hundreds} label="Centenas" />
      <Slot digit={tens} label="Dezenas" />
      <Slot digit={ones} label="Unidades" />
    </div>
  );
}

export default function Dados({ session, onRoll, history }: Props) {
  const [quantity, setQuantity] = useState(1);
  const [diceType, setDiceType] = useState<DiceType>(20);
  const [customSides, setCustomSides] = useState(1000);
  const [modifier, setModifier] = useState(0);
  const [useHighest, setUseHighest] = useState(false);
  const [useLowest, setUseLowest] = useState(false);
  const [sumAll, setSumAll] = useState(false);

  const [rolling, setRolling] = useState(false);
  const [results, setResults] = useState<number[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [total, setTotal] = useState<number | null>(null);

  const effectiveSides = diceType === "custom" ? customSides : diceType;

  function handleRoll() {
    if (rolling) return;
    setRolling(true);
    setResults([]);
    setSelectedIdx(null);
    setTotal(null);

    setTimeout(() => {
      const rolled = Array.from({ length: quantity }, () => rollN(effectiveSides));
      let finalResults = rolled;
      let finalTotal: number;

      if (useHighest) {
        const max = Math.max(...rolled);
        finalTotal = max + modifier;
        setSelectedIdx(rolled.indexOf(max));
      } else if (useLowest) {
        const min = Math.min(...rolled);
        finalTotal = min + modifier;
        setSelectedIdx(rolled.indexOf(min));
      } else if (sumAll || quantity === 1) {
        finalTotal = rolled.reduce((a, b) => a + b, 0) + modifier;
        setSelectedIdx(null);
      } else {
        finalTotal = rolled.reduce((a, b) => a + b, 0) + modifier;
        setSelectedIdx(null);
      }

      setResults(finalResults);
      setTotal(finalTotal);
      setRolling(false);

      const diceName = `${quantity}d${effectiveSides}${modifier !== 0 ? (modifier > 0 ? `+${modifier}` : `${modifier}`) : ""}`;
      const rollerName = session.role === "master" ? "Mestre" : (session.characterName ?? session.playerName ?? "Jogador");
      onRoll({ roller: rollerName, dice: diceName, results: finalResults, total: finalTotal });
    }, 700);
  }

  const is1000 = effectiveSides === 1000 && quantity === 1;
  const firstResult = results[0] ?? null;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <h2 className="font-rpg text-primary text-xl">Rolagem de Dados</h2>

      {/* Controls */}
      <div className="bg-card border border-border rounded-lg p-4 space-y-4">
        {/* Quantity */}
        <div>
          <Label className="text-foreground text-sm">Quantidade</Label>
          <div className="flex gap-2 mt-2 flex-wrap">
            {[1, 2, 3, 4, 5, 6, 8, 10].map((q) => (
              <button
                key={q}
                onClick={() => setQuantity(q)}
                className={`w-10 h-10 rounded border text-sm font-code transition-colors ${quantity === q ? "bg-primary text-primary-foreground border-primary" : "border-border text-foreground hover:border-primary/50"}`}
                data-testid={`button-qty-${q}`}
              >
                {q}
              </button>
            ))}
            <Input
              type="number"
              min={1}
              max={20}
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(20, Number(e.target.value))))}
              className="w-16 text-center bg-background border-input font-code h-10"
              data-testid="input-quantity"
            />
          </div>
        </div>

        {/* Dice type */}
        <div>
          <Label className="text-foreground text-sm">Tipo de Dado</Label>
          <div className="flex gap-2 mt-2 flex-wrap">
            {DICE_TYPES.map((d) => (
              <button
                key={d}
                onClick={() => setDiceType(d)}
                className={`px-3 h-10 rounded border text-sm font-code transition-colors ${diceType === d ? "bg-primary text-primary-foreground border-primary" : "border-border text-foreground hover:border-primary/50"}`}
                data-testid={`button-dice-${d}`}
              >
                d{d}
              </button>
            ))}
            <button
              onClick={() => setDiceType("custom")}
              className={`px-3 h-10 rounded border text-sm font-rpg transition-colors ${diceType === "custom" ? "bg-primary text-primary-foreground border-primary" : "border-border text-foreground hover:border-primary/50"}`}
              data-testid="button-dice-custom"
            >
              Custom
            </button>
          </div>
          {diceType === "custom" && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-muted-foreground text-sm">d</span>
              <Input
                type="number"
                min={2}
                value={customSides}
                onChange={(e) => setCustomSides(Math.max(2, Number(e.target.value)))}
                className="w-24 bg-background border-input font-code"
                data-testid="input-custom-sides"
              />
            </div>
          )}
        </div>

        {/* Options */}
        <div className="flex flex-wrap gap-3">
          {[
            { label: "Maior resultado", val: useHighest, set: (v: boolean) => { setUseHighest(v); if (v) { setUseLowest(false); setSumAll(false); } } },
            { label: "Menor resultado", val: useLowest, set: (v: boolean) => { setUseLowest(v); if (v) { setUseHighest(false); setSumAll(false); } } },
            { label: "Somar todos", val: sumAll, set: (v: boolean) => { setSumAll(v); if (v) { setUseHighest(false); setUseLowest(false); } } },
          ].map((opt) => (
            <label key={opt.label} className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={opt.val}
                onChange={(e) => opt.set(e.target.checked)}
                className="accent-primary w-4 h-4"
              />
              <span className="text-sm text-foreground">{opt.label}</span>
            </label>
          ))}
        </div>

        {/* Modifier */}
        <div className="flex items-center gap-3">
          <Label className="text-foreground text-sm whitespace-nowrap">Modificador:</Label>
          <div className="flex items-center gap-1">
            <Button size="sm" variant="outline" className="border-border w-8 h-8 p-0" onClick={() => setModifier((m) => m - 1)}>−</Button>
            <span className={`font-code text-lg w-12 text-center ${modifier > 0 ? "text-green-400" : modifier < 0 ? "text-red-400" : "text-foreground"}`}>
              {modifier > 0 ? `+${modifier}` : modifier}
            </span>
            <Button size="sm" variant="outline" className="border-border w-8 h-8 p-0" onClick={() => setModifier((m) => m + 1)}>+</Button>
            {modifier !== 0 && <Button size="sm" variant="ghost" className="text-xs text-muted-foreground h-8 px-2" onClick={() => setModifier(0)}>Zerar</Button>}
          </div>
        </div>

        {/* Roll button */}
        <Button
          className="w-full h-12 bg-primary text-primary-foreground font-rpg text-lg tracking-wide"
          onClick={handleRoll}
          disabled={rolling}
          data-testid="button-roll"
        >
          {rolling ? "Rolando..." : "Rolar"}
        </Button>
      </div>

      {/* Result */}
      {(rolling || results.length > 0) && (
        <div className="bg-card border border-primary/30 rounded-lg p-6 rpg-glow">
          {is1000 && effectiveSides === 1000 ? (
            <SlotMachine value={results[0] ?? null} rolling={rolling} />
          ) : (
            <div className="flex flex-wrap gap-3 justify-center mb-4">
              {rolling
                ? Array.from({ length: quantity }).map((_, i) => <DiceFace key={i} sides={effectiveSides} result={null} rolling />)
                : results.map((r, i) => (
                  <button
                    key={i}
                    onClick={() => { if (!sumAll && !useHighest && !useLowest && quantity > 1) { setSelectedIdx(i); setTotal(r + modifier); } }}
                    className={`transition-transform ${selectedIdx === i ? "scale-110 ring-2 ring-primary" : ""}`}
                    data-testid={`result-die-${i}`}
                  >
                    <DiceFace sides={effectiveSides} result={r} rolling={false} />
                  </button>
                ))}
            </div>
          )}

          {total !== null && !rolling && (
            <div className="text-center mt-4">
              <p className="text-muted-foreground text-xs uppercase tracking-widest mb-1">
                {useHighest ? "Maior resultado" : useLowest ? "Menor resultado" : "Total"}
                {modifier !== 0 && ` (${modifier > 0 ? "+" : ""}${modifier})`}
              </p>
              <p className="font-rpg text-5xl text-primary font-bold animate-result-pop">{total}</p>
            </div>
          )}
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div className="bg-card border border-border rounded-lg p-4">
          <p className="font-rpg text-xs text-muted-foreground uppercase tracking-wider mb-3">Histórico</p>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {history.map((h, i) => (
              <div key={i} className="flex items-center justify-between text-sm py-1 border-b border-border/50 last:border-0" data-testid={`history-item-${i}`}>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-muted-foreground text-xs shrink-0">{h.timestamp.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</span>
                  <span className="text-foreground truncate">{h.roller}</span>
                  <span className="font-code text-primary text-xs shrink-0">{h.dice}</span>
                  <span className="text-muted-foreground text-xs shrink-0 hidden sm:inline">→ [{h.results.join(", ")}]</span>
                </div>
                <span className="font-rpg text-primary font-bold text-base shrink-0 ml-2">{h.total}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
