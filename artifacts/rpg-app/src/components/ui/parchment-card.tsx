import { cn } from "@/lib/utils";
import type { ReactNode } from "react";

// ─── Símbolos das Quatro Nações — estilo pena/tinta ──────────────────────────

export function NacaoAr({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn("text-current", className)} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="50" cy="50" r="44" strokeWidth="2" />
      <circle cx="50" cy="50" r="26" strokeWidth="1.4" />
      {/* Seta circular no sentido horário */}
      <path d="M50 8 A42 42 0 1 1 20 80" strokeWidth="3" />
      {/* Ponta da seta */}
      <path d="M20 80 L9 72 L22 68 Z" fill="currentColor" strokeWidth="0" />
      {/* Detalhe interno — espiral de ar */}
      <path d="M50 36 Q64 36 64 50 Q64 64 50 64 Q36 64 36 50 Q36 41 44 38" strokeWidth="1.5" />
    </svg>
  );
}

export function NacaoAgua({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn("text-current", className)} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="50" cy="50" r="44" strokeWidth="2" />
      {/* Divisor em onda — estilo yin-yang */}
      <path d="M50 6 Q70 28 50 50 Q30 72 50 94" strokeWidth="2.2" />
      {/* Lua — metade superior */}
      <circle cx="62" cy="27" r="9" strokeWidth="1.5" />
      {/* Sol — metade inferior */}
      <circle cx="38" cy="73" r="9" strokeWidth="1.5" />
      {/* Ondas decorativas */}
      <path d="M14 34 Q22 26 30 34 Q38 42 46 34" strokeWidth="1.1" />
      <path d="M54 66 Q62 58 70 66 Q78 74 86 66" strokeWidth="1.1" />
    </svg>
  );
}

export function NacaoFogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn("text-current", className)} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Coroa de chamas superior */}
      <path d="M28 30 L36 12 L44 28" strokeWidth="1.6" />
      <path d="M50 30 L50 10" strokeWidth="1.6" />
      <path d="M72 30 L64 12 L56 28" strokeWidth="1.6" />
      {/* Corpo principal da chama */}
      <path d="M50 90 L27 68 Q16 52 27 37 Q34 26 50 22 Q44 37 52 48 Q57 36 68 24 Q82 38 80 54 Q80 70 70 72 Z" strokeWidth="2" />
      {/* Chama interna */}
      <path d="M50 77 L38 60 Q32 50 42 42 Q44 53 50 59 Q56 53 58 42 Q68 50 62 60 Z" strokeWidth="1.5" />
    </svg>
  );
}

export function NacaoTerra({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={cn("text-current", className)} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
      {/* Diamante externo */}
      <rect x="7" y="7" width="86" height="86" rx="3" strokeWidth="2" transform="rotate(45, 50, 50)" />
      {/* Quadrado interno */}
      <rect x="26" y="26" width="48" height="48" rx="2" strokeWidth="1.8" />
      {/* Cristal central */}
      <path d="M50 38 L58 50 L50 62 L42 50 Z" strokeWidth="1.5" fill="currentColor" fillOpacity="0.22" />
      {/* Linhas nos cantos */}
      <line x1="26" y1="26" x2="34" y2="34" strokeWidth="1.2" />
      <line x1="74" y1="26" x2="66" y2="34" strokeWidth="1.2" />
      <line x1="26" y1="74" x2="34" y2="66" strokeWidth="1.2" />
      <line x1="74" y1="74" x2="66" y2="66" strokeWidth="1.2" />
    </svg>
  );
}

// ─── Ornamento de canto — traço de pena ──────────────────────────────────────

function OrnamentoCanto({ graus = 0 }: { graus?: number }) {
  return (
    <svg
      viewBox="0 0 44 44"
      width="44"
      height="44"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      className="absolute text-amber-900/35 pointer-events-none"
      style={{ transform: `rotate(${graus}deg)` }}
    >
      <path d="M3 24 Q3 3 24 3" strokeWidth="1.6" />
      <path d="M3 32 Q3 3 32 3" strokeWidth="0.9" opacity="0.55" />
      <circle cx="3.5" cy="3.5" r="2.2" fill="currentColor" strokeWidth="0" />
      <path d="M9 3 L11.5 7.5 L14 3" strokeWidth="1.1" />
      <path d="M3 9 L7.5 11.5 L3 14" strokeWidth="1.1" />
    </svg>
  );
}

// ─── Divisória de pergaminho ──────────────────────────────────────────────────

export function DivisoriaRolar({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 260 18"
      width="100%"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      className={cn("text-amber-900/45", className)}
    >
      <line x1="0" y1="9" x2="110" y2="9" strokeWidth="0.85" />
      <line x1="26" y1="4.5" x2="26" y2="13.5" strokeWidth="1.3" />
      <line x1="52" y1="5.5" x2="52" y2="12.5" strokeWidth="1" />
      <line x1="78" y1="6" x2="78" y2="12" strokeWidth="0.8" />
      {/* Diamante central */}
      <path d="M130 3 L139 9 L130 15 L121 9 Z" strokeWidth="1.2" fill="currentColor" fillOpacity="0.22" />
      <circle cx="130" cy="9" r="2.8" fill="currentColor" strokeWidth="0" />
      <line x1="150" y1="9" x2="260" y2="9" strokeWidth="0.85" />
      <line x1="182" y1="6" x2="182" y2="12" strokeWidth="0.8" />
      <line x1="208" y1="5.5" x2="208" y2="12.5" strokeWidth="1" />
      <line x1="234" y1="4.5" x2="234" y2="13.5" strokeWidth="1.3" />
    </svg>
  );
}

// ─── ParchmentCard ────────────────────────────────────────────────────────────

type Nacao = "ar" | "agua" | "fogo" | "terra";

const SIMBOLOS: Record<Nacao, typeof NacaoAr> = {
  ar: NacaoAr,
  agua: NacaoAgua,
  fogo: NacaoFogo,
  terra: NacaoTerra,
};

interface ParchmentCardProps {
  children: ReactNode;
  nacao?: Nacao;
  titulo?: string;
  className?: string;
}

export function ParchmentCard({ children, nacao, titulo, className }: ParchmentCardProps) {
  const Simbolo = nacao ? SIMBOLOS[nacao] : null;

  return (
    <div className={cn("parchment-card relative overflow-hidden rounded-lg", className)}>
      {/* Cantos decorativos */}
      <div className="absolute top-0 left-0"><OrnamentoCanto graus={0} /></div>
      <div className="absolute top-0 right-0"><OrnamentoCanto graus={90} /></div>
      <div className="absolute bottom-0 left-0"><OrnamentoCanto graus={270} /></div>
      <div className="absolute bottom-0 right-0"><OrnamentoCanto graus={180} /></div>

      {/* Marca d'água da Nação */}
      {Simbolo && (
        <div className="absolute bottom-5 right-5 pointer-events-none text-amber-950" style={{ width: 110, height: 110, opacity: 0.07 }}>
          <Simbolo />
        </div>
      )}

      <div className="relative z-10 p-5">
        {titulo && (
          <>
            <p className="parchment-titulo font-rpg text-xs uppercase tracking-widest mb-2">{titulo}</p>
            <DivisoriaRolar className="mb-4" />
          </>
        )}
        {children}
      </div>
    </div>
  );
}
