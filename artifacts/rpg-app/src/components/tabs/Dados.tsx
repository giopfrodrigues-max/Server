import { useState, useEffect, useRef, useCallback } from "react";
import type { SessionData } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/* ─── CSS keyframes (injected once) ─────────────────────────────────── */
const STYLE = `
@keyframes die-idle-float {
  0%,100% { transform: rotateX(12deg) rotateY(-8deg) rotateZ(2deg); }
  50%      { transform: rotateX(16deg) rotateY(8deg)  rotateZ(-2deg); }
}
@keyframes die-shake {
  0%   { transform: rotateX(20deg)  rotateY(-15deg); }
  12%  { transform: rotateX(-25deg) rotateY(22deg)  rotateZ(15deg); }
  25%  { transform: rotateX(30deg)  rotateY(-30deg) rotateZ(-10deg); }
  37%  { transform: rotateX(-15deg) rotateY(40deg)  rotateZ(20deg); }
  50%  { transform: rotateX(40deg)  rotateY(-20deg) rotateZ(-15deg); }
  62%  { transform: rotateX(-30deg) rotateY(15deg)  rotateZ(10deg); }
  75%  { transform: rotateX(20deg)  rotateY(-35deg) rotateZ(-5deg); }
  87%  { transform: rotateX(-10deg) rotateY(25deg)  rotateZ(8deg); }
  100% { transform: rotateX(720deg) rotateY(1080deg) rotateZ(0deg); }
}
@keyframes result-bounce {
  0%   { transform: scale(0.4) rotateZ(-8deg); opacity: 0; }
  55%  { transform: scale(1.12) rotateZ(3deg); opacity: 1; }
  75%  { transform: scale(0.94) rotateZ(-1deg); }
  90%  { transform: scale(1.04) rotateZ(0deg); }
  100% { transform: scale(1) rotateZ(0deg); opacity: 1; }
}
@keyframes total-pop {
  0%   { transform: scale(0.5) translateY(10px); opacity: 0; }
  60%  { transform: scale(1.15) translateY(-4px); opacity: 1; }
  100% { transform: scale(1) translateY(0); opacity: 1; }
}
`;

function injectStyle() {
  if (document.getElementById("dice-styles")) return;
  const el = document.createElement("style");
  el.id = "dice-styles";
  el.textContent = STYLE;
  document.head.appendChild(el);
}

/* ─── Pip layout for d6 ─────────────────────────────────────────────── */
const PIP_LAYOUT: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 22], [72, 22], [28, 50], [72, 50], [28, 78], [72, 78]],
};

function DieFace({ n }: { n: number }) {
  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      {(PIP_LAYOUT[n] ?? []).map(([x, y], i) => (
        <div key={i} style={{
          position: "absolute", borderRadius: "50%",
          width: 10, height: 10,
          background: "hsl(43,80%,60%)",
          boxShadow: "0 1px 3px rgba(0,0,0,0.5)",
          left: `${x}%`, top: `${y}%`,
          transform: "translate(-50%,-50%)",
        }} />
      ))}
    </div>
  );
}

/* ─── face → container rotation map ─────────────────────────────────── */
// Standard die: 1-top,2-front,3-right,4-left,5-back,6-bottom
// To show face N, the container needs these delta rotations:
const FACE_DELTA: Record<number, [number, number]> = {
  1: [-90, 0],
  2: [0, 0],
  3: [0, -90],
  4: [0, 90],
  5: [0, 180],
  6: [90, 0],
};

function facePos(f: number, half: number): string {
  // position each face of the cube in 3D space
  switch (f) {
    case 1: return `rotateX(90deg)  translateZ(${half}px)`;  // top
    case 6: return `rotateX(-90deg) translateZ(${half}px)`;  // bottom
    case 2: return `translateZ(${half}px)`;                   // front
    case 5: return `rotateY(180deg) translateZ(${half}px)`;  // back
    case 3: return `rotateY(90deg)  translateZ(${half}px)`;  // right
    case 4: return `rotateY(-90deg) translateZ(${half}px)`;  // left
    default: return "";
  }
}

