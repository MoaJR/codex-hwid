# Roadmap Clínico e Operacional — Próximas Fases (Fase 6)

**Documento de arquitetura e planejamento de evolução — Atualizado em 17/12/2026.**

> **Status atual:** Análise completa documentada para guiar os próximos ciclos de implementação. Conforme `.clinerules/05-security-privacy-lgpd.md`, `docs/PRIVACY.md` e `docs/SECURITY.md`, **nenhuma tabela, tela ou API de dados sensíveis de saúde foi aberta prematuramente neste marco**; cada submódulo abaixo deve ser ativado somente após o cumprimento dos respectivos *Gates* regulatórios e técnicos (Seção 2), mantendo `implemented: false` em `PANEL_MODULES` até a entrega validada de ponta a ponta.

---

## 1. Premissas Inegociáveis do Produto

1. **Consultório único (não SaaS, não multi-tenant):** toda a arquitetura serve exclusivamente à operação clínica do **Dr. Douglas Vaz**. Não criar organizações, múltiplos médicos, planos de assinatura, multi-clínicas ou faturamento de convênios multi-prestador.
2. **Conta única do titular com separação estrita de escopos no servidor:** o Dr. Douglas Vaz acumula `DOCTOR` + `ADMIN` em uma única conta e opera uma única **Área profissional** (`/painel`), sem alternador de papel. Contudo, na camada `src/modules/access/policy.mjs`, todas as permissões clínicas (`clinical.*`, `prescription.*`, `telehealth.doctor`) devem exigir explicitamente `ROLES.DOCTOR` — **jamais conceder acesso clínico a `SECRETARY` nem por herança a `ADMIN` isolado**.
3. **Isolamento absoluto do Portal do Paciente:** toda leitura ou download clínico/documental do paciente deriva exclusivamente de `Patient.userId === actor.userId` validado na sessão do servidor, sem aceitar `patientId` do cliente e projetando apenas documentos explicitamente liberados pelo médico para o titular.

---

## 2. Gates Obrigatórios Antes de Iniciar Dados de Saúde (G1–G4)

Antes de aplicar a primeira migration da Fase 6A em Produção e operar com dados reais de saúde:

- **Gate G1 — Fechamento de D1 e aprovação de D7:**
  - Preencher em Produção (`/painel/administracao/configuracoes`) o canal oficial LGPD do titular (**D1**), CRM/RQE e canais institucionais para publicação automática em `/privacidade`, `/sobre` e `/contato`.
  - Aprovar por escrito a decisão **D7** (retenção de 5 anos para `AppointmentRequest` recusadas, retiradas e expiradas em `docs/PRIVACY.md` e `docs/DECISIONS.md`).
- **Gate G2 — Aditivo LGPD para Dados Pessoais Sensíveis de Saúde (Art. 11, II, 'f'):**
  - Atualizar `docs/PRIVACY.md` e `/privacidade` documentando a base legal de **tutela da saúde, exclusivamente, em procedimento realizado por profissionais de saúde**, categorias tratadas, criptografia em camada de aplicação, operadores adicionais (D4) e procedimento de portabilidade/cópia integral de prontuário mediante solicitação autenticada do titular.
  - Garantir que `AuditEvent`, logs da Vercel e mensagens de erro continuem **100% livres de texto clínico, CID, medicamentos ou nomes de exames** (registrando apenas ação, `actorUserId`, `subjectUserId`, `resourceType` e `resourceId` UUID).
