# Navegação e experiência das áreas autenticadas

## Princípio
Uma única operação, duas experiências: **Área profissional (médico/admin)** e **Portal do paciente**. Médico e administrador são a mesma pessoa e não devem aparecer como perfis ou painéis separados para o titular.

## Área profissional
Sidebar global no desktop, com grupos nomeados de acordo com os módulos realmente existentes. A estrutura abaixo é uma proposta de organização, não autorização para inventar páginas:
- Visão geral
- Atendimento: Agenda, Solicitações, Pacientes (somente se esses módulos existirem e estiverem autorizados)
- Conteúdo e presença: Conteúdos/CMS e páginas públicas (se existentes)
- Gestão: Configurações, segurança da conta e ferramentas administrativas já implementadas

Regras:
- Não duplicar itens por conta dos papéis DOCTOR e ADMIN.
- Unir permissões efetivas do titular sem mostrar alternância de papel.
- Item ativo, breadcrumb/título de página e ação principal precisam ser claros.
- Sidebar recolhida deve manter tooltip acessível e rótulos disponíveis para leitor de tela.
- Em telas estreitas, drawer com overlay, fechamento por Escape, foco gerenciado e retorno do foco ao acionador.
- Se houver poucos destinos frequentes no mobile, usar barra inferior de até 4–5 destinos prioritários e manter o restante no drawer/“Mais”. Não duplicar navegação em excesso.
- Não exibir no menu recursos inexistentes, indisponíveis ou ainda não aprovados.

## Portal do paciente
Navegação independente, simples e orientada às tarefas:
- Início/Resumo
- Meus atendimentos ou Minha agenda
- Solicitações (se o fluxo existir)
- Minha conta e segurança
- Ajuda/contato apenas com canais oficiais já confirmados

Não mostrar CMS, gestão, configurações profissionais, pacientes de terceiros ou ações internas. Não expor identificadores internos. O paciente só pode consultar ou alterar recursos próprios segundo as permissões e fluxos existentes.

## Breakpoints e comportamento
- Mobile estreito (320–359px): drawer; evitar barra inferior com muitos itens ou labels truncados.
- Mobile (360–767px): drawer + opcional bottom navigation para destinos de maior frequência.
- Tablet (768–1023px): sidebar compacta/colapsável ou drawer persistente, conforme espaço real.
- Desktop (1024px+): sidebar persistente, colapsável; conteúdo fluido com limite de largura quando apropriado.
Os breakpoints são referências iniciais; validar com o layout e conteúdo real, não tratar como valores rígidos.

## Estado implementado (16/12/2026 — Marco 1 da reconstrução do zero)
A casca real é `src/app/painel/layout.tsx` + `src/components/dashboard/app-shell.tsx`, alimentada por `src/modules/account/panel-access.mjs`:

- **Duas experiências autenticadas distintas (`data-experience`)**:
  - **Painel profissional (`professional`)**: superfície estruturada em Azul Profundo (`#023859`) para a conta única do Dr. Douglas Vaz (`DOCTOR` + `ADMIN` → rótulo `"Médico e administrador"`, sem seletor de papel e sem itens duplicados) e para a `Secretaria` dentro do escopo autorizado.
  - **Portal do paciente (`patient`)**: superfície clara e acolhedora (`#FFFFFF` / `#EAF2F8`) exclusiva para `PATIENT`, com rótulos orientados ao paciente (`"Portal do paciente"`, `"Início"`, `"Minha conta e segurança"`), sem termos ou links profissionais.
