# Octobooks v2: contexto para o Claude Code

Biblioteca pessoal e diário de leitura para poucas pessoas, rodando no servidor de casa (Docker + Tailscale).

## Stack
- `server/`: PocketBase 0.40 (JSVM). Esquema em `pb_migrations/` e rotas em `pb_hooks/octo.pb.js`. A lógica de catálogo fica em `pb_hooks/lib/catalog.js` e precisa ser carregada com `require()` dentro de cada handler.
- `web/`: React 19, Vite 8, TypeScript, Tailwind 4, react-router 7, TanStack Query 5 e PocketBase SDK.
  - `src/lib/data.ts`: todos os hooks de dados.
  - `src/lib/pb.ts`: tipos e cliente.
  - `src/components/ui.tsx`: componentes base (Button, Sheet, Section, Toast…).
  - `src/pages/`: uma página por rota.
- `tools/`: importador do Open Library e mock do Google Books e do Hardcover.

## Comandos
- Checar tipos e build: `cd web && npx tsc --noEmit && npx vite build`
- Interface com recarga instantânea: `cd web && npm run dev` (o proxy de /api aponta para o TESTE na porta 8091, nunca para a produção)
- Ambiente de teste com cópia dos dados reais: `./scripts/teste.sh`
- Publicar: `./scripts/publicar.sh` (só a partir do main limpo; faz backup antes)

## Regras
- Nunca mexer em `data/` (produção) nem rodar `docker compose up` sem `-f docker-compose.staging.yml`. Quem publica é o Renan.
- Mudança de esquema = nova migration em `server/pb_migrations/` com timestamp maior. Nunca editar migrations antigas.
- Toda feature termina com `tsc` e build passando.
- Textos da interface em português do Brasil, em frases normais: sem CAIXA ALTA em rótulos, sem "·" como separador e sem "→" em botões.
- Design: tokens em `web/src/index.css`. Literata para títulos de livros, diário e citações; Onest para a interface. Navegação em 4 abas: Início, Estante, Buscar e Meu ano.
- Ler só os arquivos necessários para a tarefa, sem varrer o projeto inteiro.

## Princípios de produto (não negociáveis)
- O app aproxima a pessoa da leitura: nada de velocidade de leitura, cronômetro, ranking ou comparação entre pessoas.
- A nota é privada. O perfil público nunca mostra nota, notas pessoais nem preço.
- Stories e imagens compartilháveis mostram só dados do livro: capa, título, série, autor, editora e páginas.
- Metas, calendário e diário são controles internos.

## Backlog
Ver `ROADMAP.md`.