- **Gate G3 — Conformidade CFM e Assinatura Digital ICP-Brasil:**
  - **Prontuário (Resolução CFM nº 1.821/2007 e Lei nº 13.787/2018):** guarda mínima de **20 anos** a partir do último registro (já alinhada a D3), integridade verificável (SHA-256), autoria/carimbo temporal e proibição de edição destrutiva ou exclusão após assinatura/fechamento do atendimento (retificações apenas por adendo vinculado).
  - **Documentos médicos digitais (Lei nº 14.063/2020 e Resolução CFM nº 2.299/2021):** receitas, atestados, relatórios e pedidos de exames emitidos eletronicamente exigem **assinatura digital qualificada ICP-Brasil** (certificado A1/A3 em nuvem do médico — ex.: Vidaas, BirdID — ou integração com plataforma homologada como Memed / Validador Nacional ITI-CFM). É expressamente vedado criar "assinatura eletrônica caseira" (`docs/SECURITY.md`).
  - **Telemedicina (Resolução CFM nº 2.314/2022):** exige registro de Termo de Consentimento Livre e Esclarecido (TCLE) específico para telessaúde, identificação inequívoca e registro clínico no prontuário.
- **Gate G4 — Reforço de Autenticação para Escopo Clínico:**
  - Reavaliar a decisão de 25/10/2026 (remoção de 2FA) especificamente para operações clínicas sensíveis: adotar **Passkey / WebAuthn** ou segundo fator / reautenticação recente (`freshSession`) antes de abrir prontuário completo, exportar histórico ou assinar prescrição.

### 2.1 Status dos Gates em 17/12/2026 (G1–G4 liberados pelo responsável; desenvolvimento da Onda 1 autorizado)

| Gate | Status | Evidência / condição restante | Quem decide |
|---|---|---|---|
| **G1** | **Fechado para desenvolvimento** | D7 aprovada em 17/12/2026; D1 tem mecanismo publicado em `/painel/administracao/configuracoes` (checklist 3/3) e preenchimento pendente pelo titular — único bloqueio para operar com dado real em produção | Responsável (titular) |
| **G2** | **Fechado** | Aditivo LGPD de dados sensíveis (Art. 11, II, “f”) aprovado como D8 em 17/12/2026 (`docs/PRIVACY.md` §5); a seção pública em `/privacidade` entra junto da Fase 6A em operação | Aprovado pelo responsável |
| **G3** | **Fechado — revisado em 18/12/2026** | Storage privado: Vercel Blob (inalterado). Assinatura: **sem assinatura eletrônica** — documentos da 6B preenchidos no sistema, impressos e assinados/carimbados fisicamente (decisão de 18/12/2026; a escolha anterior de PDF/A + Vidaas/BirdID está supersedida). Credenciais apenas em segredo de ambiente | Responsável (envolve contrato/credenciais externas) |
| **G4** | **Fechado** | Opção A — reautenticação recente (*fresh session*) antes de abrir prontuário, exportar histórico ou assinar documento | Responsável |

> **Regra de avanço vigente (atualizada em 17/12/2026, `docs/DECISIONS.md`):** com G1–G4 liberados e autorização expressa do responsável, a Onda 1 pode ser desenvolvida em branch/PR com dados fictícios e PostgreSQL local. **Produção com dados reais de saúde continua bloqueada** até: (i) D1 preenchida pelo titular (checklist 3/3 e canal publicado em `/privacidade`); (ii) credenciais de operador (G3) contratadas e registradas apenas em segredo de ambiente; (iii) deploy autorizado pelo responsável. A guarda `tests/clinical-gates.test.mjs` volta a impedir escopo clínico se qualquer gate constar como **Aberto** e exige que `/privacidade` continue declarando ausência de prontuário enquanto a Fase 6A não estiver implementada no código.
>
> **Dossiê operacional (17/12/2026):** `docs/GATES_G1_G4.md` concentra a linha de base técnica verificada, o passo a passo de D1, o texto de D7, o aditivo LGPD (Art. 11, II, “f”) aprovado como D8, os comparativos de G3 e G4, os critérios de evidência e o formulário de decisão preenchido em 17/12/2026.

---

## 3. Análise Completa dos Novos Serviços e Arquitetura Proposta

