# Rotas implementadas

> **Estado em 18/12/2026 (Marcos 1 a 5 + desfechos operacionais + configurações institucionais + Fases 6A/6C em branch):** todas as rotas públicas, editoriais, administrativas, de configurações institucionais, de conta, ativação inicial única, operacionais de agenda e clínicas 6A/6C listadas abaixo (60 arquivos de rota no App Router — **24 páginas e 36 route handlers** —, com `/tratamentos/[slug]` servindo 4 páginas estáticas, além de 2 metadata routes `robots.txt` e `sitemap.xml`: 65 entradas nesta tabela) — bem como todos os redirecionamentos permanentes `308` (`/conta`, `/admin`, `/paciente`, `/medico/agenda`, `/medico/conteudos*`) — estão implementadas, protegidas no servidor e validadas por testes unitários, aceites HTTP e Playwright em desktop e mobile. As rotas clínicas (`/painel/prontuarios*`, `/painel/documentos`, `/api/clinical/*` e `/api/paciente/documents*`) vivem apenas na branch `feat/fase6-onda1`, sem merge nem deploy.

| Rota | Estado |
| --- | --- |
| / | Home dinâmica (`force-dynamic`); os artigos da seção “Leituras educativas” vêm de `listPublicArticles()` (mesma fonte de `/blog`, do sitemap e de `/api/articles`), com estado vazio explícito quando não há publicação |
| /sobre | Apresentação dinâmica (`force-dynamic`); exibe titulação (`Psiquiatra` / `Pós Graduado em Psiquiatria`), CRM/RQE e minibiografia configurados no painel ou aviso transparente quando em branco |
| /tratamentos | Hub educativo |
| /tratamentos/ansiedade | Conteúdo educativo |
| /tratamentos/depressao | Conteúdo educativo |
| /tratamentos/tdah-adultos | Conteúdo educativo |
| /tratamentos/transtorno-bipolar | Conteúdo educativo |
| /consulta-online | Preparação e limites da modalidade |
| /agendar | Entrada pública para o painel protegido ou primeiro contato; sem formulário ou reserva pública |
| /contato | Informações dinâmicas (`force-dynamic`); exibe canais, endereço e horários configurados no painel ou aviso transparente quando em branco |
| /privacidade | Transparência sobre dados, acesso e limites atuais (`force-dynamic`); publica canal oficial LGPD configurado no painel ou aviso de confirmação |
| /blog | Índice dinâmico (`force-dynamic`) com busca e categorias |
| /blog/[slug] | Artigo publicado dinâmico (`force-dynamic`); rascunhos retornam 404 |
| /api/articles | Lista pública dinâmica (`force-dynamic`, `Cache-Control: no-store`) de metadados; sem escrita |
| /login | Entrada ativa em Produção para validação controlada (renderização dinâmica em servidor; exibe atalho para `/primeiro-acesso` exclusivamente quando o banco possui zero contas) |
| /primeiro-acesso | Ativação única protegida da conta titular (`DOCTOR` + `ADMIN`) mediante chave privada do ambiente (`INITIAL_SETUP_TOKEN` ou `BETTER_AUTH_SECRET`); bloqueada permanentemente após o primeiro uso |
| /api/setup/owner | POST único protegido em tempo constante (SHA-256 + `timingSafeEqual`), senha mínima de 12 caracteres, `pg_advisory_xact_lock`, seed automático dos 4 serviços clínicos e bloqueio `409` definitivo após 1 conta criada |
| /painel | Visão geral do dashboard autenticado. `src/app/painel/layout.tsx` fornece a casca e `src/app/painel/error.tsx` fornece o contorno de erro seguro compartilhado pelas rotas `/painel/*` |
| /painel/acompanhamento | Próximos atendimentos, histórico recente com estados exatos (`Concluído`, `Ausência registrada`, `Cancelado`, `Aguardando registro`), solicitação de horário do catálogo e cancelamento do próprio atendimento |
| /painel/administracao | Painel administrativo editorial e de acesso operacional da equipe de secretaria; exige `settings.manage`, sem dados clínicos, agenda ou pacientes |
| /painel/administracao/configuracoes | Configurações institucionais do site (toggle `Psiquiatra` ↔ `Pós Graduado em Psiquiatria`, CRM/RQE, minibiografia, canais de contato e canal oficial LGPD D1); exige `settings.manage`, sem dados clínicos |
| /painel/documentos | Cofre privado do paciente (Fase 6C): lista e envia os próprios documentos (PDF/JPEG/PNG até 10 MiB) e baixa por endpoint autenticado; `requirePatientDocumentPage()` (`patient.document`, somente `PATIENT`, titularidade da sessão); equipe e titular redirecionam para `/painel`; `loading.tsx` com skeleton — Fase 6C |
| /painel/conta | Perfil, troca de senha e encerramento de outros acessos; sem acesso clínico |
| /api/auth/[...all] | Better Auth GET/POST; habilitado por `AUTH_ENABLED` após provisionamento e responde 503 quando não configurado |
| /api/account/sessions/revoke-others | POST próprio, protegido e auditado; preserva a sessão atual |
| /api/account/password | POST próprio para troca de senha, protegido por senha atual, limite e auditoria |
| /painel/conteudos | Lista editorial; sessão DOCTOR/ADMIN |
| /painel/conteudos/novo | Criação de rascunho protegido |
| /painel/conteudos/[id] | Editor, versão e workflow protegido |
| /painel/agenda | Agenda clínica gráfica e interativa protegida para médico/secretaria (`Semana` 5/7 dias, `Dia` e `Mês` + `DataTable` sincronizada), com faixas visuais de expediente/bloqueio/turno extra, linha do tempo atual, barra de ocupação diária, passos de encaixe `15m/30m/60m`, *drag-to-create* por ponteiro (agendar/bloquear/abrir turno extra), *drag-and-drop* de consultas e solicitações com validação semântica de conflito, *drag-to-move* e *drag-to-resize* de bloqueios/aberturas extras, dock de pacientes arrastáveis (`Arrastar paciente`), botão `Próxima vaga`, filtros de camadas, fila de solicitações, cadastro mínimo de pacientes e registro auditado de desfecho pós-início |
| /api/admin/staff | GET/POST protegido (`settings.manage`) para listar e provisionar contas operacionais `SECRETARY` (senha >= 12 caracteres, sem consultar pacientes/agenda) |
| /api/admin/settings | GET/PATCH protegido (`settings.manage`) para ler e atualizar `ClinicSettings` com origem canônica, controle otimista de versão (`409`), rate limit, auditoria `CLINIC_SETTINGS_UPDATED` e revalidação pública |
| /api/admin/articles | GET/POST editorial protegido |
| /api/admin/articles/[id] | GET/PATCH editorial protegido |
| /api/admin/articles/[id]/transition | Transições auditadas do workflow |
| /api/medico/patients | POST protegido (`appointment.write`, restrito a `DOCTOR` e `SECRETARY`) para cadastrar acesso mínimo de `PATIENT` sem dados clínicos |
| /api/medico/agenda | GET protegido da janela operacional (padrão `-14d .. +45d` ou `?from=YYYY-MM-DD&to=YYYY-MM-DD` validado até 93 dias) |
| /api/medico/appointments | POST protegido, transacional e idempotente |
| /api/medico/appointments/[id] | PATCH protegido de reagendamento com versão |
| /api/medico/appointments/[id]/cancel | POST protegido de cancelamento (recusa 409 se já finalizada) |
| /api/medico/appointments/[id]/outcome | POST protegido de desfecho (`COMPLETED` ou `NO_SHOW`) pós-início com versão |
| /api/medico/availability | POST protegido de regra ou exceção |
| /api/medico/availability/[id] | PATCH protegido (`DOCTOR` exclusivo, origem canônica, Zod `.strict()`, lock por médico, auditoria `AVAILABILITY_EXCEPTION_UPDATED`) para mover/redimensionar exceção; DELETE protegido e auditado |
| /api/paciente/appointment-requests | POST protegido de solicitação pendente, com `Idempotency-Key` |
| /api/paciente/appointment-requests/[id]/withdraw | POST protegido de retirada da própria pendência, com versão |
| /api/paciente/appointments/[id]/cancel | POST protegido de cancelamento do próprio atendimento confirmado |
| /api/medico/appointment-requests | GET protegido da fila de solicitações pendentes |
| /api/paciente/documents | GET protegido (lista os próprios documentos do paciente) e POST protegido (`multipart/form-data`, origem canônica, limite de 10 MiB, MIME + magic bytes `application/pdf`/`image/jpeg`/`image/png`, rate limit, allowlist de resposta) — Fase 6C, branch `feat/fase6-onda1` |
| /api/paciente/documents/[id]/download | GET protegido do próprio documento (anexo, `nosniff`, `private, no-store`, auditoria `PRIVATE_DOCUMENT_DOWNLOADED`); documento de terceiro responde 404 — Fase 6C |
| /api/medico/appointment-requests/[id]/approve | POST protegido; aprova e cria a consulta na mesma transação |
| /api/medico/appointment-requests/[id]/reject | POST protegido; recusa a solicitação preservando o registro |
| /api/clinical/step-up | POST protegido do médico (`clinical.read` exclusivo de `DOCTOR`): origem canônica, senha atual verificada pelo Better Auth, rate limit de 5 tentativas/15 min e marcação apenas da sessão atual (`Session.clinicalStepUpAt`) para o reforço de autenticação do Gate G4-A. Nenhum usuário, sessão ou marcação vem do cliente — Fase 6A, branch `feat/fase6-onda1` |
| /api/clinical/encounters | GET (`?patientId=` UUID validado, `clinical.read`) lista os prontuários do paciente; POST (`clinical.write`, origem canônica, corpo ≤ 1 KiB, Zod `.strict()`) cria rascunho com o médico derivado da sessão; `appointmentId` UUID opcional vincula o prontuário à consulta do paciente na agenda do médico (consulta ausente/estranha → `404 APPOINTMENT_NOT_FOUND`) e, se a consulta já tem prontuário, devolve o existente com `200` e `reused: true` (vínculo idempotente; conflito concorrente → `409 APPOINTMENT_CONFLICT`). Rate limit por ator, resposta por allowlist com `Cache-Control: no-store` — Fase 6A |
| /api/clinical/encounters/[id] | GET abre o prontuário exigindo sessão fresca (G4-A); PATCH salva rascunho (`IN_PROGRESS`) com `version` otimista e corpo ≤ 128 KiB, Zod `.strict()` nos quatro blocos fixos. Erros estáveis sem detalhe interno (`STEP_UP_REQUIRED`, `VERSION_CONFLICT`, `IMMUTABLE_ENCOUNTER`, `INTEGRITY_MISMATCH` etc.) — Fase 6A |
| /api/clinical/encounters/[id]/finalize | POST finaliza o prontuário (`FINALIZED` imutável) com `version` otimista, origem canônica e sessão fresca — Fase 6A |
| /api/clinical/encounters/[id]/addendums | POST registra adendo aditivo em prontuário finalizado (≤ 8.000 caracteres), origem canônica e sessão fresca — Fase 6A |
| /api/clinical/patients/[patientId]/documents | GET protegido do médico (`clinical.read` exclusivo de `DOCTOR`): lista apenas metadados (tipo, tamanho, origem e data) dos documentos privados do paciente, com `patientId` UUID validado, rate limit e `Cache-Control: no-store`; nunca expõe `storageKey` nem conteúdo — Fase 6C, branch `feat/fase6-onda1` |
| /api/clinical/patients/[patientId]/summary | GET (`clinical.read`, sessão fresca do Gate G4-A, UUID validado, rate limit `clinical:patient-summary-read` 120/min) e PATCH (`clinical.write`, origem canônica, corpo ≤ 16 KiB, Zod `.strict()`, `version` inteira ≥ 0, rate limit `clinical:patient-summary-write` 30/min): resumo clínico longitudinal do paciente com campos fixos (alergias medicamentosas, comorbidades clínicas, medicações contínuas em uso e alertas clínicos), cifrado em AES-256-GCM com AAD do próprio registro e versão otimista (`version: 0` cria; divergência → `409 VERSION_CONFLICT`). `no-store`, auditoria `CLINICAL_SUMMARY_OPENED`/`CLINICAL_SUMMARY_UPDATED` sem texto clínico — Fase 6A, branch `feat/fase6-onda1` |
| /api/clinical/patients/[patientId]/export | GET protegido do médico (`clinical.read` exclusivo de `DOCTOR` + sessão fresca do Gate G4-A, `403 STEP_UP_REQUIRED` sem ela): gera a **cópia integral do prontuário** em HTML autocontido e imprimível (resumo clínico longitudinal, prontuários com adendos e documentos privados — metadados sempre e conteúdo embutido como `data:` URI, imagens em `<img>` e PDFs em link de download offline, dentro do orçamento de 3 MiB e 20 arquivos, com motivo explícito quando não embutido; sem `storageKey`, sem nome original de arquivo e sem contato), com `patientId` UUID validado, rate limit `clinical:patient-export` 10/min, `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store` e auditoria `PATIENT_RECORD_EXPORTED` sem texto clínico; falha fechado sem chave (`503`), em divergência de integridade do prontuário ou do arquivo do cofre (`409 INTEGRITY_MISMATCH` — SHA-256 e tipo detectado conferidos) — Fase 6A, branch `feat/fase6-onda1` |
| /api/clinical/documents/[id]/download | GET protegido do médico (`clinical.read` + sessão fresca do Gate G4-A): entrega o documento privado do paciente como anexo (`nosniff`, `private, no-store`) e audita `PRIVATE_DOCUMENT_DOWNLOADED`; documento inexistente responde 404 sem revelar recurso e sem sessão fresca responde 403 `STEP_UP_REQUIRED` — Fase 6C, branch `feat/fase6-onda1` |
| /painel/prontuarios | Lista de prontuários por paciente; `requirePermissionPage(PERMISSIONS.CLINICAL_READ)` (exclusivo de `DOCTOR`); seleção de paciente sem dados clínicos na lista; seção “Resumo clínico do paciente” lida sob demanda com reautenticação e `?consulta=<appointmentId>` que abre ou cria o prontuário vinculado à consulta da agenda; `loading.tsx` escopado no route group `(lista)` — Fase 6A |
| /painel/prontuarios/[id] | Editor do Prontuário Eletrônico: exige reautenticação recente (Gate G4-A) antes de exibir conteúdo, salva rascunho com versão, finaliza com confirmação contextual (`FINALIZED` somente leitura) e registra adendos; sem `loading.tsx` acima da rota para preservar o `404` real de `notFound()` — Fase 6A |
| /api/health | Saúde da aplicação, não verifica banco |
| /robots.txt | Metadata route dinâmica (`src/app/robots.ts`): permite `/`, bloqueia `/painel`, `/api/`, `/login` e `/primeiro-acesso` e publica `Host` + `Sitemap` apenas quando há origem canônica válida (`BETTER_AUTH_URL`, ou `http://localhost:3000` fora de Produção). É orientação de rastreamento, não controle de acesso |
| /sitemap.xml | Metadata route dinâmica (`src/app/sitemap.ts`): rotas institucionais públicas + artigos `PUBLISHED` não futuros via `listPublicArticles`; nunca lista `/painel`, `/api/*`, `/login` ou `/primeiro-acesso`; sem origem canônica (Produção mal configurada) ou em falha de banco, não derruba a rota |
| /api/dev/reload | Stream SSE (`text/event-stream`) exclusivamente de desenvolvimento local (`NODE_ENV === "development"` e `VERCEL_ENV !== "production"`) para auto-reload ao salvar arquivos fora do Fast Refresh (sem caminhos, segredos ou PII); responde `404` em Produção |