- **Honestidade de módulos (`implemented`)**: todos os módulos canônicos de `PANEL_MODULES` estão implementados (`implemented: true`) e ativos: `Visão geral` (`/painel`), `Agenda` (`/painel/agenda`), `Prontuários` (`/painel/prontuarios`), `Conteúdos` (`/painel/conteudos`), `Administração` (`/painel/administracao`), `Meus atendimentos` (`/painel/acompanhamento`) e `Minha conta e segurança` (`/painel/conta`). O titular (`DOCTOR` + `ADMIN`) vê 6 módulos unificados, com `Prontuários` no grupo `Atendimento` (barra mobile segue com `Início`, `Agenda`, `Conteúdos` + `Mais`; `Prontuários` fica no drawer porque é exclusivo do médico), a secretaria vê 3 (`Visão geral`, `Agenda`, `Minha conta e segurança`) e o paciente vê 4 em seu portal próprio (`Início`, `Meus atendimentos`, `Meus documentos` e `Minha conta e segurança`), com barra inferior `Início`, `Agenda` (atalho de `Meus atendimentos`), `Documentos` + `Mais`; `Minha conta e segurança` permanece acessível pelo drawer mobile.
- **Meus documentos (Fase 6C, 17/12/2026)**: módulo `documents` (`Meus documentos`, `/painel/documentos`) em `PANEL_MODULES` com `experience: "patient"`, `patientGroup: "Meu acompanhamento"`, `roles: [PATIENT]`, `mobilePriority: 3` e `implemented: true`; aparece apenas no portal do paciente (sidebar desktop, drawer e terceiro destino da barra inferior mobile). A página usa `requirePatientDocumentPage()` (`patient.document` com `patientUserId` derivado da sessão): equipe e titular são redirecionados para `/painel` sem revelar o módulo. A UI oferece upload em PDF/JPEG/PNG (até 10 MiB) com estados vazio/erro/sucesso/ocupado e download autenticado via `fetch` + objeto local, sem exibir UUID nem nome original de arquivo. Cobertura: `tests/panel-access.test.mjs`, `tests/patient-documents-ui.test.mjs` e `tests/e2e/patient-documents.spec.ts`.
- **Prontuários (Fase 6A, 17/12/2026)**: `/painel/prontuarios` lista os prontuários do paciente selecionado sem exibir dados clínicos na lista; `/painel/prontuarios/[id]` abre o editor e, sem confirmação recente da senha (Gate G4-A), mostra o formulário de reautenticação em vez do conteúdo. O atalho “Abrir prontuário” no `AppointmentInspectDrawer` de `/painel/agenda` é renderizado apenas para `DOCTOR` e leva à lista já filtrada pelo paciente (`?paciente=<id>`). Nenhum outro papel recebe o item ou a rota; o guard de página redireciona para `/painel`.
- **Documentos privados do paciente no prontuário (Fase 6C, 17/12/2026)**: com um paciente selecionado em `/painel/prontuarios?paciente=<id>`, uma seção `Documentos privados do paciente` (`DoctorPatientDocuments`) lista os metadados do cofre (tipo, tamanho, origem e data em `America/Sao_Paulo`, sem UUID nem nome original). O download usa `GET /api/clinical/documents/[id]/download`; sem sessão fresca (Gate G4-A) a rota responde `403 STEP_UP_REQUIRED` e o formulário de reautenticação existente retoma o download pendente. Não cria item de menu nem módulo novo: permanece dentro de `Prontuários`, exclusivo de `DOCTOR`; estados vazio, indisponível, erro e sucesso são explícitos e acessíveis.
- **Desktop (≥ 901 px)**: sidebar persistente (`284 px`) e **recolhível** (`76 px`) pelo botão do cabeçalho (`aria-expanded`, `aria-controls`). Preferência persistida por experiência em `localStorage` após a hidratação (`data-ready`), rótulos preservados na árvore de acessibilidade (clip 1×1 px) e `title` nativo.
- **Mobile (≤ 900 px)**: topbar fixa com o **título da seção atual** (`sectionForPath`), acionador `"Abrir menu"` para a gaveta acessível (`Escape`, clique no overlay, contenção de foco por `Tab`/`Shift+Tab`, fechamento automático ao redimensionar para desktop via `matchMedia`, retorno de foco após commit ao acionador, fundo completo com `inert` e ícone SVG de fechamento) e **barra inferior** com até três destinos frequentes (alvos ≥ 44 px, `aria-current="page"`, indicador superior além da cor e `env(safe-area-inset-bottom)`), mais `"Mais"` quando `hasMore` for verdadeiro (`admin` nunca entra na barra). O menu mobile do site público (`SiteShell`) aplica as mesmas garantias de modal acessível e `inert`.
- **Estado de erro e superfícies responsivas (17/12/2026)**: `src/app/painel/error.tsx` garante recuperação segura nas rotas autenticadas sem expor detalhes internos; formulários e alertas padronizados usam `.context-notice` com `aria-invalid`/`aria-describedby`; grades e controles responsivos usam `.kpi-grid` / `.stat-grid`, `min-width: 0` em painéis/campos e `.block-editor-select` no editor editorial.
- **Estados explícitos de carregamento e erro (17/12/2026)**:
  - Carregamento: `loading.tsx` em `agenda`, `acompanhamento`, `administracao` (inclui `configuracoes`) e `conta` renderizam `PanelLoadingSkeleton` (`src/components/dashboard/panel-loading.tsx`) dentro da casca já montada — sem layout shift, com `role="status"`, `aria-live="polite"`, `aria-busy="true"`, texto `sr-only` "Carregando conteúdo do painel..." e blocos decorativos `aria-hidden`; a animação de pulso usa tokens e é neutralizada por `prefers-reduced-motion`. **`/painel` e `/painel/conteudos` têm o mesmo skeleton por route groups escopados** (`src/app/painel/(inicio)/page.tsx` + `loading.tsx` e `src/app/painel/conteudos/(lista)/page.tsx` + `loading.tsx`; as URLs não mudaram). **Não existe boundary de loading acima de `/painel/conteudos/[id]` nem dentro dele** (nem em `src/app/loading.tsx`, `src/app/painel/loading.tsx`, `src/app/painel/conteudos/loading.tsx` ou `src/app/painel/conteudos/[id]/loading.tsx`): o streaming transformaria o `notFound()` do artigo inexistente em resposta `200`; o status `404` real é preservado e coberto por teste unitário e Playwright.
  - Erro público: `src/app/error.tsx` substitui apenas o conteúdo da rota dentro de `SiteShell` (header/footer/skip link preservados), com `role="alert"`, `h1`, botão `Tentar novamente` (`reset`) e link `Voltar ao início`, sem exibir `error.message`, stack ou detalhes internos. O painel mantém `src/app/painel/error.tsx`.
  - **Breadcrumb do painel**: `nav.app-breadcrumb[aria-label="Localização atual"]` com `aria-current="page"` no item atual; links com `white-space: nowrap` e `flex-shrink: 0`, item atual com `min-width: 0` + reticências, evitando a quebra de linha do topo em rotas longas como `/painel/administracao/configuracoes`.