/* landing: ensure we add at least 3+4 full rotations and land on face */
function computeLanding(face: number, curX: number, curY: number): [number, number] {
  const [dx, dy] = FACE_DELTA[face] ?? [0, 0];
  // target modular angle for each axis
  const tXmod = ((dx % 360) + 360) % 360;
  const tYmod = ((dy % 360) + 360) % 360;
  const cXmod = ((curX % 360) + 360) % 360;
  const cYmod = ((curY % 360) + 360) % 360;

  let addX = tXmod - cXmod;
  if (addX < 0) addX += 360;
  let addY = tYmod - cYmod;
  if (addY < 0) addY += 360;

  return [curX + addX + 1080, curY + addY + 1440];
}

/* ─── D6 CSS 3D Cube ─────────────────────────────────────────────────── */
interface D6Props { result: number | null; rolling: boolean; dieIdx: number }

function D6Cube({ result, rolling, dieIdx }: D6Props) {
  const SIZE = 72;
  const HALF = SIZE / 2;
  const cubeRef = useRef<HTMLDivElement>(null);
  const cumRef = useRef<[number, number]>([15, -15]);
  const prevRolling = useRef(false);

  useEffect(() => {
    const el = cubeRef.current;
    if (!el) return;

    if (rolling && !prevRolling.current) {
      // start spin: use CSS animation
      el.style.transition = "none";
      el.style.animation = `die-shake 0.9s cubic-bezier(0.2,0.6,0.3,1) forwards`;
      el.style.animationDelay = `${dieIdx * 60}ms`;
    }

    if (!rolling && prevRolling.current && result !== null) {
      // stop spin, land on correct face
      el.style.animation = "none";

      const [newX, newY] = computeLanding(result, cumRef.current[0], cumRef.current[1]);
      cumRef.current = [newX, newY];

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!cubeRef.current) return;
          cubeRef.current.style.transition = "transform 0.7s cubic-bezier(0.15,0.8,0.3,1.1)";
          cubeRef.current.style.transform = `rotateX(${newX}deg) rotateY(${newY}deg)`;
        });
      });
    }

    prevRolling.current = rolling;
  }, [rolling, result, dieIdx]);

  // idle float when no result yet
  const idleStyle: React.CSSProperties = result === null && !rolling
    ? { animation: "die-idle-float 4s ease-in-out infinite" }
    : {};

  return (
    <div style={{ perspective: 280, width: SIZE, height: SIZE, margin: "0 auto" }}>
      <div
        ref={cubeRef}
        style={{
          width: SIZE, height: SIZE,
          position: "relative",
          transformStyle: "preserve-3d",
          transform: `rotateX(${cumRef.current[0]}deg) rotateY(${cumRef.current[1]}deg)`,
          ...idleStyle,
        }}
      >
        {([1, 2, 3, 4, 5, 6] as const).map((f) => (
          <div key={f} style={{
            position: "absolute", width: SIZE, height: SIZE,
            backfaceVisibility: "hidden",
            background: f === result && !rolling
              ? "hsl(222,30%,22%)"
              : "hsl(222,28%,14%)",
            border: f === result && !rolling
              ? "2px solid hsl(43,78%,56%)"
              : "2px solid hsl(222,25%,32%)",
            borderRadius: 8,
            boxShadow: "inset 0 0 8px rgba(0,0,0,0.6)",
            transform: facePos(f, HALF),
          }}>
            <DieFace n={f} />
          </div>
        ))}
      </div>
    </div>
  );
}