### Fase 6A — Prontuário Eletrônico Psiquiátrico (PEP) e Anamnese Longitudinal
- **Valor clínico:** centralizar a evolução longitudinal do paciente diretamente conectada à consulta (`Appointment`) na agenda do Dr. Douglas Vaz, com estrutura específica para a prática psiquiátrica.
- **Modelagem e regras de domínio:**
  1. **`PatientClinicalSummary`:** alergias medicamentosas, comorbidades clínicas, medicações contínuas em uso, contatos de apoio autorizados pelo paciente e alertas clínicos discretos (`ROLES.DOCTOR` exclusivo).
  2. **`ClinicalEncounter`:** vinculado opcionalmente a `Appointment.id`, organizado em blocos estruturados:
     - *Anamnese e evolução longitudinal* (Queixa principal, HDA, antecedentes psiquiátricos/familiares, sono, rotina e estressores);
     - *Exame do Estado Mental (EEM)* estruturado (apresentação, atitude, consciência, orientação, atenção, memória, sensopercepção, pensamento — curso/forma/conteúdo —, humor/afeto, psicomotricidade e juízo crítico/insight);
     - *Hipóteses diagnósticas* (CID-10 / CID-11 opcional, restrito ao médico);
     - *Conduta e plano terapêutico*.
  3. **Imutabilidade regulatória (CFM 1.821/2007):** transição `IN_PROGRESS` (rascunho com versão otimista) → `FINALIZED` (grava `finalizedAt`, `contentSha256` e bloqueia `UPDATE`/`DELETE` destrutivos; complementações posteriores criam exclusivamente `ClinicalEncounterAddendum` aditivo com carimbo temporal UTC).
- **Criptografia de envelope:** cifragem server-only `AES-256-GCM` sobre campos narrativos antes da gravação no PostgreSQL (`CLINICAL_ENCRYPTION_KEY` + `keyVersion`).
- **Superfície de UI:** módulo `/painel/prontuarios` visível apenas para `DOCTOR` + atalho contextual `"Abrir prontuário"` no `AppointmentInspectDrawer` de `/painel/agenda`.

### Fase 6B — Receituário Digital, Controle Especial (Portaria 344/98), Atestados e Exames

> **Revisão de 18/12/2026 (decisão do responsável, `docs/DECISIONS.md`):** **não haverá assinatura eletrônica.** O médico preenche o documento no sistema, **imprime** e assina/carimba fisicamente. Ficam sem efeito a assinatura ICP-Brasil (Vidaas/BirdID), a integração Memed e o PDF/A assinado com QR de validação ITI/CFM descritos abaixo; o texto original permanece como histórico de planejamento. O escopo técnico da 6B passa a ser: formulários estruturados por tipo de documento, **documento imprimível** (HTML/layout de impressão, sem dependência de biblioteca de PDF), registro opcional do documento emitido em `PrivateDocument` com `kind: "ISSUED_DOCUMENT"` (tipo já suportado pelo DTO, pela lista do cofre do paciente, pela leitura clínica do médico e pela cópia integral) e nenhuma afirmação de validade eletrônica. As categorias documentais abaixo continuam válidas como referência de conteúdo.

- **Valor clínico:** emissão ágil durante ou logo após a consulta (presencial ou telemedicina), com entrega imediata do PDF assinado no Portal do Paciente e validade nacional em farmácias.
- **Categorias documentais (`ClinicalDocument` + `PrescriptionItem`):**
  - `SIMPLE_PRESCRIPTION`: receituário simples;
  - `CONTROLLED_C1`: receituário de controle especial branco em duas vias (antidepressivos, estabilizadores de humor, antipsicóticos, anticonvulsivantes — Portaria SVS/MS nº 344/1998, dispensável eletronicamente com assinatura ICP-Brasil e validação ITI/CFM);
  - `NOTIFICATION_B_A`: gestão e registro de numeração SNCR (Notificação de Receita Azul B1/B2 e Amarela A3, como benzodiazepínicos e psicoestimulantes para TDAH), observando rigorosamente as regras vigentes da ANVISA para talonário físico vs. piloto eletrônico SNCR;
  - `MEDICAL_CERTIFICATE`: atestado médico de comparecimento ou afastamento (**exibição de CID estritamente opcional e condicionada a flag explícita de autorização do paciente**, conforme Código de Ética Médica);
  - `EXAM_REQUEST`: solicitação de exames laboratoriais (ex.: litemia, TSH/T4L, perfil metabólico/hepático/renal, ECG) e neuroimagem;
  - `CLINICAL_REPORT`: laudo/relatório e encaminhamento interdisciplinar (psicoterapia, avaliação neuropsicológica).
