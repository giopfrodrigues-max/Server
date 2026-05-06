# Sistema de RPG Online

Plataforma web completa para gestão de sessões de RPG de mesa, em português do Brasil.

## Requisitos

- Node.js 20+
- pnpm 9+
- PostgreSQL

## Instalação

```bash
# Instalar dependências
pnpm install

# Configurar variáveis de ambiente
cp .env.example .env
# Edite o .env com sua DATABASE_URL do PostgreSQL

# Criar as tabelas no banco de dados
pnpm --filter @workspace/db run push

# Rodar em desenvolvimento (dois terminais)
pnpm --filter @workspace/api-server run dev   # Backend: porta 8080
pnpm --filter @workspace/rpg-app run dev      # Frontend: porta 3000
```

## Variáveis de Ambiente

Crie um arquivo `.env` na raiz com:

```
DATABASE_URL=postgresql://usuario:senha@localhost:5432/rpg_db
SESSION_SECRET=qualquer_string_secreta_longa
```

## Funcionalidades

- Mestre cria campanha com código de 8 caracteres (ex: A3K9MZ2B) e senha opcional
- Jogadores entram com o código + criam personagem com senha de 6 dígitos
- Mestre vê todas as fichas; jogadores veem apenas a própria
- Gerenciamento de PNJs com barras de HP editáveis
- Mapa interativo com pins arrastáveis (personagens e PNJs)
- Geração de imagens via Pollinations.ai (gratuito, sem chave de API)
- Rolador de dados com física animada (d4 a d1000)
- Sincronização em tempo real via WebSocket
- Exportar ficha como PDF (via impressão do navegador)
- Reentrada do mestre na mesma sessão via localStorage

## Tecnologias

- **Frontend**: React + Vite + TailwindCSS + shadcn/ui + Wouter
- **Backend**: Express 5 + WebSocket (ws)
- **Banco de dados**: PostgreSQL + Drizzle ORM
- **API**: OpenAPI spec + Orval codegen (hooks React Query gerados automaticamente)
- **Imagens**: Pollinations.ai (grátis, sem API key)
