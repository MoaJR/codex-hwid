# Permissões e escopo de acesso

**Baseline de produto:** instância única do consultório do Dr. Douglas Vaz. Médico e administrador são a mesma pessoa e usam uma única área profissional. Não existe SaaS/multi-tenant.

## Princípios
- Autorização no servidor, negada por padrão.
- Sessão validada e grants persistidos são a fonte de autoridade.
- A interface reflete as permissões, mas não as concede.
- O titular paciente é sempre derivado da sessão e do vínculo confiável no servidor.
- A conta do Dr. Douglas Vaz reúne as permissões profissionais e administrativas necessárias; não criar usuário médico e usuário admin separados para representar a mesma pessoa.
- Se o código atual ainda representar `DOCTOR` e `ADMIN` como dois papéis, manter temporariamente a união explícita dos grants na mesma conta até que uma consolidação segura do modelo seja planejada. Não alterar schema ou provisionamento apenas por estética.
- Não criar organizações, tenants, clínicas múltiplas, médicos adicionais ou self-service de papéis.

## Matriz conceitual
| Área | Titular médico/admin | Secretaria/equipe (se habilitada) | Paciente |
|---|---|---|---|
| Visão geral profissional | Sim | Limitada ao escopo de equipe | Não |
| Agenda clínica | Sim | Conforme grants operacionais existentes | Somente visão própria permitida |
| Pacientes | Conforme funcionalidades existentes | Somente operações explicitamente permitidas | Não |
| CMS/conteúdos | Conforme grants existentes | Não, salvo autorização explícita já existente | Não |
| Configurações profissionais | Sim, conforme grants | Não | Não |
| Segurança da própria conta | Sim | Sim | Sim |
| Dados de outros pacientes | Conforme necessidade funcional e autorização | Conforme necessidade funcional e autorização | Nunca |
| Portal do paciente | Não como paciente | Não como paciente | Somente o próprio |
| Documentos privados de saúde (6C) | Via `clinical.read` (somente `DOCTOR`) | Não | `patient.document` apenas nos próprios documentos |
| Prontuário e escopo clínico (6A) | `clinical.read` / `clinical.write` (somente `DOCTOR`) | Não | Não |
| Documentos clínicos emitidos para impressão (6B) | Emitir, listar e imprimir via `clinical.read` / `clinical.write` (somente `DOCTOR`) + sessão fresca | Não | Listar metadados e baixar os próprios emitidos via `patient.document` |

Esta matriz conceitual não cria novas permissões: nomes exatos de capabilities e comportamento de APIs devem refletir os guards atuais e testes existentes.

## Invariantes
- O paciente não escolhe o próprio `patientId` por query/body.
- Nenhum acesso a dado de paciente pode depender somente de link ou estado da UI.
- Secretaria não recebe conteúdo clínico por conveniência.
- O médico/admin titular opera a única clínica e a própria agenda.
- Ausência de grant significa negação.
- Toda alteração de grants exige revisão de segurança, testes e documentação.

## Permissões clínicas implementadas (17/12/2026 — Gates G1–G4 liberados)

- `clinical.read` e `clinical.write` (`src/modules/access/policy.mjs`) exigem `ROLES.DOCTOR` e nunca são herdadas por `ADMIN` isolado, `SECRETARY` ou `PATIENT`.
- `patient.document` exige `ROLES.PATIENT`, nega qualquer papel de equipe e só é concedida quando o `patientUserId` derivado da sessão no servidor coincide com o ator. Nenhum `patientId` vem do cliente.
- `SECRETARY` e `ADMIN` isolado continuam sem qualquer acesso a prontuário ou documento clínico.
- Cobertura: `tests/role-matrix.test.mjs` (positivos e negativos) e `tests/clinical-foundation.test.mjs` (contratos das rotas e do cofre).

## Prontuário Eletrônico implementado (Fase 6A, 17/12/2026 — branch `feat/fase6-onda1`)

- Módulo `records` (`Prontuários`, `/painel/prontuarios`) no `PANEL_MODULES` tem `roles: [DOCTOR]`, `mobilePriority: null` e `implemented: true`: aparece na sidebar/gaveta apenas para o médico titular; secretaria, `ADMIN` isolado e paciente não recebem o item.
- Páginas `/painel/prontuarios` e `/painel/prontuarios/[id]` usam `requirePermissionPage(PERMISSIONS.CLINICAL_READ)`; a negativa redireciona para `/painel` sem revelar o módulo.
- Rotas `GET/POST /api/clinical/encounters`, `GET/PATCH /api/clinical/encounters/[id]`, `POST .../finalize` e `POST .../addendums` revalidam sessão e `clinical.read`/`clinical.write` no servidor, inclusive para `SECRETARY`/`ADMIN`/`PATIENT` (resposta `403`).
- Atalho “Abrir prontuário” no `AppointmentInspectDrawer` só é renderizado quando o ator é `DOCTOR` (`canOpenClinicalRecord` derivado do papel no servidor em `/painel/agenda`); a rota de destino mantém o guard próprio.
- Operações sensíveis (abrir, salvar, finalizar, adendar) exigem confirmação recente da senha do médico (Gate G4-A, janela de 15 minutos) além do grant persistido.
- Cobertura: `tests/clinical-api-routes.test.mjs`, `tests/role-matrix.test.mjs`, `tests/panel-access.test.mjs` e `tests/e2e/clinical-record.spec.ts` (positivos e negativos em desktop e mobile).

