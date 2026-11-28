# Octobooks v2

Biblioteca pessoal e diário de leitura para um grupo pequeno de pessoas, rodando no seu próprio servidor.

- **Backend:** PocketBase 0.40 (um único binário com banco SQLite, autenticação, arquivos e painel de administração) mais hooks em JavaScript em `server/pb_hooks`.
- **Interface:** React 19, Vite, Tailwind 4 e TanStack Query, em `web/`. O build vai para `server/pb_public` e o próprio PocketBase serve tudo numa porta só.
- **Catálogo:**
  - base local importada dos dumps do Open Library (licença CC0);
  - Google Books sob demanda, priorizando edições brasileiras e mais recentes;
  - Hardcover opcional, para preencher série e volume.

## Como o catálogo funciona

1. A busca procura primeiro no catálogo local (busca de texto completo, sem acento, por título, título original, autor e série). ISBN encontra a edição exata.
2. Com menos de 6 resultados locais, ou quando a busca é por ISBN, o servidor consulta o Google Books.
3. **Prioridade do Google Books:**
   - **Consulta A:** relevância, com `langRestrict=pt` e `country=BR`.
   - **Consulta B:** `orderBy=newest`, mantendo só os resultados que contêm todas as palavras buscadas.
   - **Consulta C:** sem filtro de idioma, apenas se ainda houver poucos resultados.
   - Os resultados são agrupados por obra.
   - Dentro de cada obra, as edições aparecem nesta ordem: ISBN brasileiro (978-85 ou 978-65), depois edições em português, depois as mais novas.
   - As respostas ficam em cache por 14 dias.
4. Quando alguém adiciona um livro, a obra e a edição entram no catálogo compartilhado, com capa baixada e guardada no servidor. O próximo usuário já encontra o livro localmente.
5. Com `HARDCOVER_TOKEN` configurado, o servidor busca série e posição do volume pelo ISBN.

## Subir com Docker (recomendado)

```bash
cp .env.example .env        # edite o código de convite
docker compose up -d --build
```

Acesse `http://IP-DO-SERVIDOR:8090`. Na primeira vez:

1. Crie o superusuário (administrador do banco):
   ```bash
   docker exec -it octobooks /pb/pocketbase superuser create seu@email.com uma-senha-forte --dir=/pb/pb_data
   ```
2. Abra `http://IP-DO-SERVIDOR:8090/_/` e entre com esse superusuário.
3. Cada pessoa cria a própria conta em `/entrar` usando o código de convite do `.env`.
4. **Curador:** quem pode corrigir dados do catálogo (título, capa, série). No painel `/_/`, abra a coleção `users`, edite a pessoa e mude `role` para `curator`. Ninguém consegue se promover sozinho.

### Acesso fora de casa com Tailscale

Não exponha a porta 8090 na internet. Instale o Tailscale no servidor e nos celulares, e acesse pelo nome da máquina, por exemplo `http://renan-b250-hd3:8090`. Para ter HTTPS e instalar o app na tela inicial do celular:

```bash
sudo tailscale serve --bg 8090
```

Isso publica `https://NOME-DA-MAQUINA.SEU-TAILNET.ts.net` apenas dentro da sua rede Tailscale.

## Importar o catálogo do Open Library

O importador lê os dumps oficiais em streaming e grava direto no SQLite. Por padrão ele mantém só edições em português ou com ISBN brasileiro, o que gera algumas centenas de milhares de livros e não dezenas de milhões.

```bash
# 1. Baixe os dumps mais recentes (são grandes: edições ~10 GB, obras ~3 GB, autores ~0,5 GB)
wget https://openlibrary.org/data/ol_dump_editions_latest.txt.gz
wget https://openlibrary.org/data/ol_dump_works_latest.txt.gz
wget https://openlibrary.org/data/ol_dump_authors_latest.txt.gz

# 2. Pare o PocketBase (o importador escreve direto no banco)
docker compose stop

# 3. Rode o importador (Python 3, sem dependências externas)
python3 tools/import_openlibrary.py \
  --editions ol_dump_editions_latest.txt.gz \
  --works ol_dump_works_latest.txt.gz \
  --authors ol_dump_authors_latest.txt.gz \
  --db data/data.db

# 4. Suba de novo
docker compose start
```

Opções do importador:

- `--langs por,eng` também inclui edições em inglês.
- `--limit 1000` serve para um teste rápido.
- Rodar de novo é seguro: obras e edições que já existem (pelo identificador do Open Library ou pelo ISBN) são puladas.

As capas do Open Library ficam como link e só são baixadas para o servidor quando alguém coloca o livro na estante.

## Trazer os dados do Octobooks antigo

1. No app antigo (Vercel), abra Perfil, depois Configurações, e use **Exportar JSON**.
2. No Octobooks novo, abra Perfil, vá até **Trazer do Octobooks antigo** e escolha o arquivo.

O importador traz:

- status, se você tem o livro, datas e ano de leitura, ano planejado;
- página atual, nota, notas e reflexão final, marcadores, recomendação, preço e releituras;
- diário e citações;
- capas.

Cada livro é ligado a uma obra do catálogo. Se a obra não existir, ela é criada.

## Backup

Tudo o que importa está na pasta `data/`: o banco e as capas. Com restic:

```bash
restic -r /mnt/backup/octobooks init          # uma vez
restic -r /mnt/backup/octobooks backup ./data
restic -r /mnt/backup/octobooks forget --keep-daily 7 --keep-weekly 4 --prune
```

Coloque o `backup` num cron diário. Para uma cópia consistente sem parar o serviço, gere antes um snapshot pelo painel `/_/` (Settings, Backups), que cria um zip em `data/backups/`.

## Desenvolvimento

```bash
# backend
cd server && ./pocketbase serve        # baixe o binário v0.40.0 do GitHub antes
# interface (outro terminal)
cd web && npm install && npm run dev   # http://localhost:5173, com proxy de /api para a porta 8090
npm run build                          # gera server/pb_public
```

`tools/mock/mock_apis.py` simula o Google Books e o Hardcover para testes offline:

```bash
OCTO_GB_BASE=http://127.0.0.1:8765/books/v1/volumes \
OCTO_HC_URL=http://127.0.0.1:8765/graphql \
./pocketbase serve
```

## Princípios de produto

- O app aproxima a pessoa da leitura. Não mostra velocidade de leitura, cronômetro nem ranking.
- A nota é privada. O perfil público, que vem desligado, mostra livros e citações escolhidas. Nunca mostra nota, notas pessoais ou preço.
- Os stories de compartilhamento mostram só dados do livro: capa, título, série, autor, editora e páginas.
- Metas, calendário e diário são controles internos de cada pessoa.
