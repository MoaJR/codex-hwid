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

## Registro da sessão atual — 16/12/2026 (Marco 5 concluído: Ativação Inicial Web sem Terminal, Cadastro Web de Equipe/Pacientes, Filtros da Agenda e Acessibilidade Playwright)

1. **Entregas consolidadas (Marcos 1 a 5)**:
   - **Marco 1 (`1ac1369`)**: fundação, tokens oficiais sem hex avulsos em `globals.css`, fontes `DM Sans` e `Gantari`, site público, blog, Better Auth, RBAC e shells responsivas (`Painel profissional` e `Portal do paciente`).
   - **Marco 2 (`490e189`)**: CMS editorial com revisão clínica (`/painel/conteudos*`) e painel institucional (`/painel/administracao`).
   - **Marco 3 (`1403365`)**: agenda operacional interna 5A (`btree_gist` + exclusion constraints GiST) e solicitações do paciente 5B (`/painel/agenda` e `/painel/acompanhamento`).
   - **Marco 4 (`911472d` + `32b0c20`)**: `privacy:check`, `retention:apply`, `local:bootstrap`, ensaio D5 e reconciliação única do schema legado na Vercel (`state: "success"` em `https://drdouglasvaz.vercel.app`).
   - **Marco 5 (nesta sessão)**:
     - `/primeiro-acesso` + `POST /api/setup/owner` (`src/modules/account/provisioning.ts` e `src/modules/account/setup-secret.mjs`): ativação inicial única sem terminal para criar a conta unificada do Dr. Douglas Vaz (`DOCTOR` + `ADMIN`, sugerindo `admin@drdouglasvaz.com.br` com senha forte escolhida pelo titular ≥ 12 caracteres), autorizada em tempo constante pela chave privada do servidor (`INITIAL_SETUP_TOKEN` ou `BETTER_AUTH_SECRET`), semeando automaticamente os 4 serviços clínicos e travando permanentemente (`409`) após o primeiro uso.
     - `GET/POST /api/admin/staff` + `SecretaryAccessPanel` em `/painel/administracao`: cadastro e listagem web de contas `SECRETARY` sob `settings.manage`, preservando isolamento total de dados de pacientes e agenda.
     - `POST /api/medico/patients` + melhorias em `StaffAgendaWorkspace` (`/painel/agenda`): cadastro web mínimo de contas `PATIENT` por `DOCTOR`/`SECRETARY` (`appointment.write`) e filtros operacionais de consultas por situação, modalidade e busca textual.
     - `tests/web-provisioning.test.mjs` e `tests/e2e/a11y-structure.spec.ts`: testes unitários de segurança/constância de tempo e auditoria Playwright de acessibilidade estrutural WCAG 2.2 AA em 11 rotas públicas e todas as rotas autenticadas em múltiplos viewports (`320px` a `1280px`).

2. **Checks validados em 16/12/2026**:
   - `npm test`: **31/31** testes unitários aprovados.
   - `npm run typecheck`: saída `0`.
   - `npm run build:next`: compilado sem erros (47 rotas).
   - Playwright `tests/e2e/a11y-structure.spec.ts`: aprovado em `desktop-chromium` e `mobile-chromium`.
   - `npm run scheduling:check` e `npm run privacy:check`: ambos `ready`.

---

## Próxima tarefa — Transições Operacionais de Desfecho da Consulta (`COMPLETED` / `NO_SHOW`) e Dados Institucionais Confirmados

1. **Desfecho operacional de consultas realizadas na agenda (`COMPLETED` e `NO_SHOW`)**:
   - Os enums `AppointmentStatus` (`CONFIRMED`, `CANCELLED`, `COMPLETED`, `NO_SHOW`) já existem no schema limpo, mas a interface `/painel/agenda` hoje expõe apenas reagendamento e cancelamento.
   - Adicionar transição auditada (`POST /api/medico/appointments/[id]/complete` ou `PATCH` de status com controle otimista `version` + `AppointmentEvent` + `AuditEvent`) para que `DOCTOR` e `SECRETARY` possam marcar consultas já iniciadas/encerradas como **Concluída (`COMPLETED`)** ou **Não compareceu (`NO_SHOW`)**, refletindo esses estados nos filtros de `/painel/agenda` e no histórico de `/painel/acompanhamento`.
2. **Dados institucionais pendentes de confirmação pelo Dr. Douglas Vaz (nunca inventar)**:
   - Canal oficial LGPD do titular (D1) em `/privacidade`; canais de contato/endereço em `/contato`; CRM/RQE e minibiografia em `/sobre`; aprovação formal de D7 (retenção de 5 anos para `AppointmentRequest` decididas/expiradas).
