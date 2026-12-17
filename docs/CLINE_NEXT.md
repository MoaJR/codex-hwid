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

## Registro da sessão atual — 17/12/2026 (Sistema de Gestão Autenticado Interconectado: Tabelas Headless `@tanstack/react-table`, Modais/SlideDrawers, Gestos `framer-motion`, `SlotPicker` Visual e Suíte 45/45 Unit + 34/34 Playwright)

1. **Reestruturação completa do layout e dos sistemas internos dos painéis autenticados (`/painel/*`)**:
   - **Dependências instaladas**: `@tanstack/react-table` (`^8.21.3`), `framer-motion` (`^15.0.3`) e `lucide-react` (`^1.94.0`).
   - **Primitivas compartilhadas e acessíveis (`src/components/dashboard/data-table.tsx`, `panel-dialog.tsx`, `panel-tabs.tsx`, `src/components/scheduling/slot-picker.tsx`, `src/app/globals.css`)**:
     - `DataTable`: tabela semântica ordenável (`aria-sort`), com busca instantânea, filtros, paginação (10/25/50) no desktop (`>= 820px`) e conversão automática em cards táteis no mobile (`< 820px`), preservando **zero cores hexadecimais avulsas** em `globals.css`.
     - `PanelDialog`: Modais e *SlideDrawers* laterais direitos com gesto de swipe horizontal para fechar (`drag="x"`), `Escape`, clique no backdrop, armadilha de foco `Tab`/`Shift+Tab` e restauração de foco.
     - `PanelTabs`: navegação por teclado (`ArrowLeft`/`ArrowRight`/`Home`/`End`), indicador animado (`layoutId`) e swipe horizontal em toque.
     - `SlotPicker`: escolha visual de horário em 3 etapas (serviço/modalidade → dia com contagem de vagas → horário em `America/Sao_Paulo`).
   - **Casca autenticada e Visão Geral interconectada (`src/components/dashboard/app-shell.tsx`, `src/app/painel/layout.tsx`, `src/modules/account/overview-summary.ts`, `src/app/painel/page.tsx`)**:
     - `AppShell` com `<MotionConfig reducedMotion="user">`, topbar contextual desktop (`.app-desktop-topbar` com breadcrumb e ações rápidas por papel), avatar de iniciais, badges vivos (`getNavigationBadges`) e swipe-left na gaveta mobile (`#app-mobile-drawer`).
     - `/painel` agora exibe indicadores operacionais reais, próximas consultas, fila de solicitações e conteúdos recentes estritamente isolados por RBAC (`APPOINTMENT_WRITE`, `CONTENT_WRITE`, `SETTINGS_MANAGE`, `PATIENT_PORTAL`), com deep-links diretos para abas, filtros e modais.
   - **Workspaces modulares reconstruídos**:
     - `/painel/agenda` (`staff-agenda-workspace.tsx`, `staff-agenda-dialogs.tsx`, `staff-appointment-drawer.tsx`, `staff-availability-tab.tsx`): 4 abas (`Consultas`, `Solicitações`, `Pacientes`, `Disponibilidade`), diretório tabular completo de pacientes cadastrados, *SlideDrawer* lateral de detalhes do atendimento/paciente e modais `+ Nova consulta`, `+ Cadastrar paciente` e reagendamento.
     - `/painel/conteudos*` (`editorial-table-workspace.tsx`, `article-editor-form.tsx`): tabela editorial com abas de contagem e filtro por categoria; editor em 2 colunas com *drag-and-drop* de blocos (`Reorder.Group` + botões `↑ Subir`/`↓ Descer`) e sidebar *sticky* de workflow + checklist.
     - `/painel/administracao` (`secretary-access-panel.tsx`): KPIs clicáveis conectados ao CMS e `DataTable` de secretárias com modal `+ Cadastrar secretaria` (sem tocar dados clínicos).
     - `/painel/acompanhamento` (`patient-portal-workspace.tsx`) e `/painel/conta` (`account-security-forms.tsx`): Portal do Paciente com `SlotPicker` visual e `DataTable` buscáveis (solicitações e histórico ampliado para até 80 registros paginados); conta com checklist de requisitos de senha em tempo real.

2. **Checks validados em 17/12/2026**:
   - `npm test`: **45/45** testes aprovados.
   - `npm run typecheck`: saída `0`.
   - `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next`: compilado sem erros nem avisos.
   - `npm run scheduling:check` (`ready`) e `npm run e2e:scheduling -- --confirm E2E`: **27/27** checks `true`.
   - `E2E_REUSE_SERVER=1 E2E_CONFIRM=E2E npm run e2e:frontend`: **34/34** testes Playwright aprovados em `desktop-chromium` e `mobile-chromium`.

---

## Próxima tarefa — Confirmação Institucional pelo Titular e Preparação de Deploy Controlado

1. **Dados institucionais e governança pendentes de confirmação pelo Dr. Douglas Vaz (nunca inventar ou assumir)**:
   - Canal oficial LGPD do titular (D1) em `src/app/privacidade/page.tsx`;
   - Canais de contato, endereço/horários oficiais em `src/app/contato/page.tsx`;
   - Número de CRM/RQE e minibiografia definitiva em `src/app/sobre/page.tsx` e `src/config/doctor.ts`;
   - Aprovação formal da política D7 (retenção de 5 anos para `AppointmentRequest` decididas/expiradas em `docs/PRIVACY.md` e `scripts/apply-retention.mjs`).
2. **Deploy em Produção e ativação inicial controlada (somente mediante autorização explícita)**:
   - Executar suíte contra build `next start` (`E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend`) quando encerrar o servidor de desenvolvimento;
   - Verificar aplicação das migrations (`20261216180000_add_appointment_outcome_events`) no build da Vercel e validar `/login`, `/blog`, `/api/articles` e `/primeiro-acesso` em Produção.
