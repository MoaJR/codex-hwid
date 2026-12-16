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

## Registro da sessão atual — 16/12/2026 (Desfechos Operacionais da Consulta `COMPLETED`/`NO_SHOW` e `/login` dinâmico concluídos)

1. **Entregas consolidadas (Marcos 1 a 5 + desfechos operacionais)**:
   - **Marco 1 (`1ac1369`)**: fundação, tokens oficiais sem hex avulsos em `globals.css`, fontes `DM Sans` e `Gantari`, site público, blog, Better Auth, RBAC e shells responsivas (`Painel profissional` e `Portal do paciente`).
   - **Marco 2 (`490e189`)**: CMS editorial com revisão clínica (`/painel/conteudos*`) e painel institucional (`/painel/administracao`).
   - **Marco 3 (`1403365`)**: agenda operacional interna 5A (`btree_gist` + exclusion constraints GiST) e solicitações do paciente 5B (`/painel/agenda` e `/painel/acompanhamento`).
   - **Marco 4 (`911472d` + `32b0c20`)**: `privacy:check`, `retention:apply`, `local:bootstrap`, ensaio D5 e reconciliação única do schema legado na Vercel.
   - **Marco 5 (`2109f9e`)**: `/primeiro-acesso` (`POST /api/setup/owner`), `GET/POST /api/admin/staff` (`/painel/administracao`), `POST /api/medico/patients`, filtros da agenda e suíte Playwright de acessibilidade WCAG 2.2 AA.
   - **Nesta sessão**:
     - Migration incremental `20261216180000_add_appointment_outcome_events` (`COMPLETED` e `NO_SHOW` em `AppointmentEventKind`) + extensão de `scripts/inspect-schema.mjs` e `scripts/check-scheduling.mjs`.
     - Política pura (`src/modules/scheduling/outcomes.mjs` + `outcomes.d.mts`), schema Zod estrito `AppointmentOutcomeSchema` e mutação transacional `recordStaffAppointmentOutcome` com lock por médico, concorrência otimista por `version`, guarda temporal pós-início (`startsAt <= now`), imutabilidade após encerramento (`APPOINTMENT_FINALIZED` -> `409` tanto no `/outcome` quanto no `/cancel`), `AppointmentEvent` e `AuditEvent`.
     - Rota `POST /api/medico/appointments/[id]/outcome` (`DOCTOR`/`SECRETARY`, origem canônica, rate limit e leitura limitada), janela `-7d .. +31d` + confirmadas pendentes em `getStaffSchedulingWorkspace`, além de `serverNow` para hidratação determinística.
     - Atualização de `StaffAgendaWorkspace` (`/painel/agenda`: filtros para os 4 estados e botões `Concluída` / `Não compareceu` com confirmação inline) e `PatientPortalWorkspace` (`/painel/acompanhamento`: histórico exato `Concluído`, `Ausência registrada`, `Cancelado`, `Aguardando registro`).
     - Correção de `src/app/login/page.tsx` (`export const dynamic = "force-dynamic";`) eliminando pré-render estático de `"Autenticação desabilitada neste ambiente"`.

2. **Checks validados em 16/12/2026**:
   - `npm test`: **32/32** testes unitários aprovados.
   - `npm run typecheck`: saída `0`.
   - `npm run build:next`: compilado sem erros (`ƒ /login` dinâmico; 45 entradas de rota App Router com 4 páginas estáticas em `/tratamentos/[slug]`).
   - `npm run db:inspect:schema`: `status: "ready"` (19/19 tabelas, 9 enums sem rótulos faltantes).
   - `npm run e2e:scheduling -- --confirm E2E`: **27/27** checks `true` (`failedChecks: []`).
   - `npm run e2e:patient-booking -- --confirm E2E`: **12/12** checks `true` (`failedChecks: []`).
   - `npm run scheduling:check` e `npm run privacy:check`: ambos `status: "ready"`.
   - `npm run retention:apply` (dry-run): `status: "dry_run"`.
   - Playwright `E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend`: **34/34** aprovados em `desktop-chromium` (`1280x800`) e `mobile-chromium` (`375x812`), incluindo o novo teste completo de desfechos em `/painel/agenda` e `/painel/acompanhamento`.

---

## Próxima tarefa — Confirmação dos Dados Institucionais e Validação Pós-Deploy em Produção

1. **Dados institucionais e governança pendentes de confirmação pelo Dr. Douglas Vaz (nunca inventar ou assumir)**:
   - Canal oficial LGPD do titular (D1) em `src/app/privacidade/page.tsx`;
   - Canais de contato, endereço/horários oficiais em `src/app/contato/page.tsx`;
   - Número de CRM/RQE e minibiografia definitiva em `src/app/sobre/page.tsx`;
   - Aprovação formal da política D7 (retenção de 5 anos para `AppointmentRequest` decididas/expiradas em `docs/PRIVACY.md` e `scripts/apply-retention.mjs`).
2. **Deploy em Produção e ativação inicial controlada**:
   - Verificar aplicação automática da migration `20261216180000_add_appointment_outcome_events` no build de Produção (Vercel);
   - Validar `/login` dinâmico e, caso o banco de Produção ainda tenha zero contas, confirmar a ativação única em `/primeiro-acesso` pelo titular (sem criar credenciais fictícias em produção).