/* ─── Polygon die (d4, d8, d10, d12, d20, d100) ─────────────────────── */
const DIE_SVG: Record<number | string, { path: string; vb: string; label: string; color: string }> = {
  4:   { path: "M50 5 L95 88 L5 88 Z",          vb:"0 0 100 95",  label:"d4",  color:"hsl(150,50%,28%)" },
  8:   { path: "M50 2 L98 50 L50 98 L2 50 Z",    vb:"0 0 100 100", label:"d8",  color:"hsl(220,55%,32%)" },
  10:  { path: "M50 5 L95 30 L80 90 L20 90 L5 30 Z", vb:"0 0 100 100", label:"d10", color:"hsl(260,45%,30%)" },
  12:  { path: "M50 3 L90 28 L95 72 L60 97 L40 97 L5 72 L10 28 Z", vb:"0 0 100 100", label:"d12", color:"hsl(300,40%,28%)" },
  20:  { path: "M50 3 L97 75 L3 75 Z",            vb:"0 0 100 82",  label:"d20", color:"hsl(0,55%,28%)" },
  100: { path: "M50 3 L97 27 L97 73 L50 97 L3 73 L3 27 Z", vb:"0 0 100 100", label:"d%", color:"hsl(40,55%,28%)" },
};

interface PolyDieProps { sides: number; result: number | null; rolling: boolean; dieIdx: number }