## Cofre privado do paciente implementado (Fase 6C, 17/12/2026 — branch `feat/fase6-onda1`)

- Módulo `documents` (`Meus documentos`, `/painel/documentos`) no `PANEL_MODULES` tem `experience: "patient"`, `roles: [PATIENT]`, `mobilePriority: 3` e `implemented: true`: aparece apenas no portal do paciente; titular, `ADMIN` isolado e secretaria nunca recebem o item.
- A página `/painel/documentos` usa `requirePatientDocumentPage()` (`src/server/auth/guards.ts`), que nega por padrão via `patient.document` com `patientUserId: actor.userId` derivado da sessão e redireciona para `/painel`. Nenhum `patientId` é aceito de query, rota ou corpo.
- Upload e download só ocorrem por `POST /api/paciente/documents` e `GET /api/paciente/documents/[id]/download`, que revalidam sessão e `patient.document` e derivam o titular de `Patient.userId = actor.userId`; documento de terceiro responde `404`, equipe responde `403`.
- Cobertura: `tests/role-matrix.test.mjs`, `tests/panel-access.test.mjs`, `tests/patient-documents-ui.test.mjs`, `tests/clinical-foundation.test.mjs` e `tests/e2e/patient-documents.spec.ts` (positivos do paciente e negativas de titular/secretaria em navegação, página e API).
- **Leitura clínica do cofre (médico responsável):** `listPatientDocumentsForDoctor` e `openPatientDocumentForDoctor` (`src/modules/clinical/documents-store.ts`) exigem `clinical.read` (exclusivo de `DOCTOR`). A listagem de metadados fica em `/api/clinical/patients/[patientId]/documents`; o download do conteúdo em `/api/clinical/documents/[id]/download` exige ainda sessão fresca do Gate G4-A (`Session.clinicalStepUpAt` dentro de 15 minutos) e audita `PRIVATE_DOCUMENT_DOWNLOADED`/`PRIVATE_DOCUMENT_DOWNLOAD_DENIED` com `source: DOCTOR_DOCUMENT_DOWNLOAD`, sem PII nem texto clínico. A seção “Documentos privados do paciente” aparece em `/painel/prontuarios` somente com paciente selecionado e não cria item de navegação novo. `SECRETARY`, `ADMIN` isolado e `PATIENT` recebem `403` nas duas rotas.
- Cobertura da leitura clínica: `tests/clinical-documents-doctor.test.mjs` e `tests/e2e/patient-documents.spec.ts` (positivo do médico com step-up e negativas de secretaria e paciente).

## Verificação
Atualizar os testes para confirmar que a conta titular vê uma única navegação profissional sem itens duplicados, acessa as funções explicitamente concedidas e que o portal do paciente permanece isolado. Manter testes negativos para acesso cruzado entre pacientes e para funções não concedidas à equipe. Para a matriz RBAC planejada das próximas fases clínicas (Fases 6A–6F, onde `ROLES.DOCTOR` permanece obrigatório para prontuários, receitas e teleconsulta, sem herança de `ADMIN` nem acesso clínico para `SECRETARY`), consulte `docs/ROADMAP_CLINICAL.md`.

## Resumo clínico longitudinal e vínculo com a consulta implementados (Fase 6A, 18/12/2026 — branch `feat/fase6-onda1`)