- **Estratégia de assinatura ICP-Brasil (duas opções arquiteturais homologadas):**
  - *Opção 1 (Integração embarcada Memed / provedor de prescrição):* catálogo farmacêutico ANVISA atualizado, alertas de interação medicamentosa e assinatura ICP-Brasil integrada via SDK isolado em `src/providers/prescription/`.
  - *Opção 2 (Motor próprio de PDF/A + Certificado em Nuvem ICP-Brasil Vidaas/BirdID):* geração server-side de PDF compatível com o leiaute do Validador Nacional ITI/CFM (`validar.iti.gov.br`), QR Code de verificação e assinatura PAdES via OAuth ICP-Brasil do médico.

### Fase 6C — Cofre de Documentos Privados e Upload de Exames pelo Paciente
- **Valor clínico:** eliminar o tráfego de PDFs de exames e receitas por e-mail aberto ou WhatsApp pessoal.
- **Controles de segurança obrigatórios (`PrivateDocument`):**
  - Bucket 100% privado (ex.: S3 privado / Vercel Blob privado sem URL pública adivinhável);
  - Validação no servidor de tamanho máximo, tipo MIME permitido (`application/pdf`, `image/jpeg`, `image/png`) e assinatura binária (*magic bytes*), rejeitando HTML/SVG/executáveis (prevenção de Stored XSS);
  - Entrega exclusivamente por endpoint autenticado ou URL assinada efêmera (`<= 60s`) com `Content-Disposition: attachment`, `X-Content-Type-Options: nosniff` e gravação de `AuditEvent(DOCUMENT_DOWNLOADED)`.
  - Escopo bidirecional controlado: paciente faz upload de exames prévios vinculados à própria conta (`/painel/documentos`) e baixa receitas/atestados assinados pelo Dr. Douglas Vaz; `SECRETARY` não acessa laudos ou exames clínicos.

### Fase 6D — Telemedicina Integrada e Termo de Consentimento (CFM 2.314/2022)
- **Valor clínico:** conectar diretamente as consultas `Appointment.modality === "ONLINE"` já existentes na agenda a uma sala de vídeo segura dentro do próprio sistema.
- **Arquitetura proposta (`TelehealthConsent` + `TelehealthSession`):**
  - Aceite prévio e versionado do Termo de Consentimento Livre e Esclarecido (TCLE) de Telemedicina pelo paciente autenticado antes da entrada na sala;
  - Provedor WebRTC gerenciado com DPA e criptografia em trânsito (ex.: Daily.co ou LiveKit Cloud via `src/providers/telehealth/`), com atualização prévia da CSP restrita apenas aos domínios estritamente necessários da chamada;
  - Sala efêmera liberada somente na janela operacional da consulta (`startsAt - 15 min` até `endsAt + 30 min`), com visão lado a lado no desktop para o médico (vídeo + prontuário/receita) e **gravação desabilitada por padrão** (minimização LGPD).

### Fase 6E — Lembretes Operacionais Antiausência (`NO_SHOW`) e Recados Seguros
- **Valor operacional:** reduzir faltas e confirmações manuais sem expor dados sensíveis em notificações externas.
- **Controles de privacidade:**
  - Lembretes transacionais (`24h` e `2h` antes) por e-mail transacional (ex.: Resend/Postmark com DPA) ou WhatsApp Business API oficial;
  - **Zero dado clínico ou menção sensível no corpo/assunto da notificação** (apenas nome social/primeiro nome configurável, data/hora em `America/Sao_Paulo` e link para `/painel/acompanhamento`), protegendo a privacidade do paciente em telas bloqueadas;
  - Canal assíncrono interno para dúvidas administrativas (secretaria ↔ paciente) separado de orientações pós-consulta publicadas pelo médico.

