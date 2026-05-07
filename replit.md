# Sistema de RPG Online

Plataforma web de gestão de sessões de RPG de mesa temática de Avatar: A Lenda de Aang, com fichas de personagem, mapa interativo, PNJs e rolagem de dados 3D.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — API (porta via $PORT)
- `pnpm --filter @workspace/rpg-app run dev` — Frontend Vite (porta via $PORT)
- `pnpm run typecheck` — typecheck completo em todos os pacotes
- `pnpm run build` — build completo
- `pnpm --filter @workspace/api-spec run codegen` — regenera hooks React Query e schemas Zod a partir da spec OpenAPI
- `pnpm --filter @workspace/db run push` — aplica mudanças de schema no DB (dev)
- Env obrigatória: `DATABASE_URL` — string de conexão Postgres

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React 19, Vite, Tailwind CSS v4, shadcn/ui, Wouter (roteamento), React Query
- API: Express 5, WebSocket (ws)
- DB: PostgreSQL + Drizzle ORM
- Validação: Zod (`zod/v4`), `drizzle-zod`
- Codegen: Orval (a partir da spec OpenAPI)
- Fontes: Cinzel (`font-rpg`), JetBrains Mono (`font-code`)

## Where things live

- `artifacts/rpg-app/src/pages/` — Home.tsx (login/join), Sessao.tsx (shell da sessão)
- `artifacts/rpg-app/src/components/tabs/` — MinhaFicha, TodosPersonagens, Npcs, Mapa, Dados
- `artifacts/rpg-app/src/components/ui/parchment-card.tsx` — tema pergaminho + SVGs das nações Avatar
- `artifacts/rpg-app/src/hooks/useWebSocket.ts` — WebSocket com callbacks onConnect/onDisconnect
- `artifacts/rpg-app/src/lib/session.ts` — SessionData (role, token, ids)
- `artifacts/api-server/src/routes/` — sessions, characters, npcs, map, image, ws
- `lib/db/` — schema Drizzle (source of truth para schema do banco)
- `lib/api-spec/` — spec OpenAPI (source of truth para contrato da API)

## Architecture decisions

- **Contract-first API**: spec OpenAPI em `lib/api-spec` → Orval gera hooks React Query e schemas Zod; nunca editar os gerados diretamente
- **Token = PIN de 6 dígitos**: o token do jogador é o PIN numérico criado no formulário, armazenado como `character.playerToken`; `charPinRef.current` é usado no `onSuccess` para evitar stale closure
- **Mestre via token longo**: o `masterToken` gerado na criação é a única credencial do mestre; validado pelo endpoint `/api/sessions/:id/characters` (403 = token inválido)
- **Imagens via proxy**: `/api/generate-image` busca bytes da Pollinations.ai e retorna base64 data URL, evitando CORS em `<img>` tags
- **WebSocket com reconexão**: `useWebSocket` usa refs para callbacks, reconecta automaticamente a cada 3s em caso de queda

## Product

- Criar e entrar em campanhas (código de 8 chars + senha opcional)
- Login como Mestre (token longo) ou Jogador (nome + PIN de 6 dígitos por personagem)
- Fichas de personagem com tema pergaminho e símbolos SVG das nações Avatar
- Painel de PNJs com HP dinâmico, atributos aleatórios e geração de imagem por IA
- Mapa interativo com pins arrastáveis para personagens e PNJs
- Rolagem de dados 3D: cubo CSS 3D com pips para d6, formas SVG para d4/d8/d10/d12/d20/d%
- Atualizações em tempo real via WebSocket

## User preferences

- Tema Avatar: A Lenda de Aang (não os alienígenas azuis)
- Quatro nações: Ar, Água, Fogo, Terra + tipos de sub-dobramento
- Tema pergaminho APENAS dentro dos painéis de ficha (ParchmentCard)
- Interface em Português do Brasil

## Gotchas

- Nunca usar `console.log` no servidor — usar `req.log` (logger do pino)
- Após mudar `lib/api-spec`, rodar `codegen` antes de qualquer typecheck
- `charPinRef.current` deve ser setado ANTES de chamar `createCharMut.mutate()`, não depois
- `useWebSocket` usa `refs` internos para callbacks para evitar closures stale — não passar funções inline diretamente

## Pointers

- `pnpm-workspace` skill — estrutura do monorepo, TypeScript, codegen
- `artifacts/rpg-app/src/components/ui/parchment-card.tsx` — SVGs das nações Avatar