- **Redesign do sistema de gestão autenticado (17/12/2026)**:
  - **Barra superior contextual desktop (`.app-desktop-topbar`) e contadores vivos**: exibe breadcrumb dinâmico, atalhos rápidos contextuais por papel (`Nova consulta`, `Novo rascunho`, `Solicitar horário`), avatar com iniciais e badges vivos de contagem (`getNavigationBadges`) na sidebar e na gaveta mobile, tudo envolto em `<MotionConfig reducedMotion="user">` (`framer-motion`).
  - **Gestos táteis acessíveis**: swipe horizontal para fechar na gaveta mobile esquerda (`#app-mobile-drawer`) e nos *SlideDrawers* laterais direitos (`PanelDialog variant="drawer"`), swipe horizontal entre abas (`PanelTabs`) e reordenação *drag-and-drop* (`Reorder.Group`) nos blocos do editor editorial com alternativas completas de teclado (`↑ Subir`, `↓ Descer`, `Escape`, setas).
  - **Tabelas modernas, agenda gráfica interativa e interconexão (`DataTable` com `@tanstack/react-table` + `AgendaCalendarView`)**: Visão Geral (`/painel`) conectada em tempo real (`overview-summary.ts`), Agenda (`/painel/agenda`) com **Grade Gráfica Interativa Avançada** (`Semana` com alternância 5 dias úteis / 7 dias, `Dia` com faixa rápida semanal e `Mês` com resumo diário mobile; passos de encaixe `15m` | `30m` | `60m`; faixas de expediente aberto, bloqueios hachurados e turnos extras; linha "Agora" em `America/Sao_Paulo`; barra de ocupação por dia; cards proporcionais com raias paralelas e cauda de preparo; solicitações pendentes diretamente na grade com decisão rápida; **drag-to-create** por ponteiro na grade vazia abrindo `SlotRangeActionDialog` para agendar, bloquear ou abrir turno extra no intervalo arrastado; **drag-and-drop** de consultas e solicitações com prévia semântica de disponibilidade/conflito validada em tempo real e confirmação antes do `PATCH` versionado; **drag-to-move** e **drag-to-resize** dos bloqueios e turnos extras persistidos via `PATCH /api/medico/availability/[id]`; dock retrátil **`Arrastar paciente`** para soltar pacientes diretamente em horários livres; botão **`Próxima vaga`**; filtros de camadas `Canceladas`/`Bloqueios`; alternativa completa por teclado no `AppointmentInspectDrawer` com deslocamento rápido `-30 min`, `+30 min`, `+1 dia`) sincronizada às 4 abas (`Consultas`, `Solicitações`, `Pacientes`, `Disponibilidade`), inspeção lateral (`AppointmentInspectDrawer`) e seletor visual `SlotPicker` em 3 etapas; Acervo Editorial (`/painel/conteudos`) e Equipe (`/painel/administracao`) em `DataTable` com busca/ordenação e conversão automática em cards no mobile (`< 820px`).
  - **Subnavegação administrativa (`AdminSubnav`)**: unifica `/painel/administracao` (`Governança e equipe`) e `/painel/administracao/configuracoes` (`Configurações institucionais`, com indicador `0/3 .. 3/3` e toggle `Psiquiatra` ↔ `Pós Graduado em Psiquiatria`) sob o item ativo único `Administração` da sidebar profissional, mantendo breadcrumb contextual na `AppShell` sem duplicar módulos no menu principal.
- **Autorização e testes**: guardas server-only em todas as páginas (`requirePanelPage`, `requireAccountPage`, `requirePermissionPage`), redirect 308 `/conta` → `/painel/conta` em `next.config.mjs`, cobertura unitária em `tests/panel-access.test.mjs`, `tests/role-matrix.test.mjs` e `tests/web-provisioning.test.mjs`, e aceite em navegador real em `tests/e2e/shells-and-roles.spec.ts` e `tests/e2e/a11y-structure.spec.ts` (desktop e mobile).


## Componentes e acessibilidade
- Usar links semânticos para navegação e botões para ações.
- Navegação por teclado, `aria-current="page"`, nome acessível para ícones, foco visível, contraste AA, alvos de toque preferencialmente 44×44 CSS px.
- Drawer/modal deve controlar foco, Escape, Tab contido, scroll do fundo, `inert` nos elementos externos e restauração de foco.
- Não depender de hover, gesto ou cor.
- Preservar voltar/avançar, deep links e estado de rota.
- Loading, vazio, erro (`src/app/painel/error.tsx`), sem permissão e sucesso precisam ter estados compreensíveis.