### Fase 6F — Escalas Psiquiátricas Longitudinais e Recibos Particulares
- **Escalas psicométricas sob prescrição médica (`ClinicalScaleAssignment` + `ClinicalScaleResponse`):**
  - Substitui diários abertos não supervisionados por instrumentos clínicos validados (**PHQ-9**, **GAD-7**, **ASRS-18**, **MDQ**, **ISI**) liberados individualmente pelo Dr. Douglas Vaz para o paciente responder no Portal antes do retorno;
  - Cálculo determinístico dos escores e gráfico longitudinal de resposta terapêutica visível exclusivamente no prontuário do médico (`ROLES.DOCTOR`).
- **Gestão enxuta de recibos particulares (`BillingReceipt`):**
  - Registro operacional de pagamento particular por consulta (PIX / transferência / link externo via webhook idempotente, **sem nunca coletar ou armazenar número de cartão**);
  - Emissão e disponibilização no Portal do Paciente dos recibos médicos para reembolso em planos de saúde e conformidade com o **Receita Saúde** (Carnê-Leão).

---

## 4. Matriz RBAC Planejada para os Novos Serviços

| Recurso / Capacidade Planejada | Titular (`DOCTOR` + `ADMIN`) | `ADMIN` isolado (invariante técnico) | `SECRETARY` | `PATIENT` (próprio titular) |
|---|---|---|---|---|
| Prontuário Eletrônico Psiquiátrico (6A) | **Sim** (via `DOCTOR`) | **Não** | **Não** | Somente cópia/relatório formal emitido |
| Emissão de Receitas/Atestados (6B) — *revisada em 18/12/2026: impressão + assinatura/carimbo físico, sem assinatura eletrônica* | **Sim** (via `DOCTOR`) | **Não** | **Não** | Download dos próprios documentos (quando registrados como `ISSUED_DOCUMENT`) |
| Cofre de Exames e Documentos Privados (6C) | **Sim** (via `DOCTOR`) | **Não** | **Não** | Upload de exames próprios e download próprio |
| Sala de Teleconsulta (6D) | **Sim** (via `DOCTOR`) | **Não** | Não entra na sala clínica | Somente na própria consulta `ONLINE` após TCLE |
| Confirmação de presença / Lembretes (6E) | **Sim** | Config. técnica | **Sim** (status operacional) | Confirmação própria |
| Escalas Psiquiátricas Prescritas (6F) | Prescreve e vê curva clínica (`DOCTOR`) | **Não** | **Não** | Responde questionário atribuído a si |
| Recibos Particulares / Reembolso (6F) | **Sim** | Config. fiscal | Emissão/baixa operacional se autorizado | Download dos próprios recibos |

---

## 5. Sequenciamento Recomendado de Implementação

1. **Etapa Preliminar (concluída em 17/12/2026, sem código clínico):** Gates G1–G4 liberados pelo responsável — D7 e D8 aprovadas, G3 definido (PDF/A próprio + certificado em nuvem Vidaas/BirdID + storage Vercel Blob) e G4 = A (reautenticação recente). O preenchimento institucional em `/painel/administracao/configuracoes` (canal LGPD **D1**, CRM/RQE e canais) permanece a cargo do titular e é o único bloqueio para operar com dado real em produção.
2. **Onda 1 — Núcleo Clínico do Consultório (6C fundação de storage privado + 6A PEP + 6B Receituário/Atestados):** entrega o fluxo completo de atendimento médico (Agenda Gráfica → Abrir Prontuário → Emitir Receita/Atestado Assinado → Disponibilizar PDF seguro no Portal do Paciente).
3. **Onda 2 — Atendimento Remoto Integrado (6D Telemedicina + TCLE):** incorpora a videochamada segura às consultas `ONLINE` lado a lado com o PEP da Onda 1.
4. **Onda 3 — Continuidade e Eficiência Operacional (6E Lembretes + 6F Escalas Psiquiátricas e Recibos):** reduz ausências, adiciona monitoramento psicométrico estruturado entre consultas e automatiza a entrega de recibos para reembolso.

