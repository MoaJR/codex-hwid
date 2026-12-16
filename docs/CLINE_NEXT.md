# CLINE_NEXT — continuidade de execução

**Este é o arquivo de handoff obrigatório entre chats.** Ele é vivo e deve ser atualizado no fim de cada tarefa.

## Instrução de entrada
1. Leia este arquivo inteiro antes de iniciar.
2. Leia `.clinerules/CLINE_START.md` e as regras específicas em `.clinerules/`.
3. Leia `docs/PRODUCT_BASELINE.md`, `docs/VISUAL_IDENTITY.md`, `docs/UX_NAVIGATION.md`, `docs/PROGRESS.md` e os documentos diretamente relacionados à tarefa.
4. Inspecione o código e os testes atuais. Não presuma que a documentação descreve perfeitamente o estado implementado.
5. Continue do item **Próxima tarefa** abaixo. Se estiver vazio ou obsoleto, faça uma avaliação breve do estado e escolha o próximo passo de maior valor, sem ficar parado pedindo um plano genérico.

## Autonomia
Você tem autonomia para investigar, planejar, implementar, refatorar, criar/editar arquivos, corrigir bugs, melhorar UX/UI, acessibilidade, responsividade, testes e documentação necessários ao objetivo. Não trate este documento como uma lista de proibições de produto. Se uma solução melhor exigir mudar a abordagem, explique e execute localmente quando seguro.

## Regra obrigatória de encerramento
Ao terminar qualquer tarefa:
1. Atualize o registro da sessão atual com fatos, não intenções.
2. Atualize **Próxima tarefa** com o próximo passo mais útil e específico.
3. Atualize `docs/PROGRESS.md` e demais documentos impactados.
4. Verifique que este arquivo continua sendo a primeira leitura do próximo chat.
5. Não marque como concluído o que não foi validado. Se a tarefa ficou incompleta, registre exatamente onde parou e como retomar.

Não apague o histórico útil deste arquivo: substitua apenas o registro da sessão atual e a próxima tarefa; mantenha decisões e contexto necessários para continuidade.

---

## Registro da sessão atual — 16/12/2026 (Marco 1: reconstrução do zero)

Após o reset intencional do código no commit `c18f021` (que manteve apenas `.clinerules/` e `docs/`), a base completa do projeto exclusivo do **Dr. Douglas Vaz** foi construída e validada do zero, sem dívida técnica legada:

1. **Identidade visual oficial e Design System (`src/styles/tokens.css` + `src/app/globals.css`)**:
   - Paleta oficial exata (`#0367A6` Azul Suave, `#023859` Azul Profundo, `#0378A6` Azul Sereno, `#049DBF` Azul Claro, `#F2F2F2` Cinza Neutro) e tipografia oficial (`DM Sans` principal + `Gantari` complementar via `next/font/google`, auto-hospedadas sem domínios externos na CSP).
   - Zero valores hexadecimais avulsos em `src/app/globals.css` (guarda automatizada em `tests/design-tokens.test.mjs`), contraste WCAG 2.2 AA verificado por cálculo, piso absoluto de 12px (funcional ≥14px) e alvos de toque ≥44×44px.
   - Assets originais preservados em `docs/identidade visual/` e copiados sem alteração destrutiva para `public/brand/` (`logo-completa-azul-marinho.png`, `icone-logo.png`, `nome-logo.png`) e `public/images/dr-douglas-vaz.png`.

2. **Site institucional público e blog educativo estruturado**:
   - Rotas ativas: `/`, `/sobre`, `/tratamentos`, `/tratamentos/ansiedade`, `/tratamentos/depressao`, `/tratamentos/tdah-adultos`, `/tratamentos/transtorno-bipolar`, `/consulta-online`, `/agendar` (porta de entrada sem coleta pública de dados nem reserva fictícia), `/contato`, `/privacidade` (alinhada a D1–D6, com canal do titular explicitamente em confirmação), `/blog`, `/blog/[slug]`, `/api/articles` e `/api/health`.
   - Blocos estruturados renderizados em React sem `dangerouslySetInnerHTML`; rascunhos e slugs desconhecidos retornam `404`.

3. **Banco Prisma/PostgreSQL 17, Better Auth, RBAC e segurança da conta**:
   - Schema `prisma/schema.prisma` e migration `20261216000000_init_foundation` (13 tabelas, 4 enums e 6 constraints SQL `CHECK`) aplicados e inspecionados no PostgreSQL 17 local (`127.0.0.1:5432`).
   - Better Auth com sessão em banco, cadastro público desativado (`disableSignUp: true`), rate limit em banco (`5/60s` em `/sign-in/email`) e bloqueio `404` dos endpoints crus (`/list-sessions`, `/revoke-*`, `/change-password`, `/sign-up/email`).
   - CLI `scripts/provision-access.mjs` (`--role` e `--add-role`, recusando `--password` em argumento e garantindo médico único `SINGLE_DOCTOR_INVARIANT`): a conta titular do Dr. Douglas Vaz acumula `DOCTOR` e `ADMIN` na mesma identidade.
   - Rotas próprias `/api/account/sessions/revoke-others` e `/api/account/password` com validação de `Origin` canônica, JSON estrito até 1 KiB, lock transacional por usuário, `better-auth/crypto` e auditoria mínima (`AuditEvent`).