- **Resumo clínico do paciente (`PatientClinicalSummary`):** `openPatientClinicalSummary` e `savePatientClinicalSummary` (`src/modules/clinical/summary-store.ts`) exigem `clinical.read`/`clinical.write` (exclusivo de `DOCTOR`) e sessão fresca do Gate G4-A nas duas operações. `GET/PATCH /api/clinical/patients/[patientId]/summary` respondem `403` para `SECRETARY`, `ADMIN` isolado e `PATIENT`. O paciente é conferido no banco (`Patient.id`) e o ator precisa ser o médico titular; nenhuma identidade de paciente vem do cliente. Campos fixos: `alergias`, `comorbidades`, `medicacoesContinuas`, `alertasClinicos`. Não há exclusão e a versão otimista impede sobrescrita silenciosa (`version: 0` cria o primeiro resumo).
- **Vínculo prontuário ↔ consulta:** `POST /api/clinical/encounters` aceita `appointmentId` UUID opcional; a consulta precisa existir, ser do paciente informado e da agenda do médico da sessão (`404 APPOINTMENT_NOT_FOUND` caso contrário). Um prontuário por consulta (índice único já existente): repetir a chamada devolve o prontuário existente com `200` e `reused: true`; conflito concorrente responde `409 APPOINTMENT_CONFLICT`. O atalho “Abrir prontuário” da agenda continua restrito a `DOCTOR` e o botão contextual “Novo prontuário da consulta” aparece apenas na página já protegida por `clinical.read`.
- Cobertura: `tests/clinical-summary.test.mjs`, `tests/clinical-encounters.test.mjs`, `tests/e2e/clinical-record.spec.ts` e `tests/e2e/clinical-record-flow.spec.ts` (positivos do titular e negativas de secretaria/paciente em página e API).

## Cópia integral do prontuário (Fase 6A, 18/12/2026 — branch `feat/fase6-onda1`)

- **Cópia integral do prontuário:** `buildPatientRecordExport` (`src/modules/clinical/record-export.ts`) exige `clinical.read` (exclusivo de `DOCTOR`) e sessão fresca do Gate G4-A em `GET /api/clinical/patients/[patientId]/export`. `SECRETARY`, `ADMIN` isolado e `PATIENT` recebem `403`; sem sessão fresca a resposta é `403 STEP_UP_REQUIRED`. O médico vem da sessão (`Doctor.userId`) e o paciente é conferido no banco (`Patient.id`), incluindo apenas prontuários da agenda do médico da sessão; nenhum `patientId` de titularidade vem do cliente.
- A cópia reúne resumo clínico longitudinal, prontuários com adendos e os documentos privados (metadados sempre e conteúdo embutido como `data:` URI dentro do orçamento de 3 MiB/20 arquivos; sem `storageKey`, sem nome original de arquivo, sem contato) e é entregue como anexo HTML com `nosniff` e `private, no-store`, auditada como `PATIENT_RECORD_EXPORTED` sem texto clínico. A leitura do arquivo do cofre exige a mesma sessão fresca do Gate G4-A e confere `sha256`/tipo detectado (`409 INTEGRITY_MISMATCH` em divergência); documentos acima do orçamento ou com arquivo ausente ficam apenas com metadados e motivo explícito.
- A seção “Cópia integral do prontuário” (`src/components/clinical/record-export-button.tsx`) aparece em `/painel/prontuarios` somente com paciente selecionado, já sob `clinical.read`; não cria item de menu nem módulo novo em `PANEL_MODULES`, e retoma o download por `ClinicalStepUpForm` quando o servidor responde `STEP_UP_REQUIRED`.
- Cobertura: `tests/clinical-export.test.mjs`, `tests/e2e/clinical-record-flow.spec.ts` (positivo do titular com step-up) e `tests/e2e/clinical-record.spec.ts` (negativas `403` de secretaria e paciente).

## Contatos de apoio do paciente (Fase 6A, 18/12/2026 — branch `feat/contatos-apoio`)

- **Permissão própria:** `patient.support-contact` é exclusiva de `PATIENT` e só é concedida quando o titular derivado no servidor coincide com o ator (`patientUserId: actor.userId`). `DOCTOR`, `ADMIN` isolado, `SECRETARY` e paciente de terceiros são negados pela política (`src/modules/access/policy.mjs`).
- **Rotas do paciente:** `GET/POST /api/paciente/support-contacts` e `POST /api/paciente/support-contacts/[id]/revoke` exigem sessão válida, origem canônica nas mutações, Zod `.strict()`, corpo limitado, rate limit `patient:support-contacts-write` (10/min por ator) e respondem com `Cache-Control: no-store`. Nenhum `patientId` é aceito do cliente.
- **Leitura clínica:** o médico não acessa as rotas do paciente; ele vê apenas os contatos **ativos** (nunca revogados) por dentro do resumo clínico (`GET /api/clinical/patients/[patientId]/summary`, sob `clinical.read` e sessão fresca do Gate G4-A) e da cópia integral (`GET /api/clinical/patients/[patientId]/export`).
- **Consentimento e revogação:** o registro exige `consentAccepted: true` e a versão vigente do texto; a revogação é aditiva (`revokedAt`/`revokedByUserId`, sem exclusão física) e versionada. O contato revogado permanece apenas no histórico do titular.
- **UI:** módulo `Contatos de apoio` no portal do paciente (`/painel/contatos-apoio`, `src/components/clinical/patient-support-contacts.tsx`), fora da barra inferior mobile e ausente de toda a navegação profissional. Cobertura: `tests/support-contacts.test.mjs`.