Rotas anteriores (`/admin`, `/conta`, `/paciente`, `/medico/agenda`, `/medico/conteudos[/novo|/:id]`) respondem redirecionamento permanente (308) para o equivalente em `/painel/*`, definido em `next.config.mjs`; o redirecionamento não concede acesso, pois cada página nova mantém o guard server-side. As APIs `/api/medico/*`, `/api/paciente/*` e `/api/admin/*` não mudaram.

O protótipo `/demonstracao.html` foi removido e deve retornar 404. A **Fase 6A (Prontuário Eletrônico Psiquiátrico)** está implementada em código na branch `feat/fase6-onda1` (`/painel/prontuarios`, `/painel/prontuarios/[id]`, `/api/clinical/encounters*` e `/api/clinical/patients/[patientId]/summary`), com resumo clínico longitudinal vigiado por reautenticação, vínculo idempotente do prontuário com a consulta da agenda, atalho contextual “Abrir prontuário” no `AppointmentInspectDrawer` apenas para `DOCTOR` e a **cópia integral do prontuário** (`GET /api/clinical/patients/[patientId]/export`) em HTML autocontido, entregue por download autenticado com sessão fresca. A **Fase 6C (cofre privado do paciente)** também está implementada na mesma branch: API `/api/paciente/documents*` e UI `/painel/documentos` para o paciente titular, com armazenamento privado e download autenticado. Prescrições, mensagens clínicas, teleconsulta e demais módulos clínicos continuam ausentes e possuem arquitetura, *Gates* LGPD/CFM e sequenciamento documentados em `docs/ROADMAP_CLINICAL.md` (Fases 6B–6F). A área do paciente projeta somente rótulo do serviço, modalidade, estado e horário das próprias consultas. Slugs de tratamento desconhecidos retornam 404.

---

## Navegação atual — diretriz de apresentação

As rotas canônicas existentes permanecem como fonte da verdade técnica até que uma migração seja necessária. A UI deve apresentar uma Área profissional única para o titular médico/admin e um Portal do paciente separado. Não expor `/admin` e `/medico/*` como dois painéis independentes para a mesma pessoa. Se rotas legadas distintas continuarem existindo, elas podem permanecer como destinos técnicos protegidos, mas devem ser agrupadas na mesma shell profissional e não gerar navegação duplicada.

Qualquer consolidação de paths exige mapear links internos, redirects, APIs, testes e deep links antes de alterar. Ver `docs/UX_NAVIGATION.md`.