4. **Duas experiências autenticadas responsivas (`/login`, `/painel`, `/painel/conta`, redirect 308 `/conta` → `/painel/conta`)**:
   - **Painel profissional** (`data-experience="professional"`): visão única para o Dr. Douglas Vaz (`Médico e administrador`, sem seletor de papel nem duplicação) e escopo restrito para `Secretaria`; sidebar desktop em `#023859` persistente e recolhível (`284px` ↔ `76px`, preferência pós-hidratação em `localStorage`, rótulos clipados acessíveis + `title`), topbar mobile com título da seção, gaveta acessível (`Escape`, clique no overlay, `inert`, retorno de foco) e barra inferior mobile.
   - **Portal do paciente** (`data-experience="patient"`): casca clara, acolhedora e independente, com sidebar desktop e adaptação mobile próprias, sem expor módulos ou termos profissionais.
   - Regra de honestidade de menu (`implemented` em `src/modules/account/panel-access.mjs`): somente os módulos já implementados (`Visão geral` e `Minha conta e segurança`) aparecem no menu neste marco; nenhum link ou tela para módulo ainda não implementado foi exposto.

5. **Checks validados em 16/12/2026**:
   - `npm test`: **19/19** passaram.
   - `npm run typecheck`: saída `0`.
   - `npm run db:validate`, `db:migrate:deploy`, `db:check`, `db:inspect:schema` (13/13 tabelas) e `db:seed:articles` (idempotente `4 inseridos / 4 ignorados na repetição`): aprovados em PostgreSQL 17 local.
   - `npm run build:next`: compilado sem erros (20 rotas geradas).
   - `npm run e2e:account -- --confirm E2E`: **14/14 `ready`** (`failedChecks: []`).
   - `E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend`: **14/14 passaram** (`desktop-chromium` e `mobile-chromium`, cobrindo 320px, 360px, 375px e 1280px, cores computadas, piso de 12px, alvos ≥44px, colapso da sidebar, Escape/foco nos drawers e isolamento dos 3 perfis).

---

## Próxima tarefa — Marco 2: CMS Editorial e Painel de Gestão (`/painel/conteudos*` e `/painel/administracao`)

Implementar o fluxo editorial autenticado e a visão de gestão institucional sobre os modelos `Article` e `ArticleBlock` já criados no banco:

1. **Domínio e APIs editoriais (`src/modules/content/` + `/api/admin/articles`, `/api/admin/articles/[id]`, `/api/admin/articles/[id]/transition`)**:
   - Validar origem canônica, sessão, RBAC (`content.write` para `DOCTOR`/`ADMIN`; `content.publish` exclusivo de `DOCTOR`; negar `SECRETARY` e `PATIENT`), JSON estrito com Zod, rate limit em `ApiRateLimit` e controle de concorrência otimista por `version`.
   - Implementar workflow explícito `DRAFT` → `IN_REVIEW` → `PUBLISHED` (com retorno para `DRAFT` e arquivamento reversível `ARCHIVED`), permitindo edição de texto/blocos somente em `DRAFT` e gravando `AuditEvent` na mesma transação sem copiar o corpo editorial para o log.
2. **Telas autenticadas na casca do Painel profissional**:
   - `/painel/conteudos` (listagem com filtro por status, indicadores e acesso rápido), `/painel/conteudos/novo` (criação de rascunho estruturado) e `/painel/conteudos/[id]` (editor de blocos estruturados `PARAGRAPH | HEADING | LIST_ITEM | CALLOUT`, sem HTML arbitrário, e botões de transição conforme permissão).
   - `/painel/administracao` (`requirePermissionPage(PERMISSIONS.SETTINGS_MANAGE)`): indicadores editoriais reais por status, artigos recentes e resumo institucional da conta, **sem dados clínicos, agenda ou pacientes**.
3. **Ativação de navegação e redirects**:
   - Marcar `content` e `admin` como `implemented: true` em `src/modules/account/panel-access.mjs` (confirmando que `DOCTOR` + `ADMIN` vê menu único sem duplicata, `admin` nunca entra na barra inferior mobile e `SECRETARY`/`PATIENT` continuam bloqueados no menu e nos guards server-side).
   - Adicionar redirects permanentes (308) de `/admin` → `/painel/administracao` e `/medico/conteudos*` → `/painel/conteudos*` em `next.config.mjs`.
4. **Validação obrigatória**:
   - Testes unitários/contrato do workflow editorial e RBAC, `npm run typecheck`, `npm run build:next` e specs Playwright desktop + mobile cobrindo criação, revisão, publicação refletida em `/blog`, retorno a rascunho (`404` público) e bloqueio de `SECRETARY` e `PATIENT`.
   - Ao concluir o Marco 2, registrar como próxima tarefa o **Marco 3: Agenda Operacional (`5A`, GiST `btree_gist`, `/painel/agenda`) e Solicitações de Horário no Portal do Paciente (`5B`, `/painel/acompanhamento`)**.