## Documentos clínicos emitidos para impressão (Fase 6B, 18/12/2026 — branch `feat/fase6b-imprimivel`)

- **Sem permissão nova:** a 6B reutiliza `clinical.read`/`clinical.write` (exclusivo de `DOCTOR`) para emitir, listar metadados e imprimir, e `patient.document` (exclusivo de `PATIENT` com titularidade da sessão) para o titular listar metadados e baixar os próprios documentos emitidos. Nenhum papel novo e nenhuma concessão por nome, e-mail ou condição de “dono”.
- **Rotas do médico:** `POST/GET /api/clinical/issued-documents` e `GET /api/clinical/issued-documents/[id]/print` exigem sessão válida, `clinical.read`/`clinical.write`, origem canônica na mutação, corpo limitado, Zod `.strict()` e rate limits próprios (`clinical:issued-document-create` 30/min, `clinical:issued-document-list` 120/min, `clinical:issued-document-print` 60/min). Emitir e imprimir exigem sessão fresca do Gate G4-A (`403 STEP_UP_REQUIRED` sem ela). `SECRETARY`, `ADMIN` isolado e `PATIENT` recebem `403`.
- **Rotas do paciente:** `GET /api/paciente/issued-documents` e `GET /api/paciente/issued-documents/[id]/download` revalidam sessão e `patient.document` e derivam o titular de `Patient.userId = actor.userId`; documento de terceiro responde `404` com auditoria `ISSUED_DOCUMENT_DOWNLOAD_DENIED`, equipe responde `403`. Nenhum `patientId` vem do cliente.
- **UI:** módulo `issued-documents` (`/painel/documentos-emitidos`, exclusivo de `DOCTOR`, `mobilePriority: null`) com seletor de paciente e a seção “Documentos emitidos” (`src/components/clinical/issued-document-workspace.tsx`), cartão/atalho em `/painel/prontuarios?paciente=<id>` e atalho `Emitir documento` no painel da consulta da Agenda (`AppointmentInspectDrawer`, sob a mesma condição de `DOCTOR`); seção “Documentos emitidos pelo consultório” no portal (`/painel/documentos`, `src/components/clinical/patient-documents-workspace.tsx`). Cobertura: `tests/issued-documents.test.mjs`, `tests/panel-access.test.mjs` e `tests/e2e/issued-documents.spec.ts`.


---

## Diretório de pacientes (Fase 7, 18/12/2026 — `main`)

- **Sem permissão nova:** o diretório usa a mesma regra operacional da agenda (`appointment.write` com `doctorUserId` para `DOCTOR` ou `clinicOperation` para `SECRETARY`). `ADMIN` isolado e `PATIENT` nunca operam o diretório; a página redireciona para `/painel` via `requirePatientDirectoryPage()` (`src/server/auth/guards.ts`).
- **Módulo `patients`:** `/painel/pacientes`, grupo `Atendimento`, `roles: [DOCTOR, SECRETARY]`, `mobilePriority: 3`, ícone `patients`. Entra na sidebar, no drawer mobile e na barra inferior (`Início · Agenda · Pacientes`). Não cria item para `ADMIN` isolado nem para o portal do paciente.
- **Leitura sem dado clínico:** `listPatientDirectory`, `getPatientDetail` e `searchPatientsForPalette` (`src/modules/patients/patient-directory-store.ts`, `server-only`) projetam apenas identificação mínima, próxima consulta/consultas recentes com status e modalidade, contadores e solicitações pendentes do médico da sessão. Nenhum prontuário, documento, conteúdo criptografado, contato de apoio ou dado de terceiros.
- **Rotas:** `GET /api/medico/patients?q=` (busca curta da paleta ⌘K; rate limit `scheduling:patient-search` 120/min; allowlist `id`/`name`/`email`; `Cache-Control: no-store`) e `GET /api/medico/patients/[id]` (ficha operacional; `id` UUID; rate limit `scheduling:patient-detail` 120/min; `no-store`; `403` para `ADMIN`/`PATIENT`, `404` para inexistente). O `POST /api/medico/patients` de cadastro permanece inalterado.
- **Clínico continua exclusivo do médico:** a ficha e a tabela só renderizam atalhos “Ver prontuários”, “Emitir documento” e a seção de metadados de prontuários quando `canReadClinical` (`DOCTOR`); a abertura do prontuário segue exigindo `clinical.read` + reautenticação em `/painel/prontuarios/[id]`, e a lista de metadados usa `GET /api/clinical/encounters` (exclusivo de `DOCTOR`).
- **Cobertura:** `tests/patient-directory.test.mjs`, `tests/panel-access.test.mjs` e `tests/e2e/patient-directory.spec.ts`.