function PolygonDie({ sides, result, rolling, dieIdx }: PolyDieProps) {
  const cfg = DIE_SVG[sides] ?? DIE_SVG[20];
  const SIZE = 80;

  return (
    <div style={{ width: SIZE, height: SIZE, position: "relative", margin: "0 auto" }}>
      <div style={{
        width: "100%", height: "100%",
        animation: rolling
          ? `die-shake 0.9s cubic-bezier(0.2,0.6,0.3,1) forwards`
          : result !== null ? "none" : "die-idle-float 4s ease-in-out infinite",
        animationDelay: rolling ? `${dieIdx * 60}ms` : "0ms",
        perspective: 300,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <svg viewBox={cfg.vb} width={SIZE} height={SIZE} style={{ position: "absolute", inset: 0 }}>
          <defs>
            <filter id={`shadow-${sides}`}>
              <feDropShadow dx="0" dy="4" stdDeviation="4" floodOpacity="0.4" />
            </filter>
          </defs>
          <polygon
            points={cfg.path.replace(/[MLZ]/g, "").trim().replace(/\s+/g, " ").split(" ").join(",")}
            fill={cfg.color}
            stroke={result !== null && !rolling ? "hsl(43,78%,56%)" : "hsl(222,25%,40%)"}
            strokeWidth="2"
            filter={`url(#shadow-${sides})`}
            style={{
              transition: "fill 0.3s, stroke 0.3s",
              fill: result !== null && !rolling ? "hsl(222,30%,22%)" : cfg.color,
            }}
          />
        </svg>

        {/* Number overlay */}
        <div style={{
          position: "absolute", inset: 0,
          display: "flex", alignItems: "center", justifyContent: "center",
          paddingTop: sides === 4 ? 16 : 0,
        }}>
          {!rolling && result !== null ? (
            <span style={{
              fontFamily: "var(--font-code, monospace)",
              fontSize: result > 99 ? 13 : result > 9 ? 18 : 24,
              fontWeight: 700,
              color: "hsl(43,80%,62%)",
              animation: "result-bounce 0.5s ease-out both",
              textShadow: "0 2px 6px rgba(0,0,0,0.7)",
            }}>
              {result}
            </span>
          ) : (
            <span style={{
              fontFamily: "var(--font-code, monospace)",
              fontSize: 20,
              color: "hsl(222,25%,50%)",
            }}>
              {rolling ? "?" : "—"}
            </span>
          )}
        </div>
      </div>

      {/* Label */}
      <div style={{
        position: "absolute", bottom: -18, left: 0, right: 0,
        textAlign: "center",
        fontSize: 10,
        color: "hsl(222,20%,55%)",
        fontFamily: "var(--font-code, monospace)",
      }}>
        {cfg.label}
      </div>
    </div>
  );
}

/* ─── Slot machine for d1000 ─────────────────────────────────────────── */
function SlotMachine({ value, rolling }: { value: number | null; rolling: boolean }) {
  const d = (v: number | null, div: number, mod: number) =>
    v != null ? Math.floor(v / div) % mod : null;

  function Slot({ digit, label }: { digit: number | null; label: string }) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
        <span style={{ fontSize: 10, color: "hsl(222,20%,55%)" }}>{label}</span>
        <div style={{
          width: 48, height: 56,
          background: "hsl(222,28%,14%)", border: "2px solid hsl(222,25%,32%)",
          borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center",
          boxShadow: "inset 0 0 10px rgba(0,0,0,0.5)",
        }}>
          <span style={{
            fontFamily: "var(--font-code, monospace)", fontSize: 26, fontWeight: 700,
            color: "hsl(43,80%,62%)",
            animation: !rolling && digit !== null ? "result-bounce 0.5s ease-out both" : undefined,
          }}>
            {rolling ? "?" : digit ?? "—"}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", gap: 8, alignItems: "flex-end", justifyContent: "center" }}>
      <Slot digit={d(value, 100, 10)} label="Centenas" />
      <Slot digit={d(value, 10, 10)} label="Dezenas" />
      <Slot digit={d(value, 1, 10)} label="Unidades" />
    </div>
  );
}

/* ─── Helpers ─────────────────────────────────────────────────────────── */
function rollN(sides: number) { return Math.floor(Math.random() * sides) + 1; }

const DICE_TYPES = [4, 6, 8, 10, 12, 20, 100] as const;
type DiceType = (typeof DICE_TYPES)[number] | "custom";

/* ─── Main Component ──────────────────────────────────────────────────── */
interface DiceHistoryItem {
  roller: string; dice: string; results: number[]; total: number; timestamp: Date;
}

interface Props {
  session: SessionData;
  onRoll: (evt: { roller: string; dice: string; results: number[]; total: number }) => void;
  history: DiceHistoryItem[];
}

export default function Dados({ session, onRoll, history }: Props) {
  useEffect(() => { injectStyle(); }, []);

  const [quantity, setQuantity] = useState(1);
  const [diceType, setDiceType] = useState<DiceType>(20);
  const [customSides, setCustomSides] = useState(1000);
  const [modifier, setModifier] = useState(0);
  const [useHighest, setUseHighest] = useState(false);
  const [useLowest, setUseLowest] = useState(false);

  const [rolling, setRolling] = useState(false);
  const [results, setResults] = useState<number[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [total, setTotal] = useState<number | null>(null);

  const effectiveSides = diceType === "custom" ? customSides : diceType;
  const is1000 = effectiveSides === 1000 && quantity === 1;

  const handleRoll = useCallback(() => {
    if (rolling) return;
    setRolling(true);
    setResults([]);
    setSelectedIdx(null);
    setTotal(null);

    // Compute results immediately but reveal after animation
    const rolled = Array.from({ length: quantity }, () => rollN(effectiveSides));

    setTimeout(() => {
      let finalTotal: number;
      let finalIdx: number | null = null;

      if (useHighest) {
        const idx = rolled.indexOf(Math.max(...rolled));
        finalTotal = rolled[idx] + modifier;
        finalIdx = idx;
      } else if (useLowest) {
        const idx = rolled.indexOf(Math.min(...rolled));
        finalTotal = rolled[idx] + modifier;
        finalIdx = idx;
      } else {
        finalTotal = rolled.reduce((a, b) => a + b, 0) + modifier;
      }

      setResults(rolled);
      setSelectedIdx(finalIdx);
      setTotal(finalTotal);
      setRolling(false);

      const diceName = `${quantity}d${effectiveSides}${modifier !== 0 ? (modifier > 0 ? `+${modifier}` : `${modifier}`) : ""}`;
      const rollerName = session.role === "master" ? "Mestre" : (session.characterName ?? session.playerName ?? "Jogador");
      onRoll({ roller: rollerName, dice: diceName, results: rolled, total: finalTotal });
    }, 950);
  }, [rolling, quantity, effectiveSides, modifier, useHighest, useLowest, session, onRoll]);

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
              <button key={q} onClick={() => setQuantity(q)}
                className={`w-10 h-10 rounded border text-sm font-code transition-colors ${quantity === q ? "bg-primary text-primary-foreground border-primary" : "border-border text-foreground hover:border-primary/50"}`}
                data-testid={`button-qty-${q}`}
              >{q}</button>
            ))}
            <Input type="number" min={1} max={20} value={quantity}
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
              <button key={d} onClick={() => setDiceType(d)}
                className={`px-3 h-10 rounded border text-sm font-code transition-colors ${diceType === d ? "bg-primary text-primary-foreground border-primary" : "border-border text-foreground hover:border-primary/50"}`}
                data-testid={`button-dice-${d}`}
              >d{d}</button>
            ))}
            <button onClick={() => setDiceType("custom")}
              className={`px-3 h-10 rounded border text-sm font-rpg transition-colors ${diceType === "custom" ? "bg-primary text-primary-foreground border-primary" : "border-border text-foreground hover:border-primary/50"}`}
              data-testid="button-dice-custom"
            >Custom</button>
          </div>
          {diceType === "custom" && (
            <div className="mt-2 flex items-center gap-2">
              <span className="text-muted-foreground text-sm">d</span>
              <Input type="number" min={2} value={customSides}
                onChange={(e) => setCustomSides(Math.max(2, Number(e.target.value)))}
                className="w-24 bg-background border-input font-code"
                data-testid="input-custom-sides"
              />
            </div>
          )}
        </div>

        {/* Options */}
        <div className="flex flex-wrap gap-4">
          {[
            { label: "Maior resultado", val: useHighest, set: (v: boolean) => { setUseHighest(v); if (v) setUseLowest(false); } },
            { label: "Menor resultado", val: useLowest,  set: (v: boolean) => { setUseLowest(v);  if (v) setUseHighest(false); } },
          ].map((opt) => (
            <label key={opt.label} className="flex items-center gap-2 cursor-pointer select-none">
              <input type="checkbox" checked={opt.val}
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
          onClick={handleRoll} disabled={rolling}
          data-testid="button-roll"
        >
          {rolling ? "Rolando..." : "⚄ Rolar"}
        </Button>
      </div>

      {/* 3D Dice result area */}
      {(rolling || results.length > 0) && (
        <div className="bg-card border border-primary/30 rounded-lg p-6 rpg-glow">
          {is1000 ? (
            <SlotMachine value={results[0] ?? null} rolling={rolling} />
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 24, justifyContent: "center", alignItems: "flex-end", marginBottom: 24, paddingBottom: 24 }}>
              {rolling
                ? Array.from({ length: quantity }).map((_, i) =>
                    effectiveSides === 6
                      ? <D6Cube key={i} result={null} rolling dieIdx={i} />
                      : <PolygonDie key={i} sides={effectiveSides} result={null} rolling dieIdx={i} />
                  )
                : results.map((r, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        if (!useHighest && !useLowest && quantity > 1) {
                          setSelectedIdx(i);
                          setTotal(r + modifier);
                        }
                      }}
                      style={{
                        background: "none", border: "none", cursor: quantity > 1 ? "pointer" : "default",
                        transform: selectedIdx === i ? "scale(1.15)" : "scale(1)",
                        transition: "transform 0.2s",
                        outline: selectedIdx === i ? "2px solid hsl(43,78%,56%)" : "none",
                        borderRadius: 10,
                        padding: 4,
                      }}
                      data-testid={`result-die-${i}`}
                    >
                      {effectiveSides === 6
                        ? <D6Cube result={r} rolling={false} dieIdx={i} />
                        : <PolygonDie sides={effectiveSides} result={r} rolling={false} dieIdx={i} />
                      }
                    </button>
                  ))
              }
            </div>
          )}

          {total !== null && !rolling && (
            <div className="text-center mt-2">
              <p className="text-muted-foreground text-xs uppercase tracking-widest mb-1">
                {useHighest ? "Maior resultado" : useLowest ? "Menor resultado" : "Total"}
                {modifier !== 0 && ` (${modifier > 0 ? "+" : ""}${modifier})`}
              </p>
              <p className="font-rpg text-5xl text-primary font-bold"
                style={{ animation: "total-pop 0.5s cubic-bezier(0.2,0.8,0.3,1.1) both" }}
              >
                {total}
              </p>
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
