# O que falta em relação ao Octobooks antigo

Prioridade de cima para baixo. Cada item = um branch e uma sessão.

## 1. Essenciais (uso diário)
- [ ] **Editar dados do livro na página da obra.** Curador: título, autores, série e volume, sinopse, gênero, capa por URL ou upload. Qualquer leitor: cadastrar uma edição nova. O backend já aceita, falta a interface.
- [ ] **Exportar meus dados (JSON).** Backup pessoal pelo Perfil, no mesmo formato que o importador entende.
- [ ] **Gerenciar marcadores.** Criar, renomear e excluir, com contagem por marcador. Hoje só dá para adicionar dentro do livro.
- [ ] **Campos guardados sem tela.** Valor pago e releituras já estão no banco e precisam aparecer em "Minha leitura".

## 2. Compartilhar
- [ ] **Citação como imagem.** Formatos quadrado (1080×1080) e story (1080×1920), com texto, livro e autor.
- [ ] **Retrospectiva do ano em várias telas**, no lugar da imagem única "Estante do ano": livros lidos, autores, séries concluídas, ficção e não ficção, a citação favorita. Sem velocidade de leitura e sem rankings.

## 3. Meu ano
- [ ] **Divisão ficção e não ficção** dos livros concluídos.
- [ ] **Autores do ano.**
- [ ] **Visão "todos os anos"** no histórico.
- [ ] **Categorias de não ficção** (tema e subtema, por exemplo Economia > História econômica) e **gênero narrativo**, editáveis.

## 4. Social (dentro do grupo)
- [ ] **Explorar:** buscar perfis públicos e autores.
- [ ] **Página da obra:** quem do grupo lê ou leu (só para perfis públicos) e as citações públicas da obra.
- [ ] **Perfil público mais completo:** lendo agora, biblioteca com filtros por estado e marcador.

## Ideias novas (não existiam no antigo)
- [ ] **Leitor de código de barras** (ISBN) pela câmera do celular, para cadastrar livros físicos rápido. Substitui o antigo bookmarklet.
- [ ] **Backup automático** diário via cron (`scripts/backup.sh`) com cópia para fora do servidor.

## Conferir no uso real
- [ ] Primeira busca real no Google Books: a edição brasileira deve vir primeiro.
- [ ] Hardcover preenchendo série e volume com token real.
