# Dossiê de fechamento dos Gates G1–G4 — Etapa Preliminar (sem código clínico)

**Atualizado em 18/12/2026.** Documento operacional que reúne, em um só lugar, o que falta decidir para fechar os Gates **G1–G4** descritos em `docs/ROADMAP_CLINICAL.md` §2 antes de qualquer código clínico das Fases 6A–6F.

> **Atualização de 17/12/2026 — decisões registradas.** O responsável autorizou expressamente o desenvolvimento da Onda 1 e decidiu os cinco itens do formulário (§6): D7 e D8 (G2) aprovadas como redigidas, G3 = PDF/A próprio + certificado em nuvem (Vidaas/BirdID) + storage Vercel Blob, G4 = A (reautenticação recente) e G1 liberado para desenvolvimento com **D1 pendente de preenchimento pelo titular** em `/painel/administracao/configuracoes`. O registro está em `docs/DECISIONS.md`, `docs/PRIVACY.md` §5/§8 e `docs/ROADMAP_CLINICAL.md` §2.1. Os textos marcados como *rascunho* abaixo são o histórico do que foi aprovado; o histórico não é reescrito. Enquanto os gates estiverem liberados, `tests/clinical-gates.test.mjs` exige o quadro de status coerente, o formulário preenchido e que `/privacidade` só anuncie dados de saúde quando a Fase 6A existir no código.
>
> **Atualização de 18/12/2026 — G3 (assinatura) revista e D1 esclarecida.** O responsável decidiu que **não haverá assinatura eletrônica** na Fase 6B: os documentos serão preenchidos pelo médico no sistema, **impressos** e assinados/carimbados fisicamente. Ficam descartadas a assinatura ICP-Brasil (Vidaas/BirdID) e a integração Memed; não há PDF/A assinado nem QR de validação ITI/CFM. A decisão está registrada em `docs/DECISIONS.md` (entrada de 18/12/2026) e detalhada em `docs/ROADMAP_CLINICAL.md` §3 (Fase 6B). O provedor de **storage privado continua Vercel Blob** (parte de G3 não alterada) e G4 permanece opção **A**. O responsável também esclareceu que **D1 está implementada no painel** (checklist 3/3 em `/painel/administracao/configuracoes`, persistido em `ClinicSettings`) e é preenchida pelo médico depois — o texto de `docs/PRIVACY.md` §8 que diz “preenchimento pendente pelo titular” descreve o estado do dado, não uma lacuna de código.

## 0. Linha de base verificada (17/12/2026)

| Verificação | Fonte | Resultado |
| --- | --- | --- |
| Modelos persistidos | `prisma/schema.prisma` | **20 models** e **10 enums**; nenhum modelo clínico |
| Permissões | `src/modules/access/policy.mjs` | **12 permissions**; nenhuma `clinical.*`/`prescription.*` |
| Módulos do painel | `src/modules/account/panel-access.mjs` | 6 módulos `implemented: true`, nenhum clínico |
| Página pública | `src/app/privacidade/page.tsx` | mantém a declaração “Sem prontuário eletrônico neste marco” |
| Better Auth instalado | `node_modules/better-auth/package.json` | **1.7.30**; exporta `./plugins/two-factor`; **não** exporta plugin de passkey (`dist/plugins/passkey` ausente) |
| Suporte a sessão “fresca” | `node_modules/better-auth/dist/api/routes/session.d.mts` | `freshSessionMiddleware` existe e referencia a config `freshAge` da sessão |
| Plugin `two-factor` no auth | `src/server/auth/config.ts` | não registrado (2FA removido em 25/10/2026); o plugin declara `User.twoFactorEnabled` e o modelo `twoFactor`, ausentes no schema limpo |
| SDKs de storage/PDF/assinatura | `package.json` | nenhum (`@vercel/blob`, AWS SDK, biblioteca de PDF e Memed ausentes) |
| Configurações institucionais | `/painel/administracao/configuracoes` | página, API e integração pública já implementadas; faltam apenas os dados reais do titular |

Nenhuma linha de código clínico foi criada nesta etapa: a Etapa Preliminar é decisão do responsável + registro documental + preenchimento institucional.

## 1. Gate G1 — D1 (canal oficial do titular) + D7 (retenção de solicitações)

### 1.1 D1 — dados que somente o titular pode informar

Todos os campos abaixo são editáveis em **`/painel/administracao/configuracoes`**, aplicam-se imediatamente às páginas públicas e não exigem alteração de código.

| Campo do formulário | Onde é publicado | Confirmado? |
| --- | --- | --- |
| Registro CRM (com UF) | `/sobre`, linha de credenciais e retrato | não |
| RQE | `/sobre` (oculto no modo `Pós Graduado em Psiquiatria`, preservado no banco) | não |
| Minibiografia e formação | `/sobre` | não |
| E-mail institucional de atendimento | `/contato` | não |
| Telefone/WhatsApp, endereço e horários | `/contato` | não |
| Controlador e responsável (DPO) | `/privacidade` §1 (assume o nome do titular quando vazio) | não |
| **E-mail oficial LGPD (canal do titular)** | `/privacidade` §1 | **não — é o item que fecha D1** |

**Como fechar:** o titular preenche e salva. **Evidência mínima:** checklist da página em **3/3** (`Credenciais / biografia`, `Canais de contato`, `Canal oficial LGPD`), `/privacidade` exibindo o canal oficial e `/sobre` + `/contato` refletindo os dados confirmados.

Os valores são de responsabilidade do titular e não podem ser preenchidos por inferência do agente.

### 1.2 D7 — texto pronto para registro (rascunho, sem aprovação)

Quando o responsável decidir, registrar uma entrada nova em `docs/DECISIONS.md`, preencher a linha de D7 em `docs/PRIVACY.md` §8 e atualizar o status em `scripts/apply-retention.mjs` (`appointmentRequests.status`, hoje `pending_approval`).

> **Texto proposto (rascunho — sem aprovação):** “O responsável aprova, em `<data>`, a proposta D7 de `docs/PRIVACY.md` §5: manter por 5 anos após a decisão as `AppointmentRequest` recusadas, retiradas e expiradas, alinhadas à trilha de auditoria; a solicitação aprovada permanece vinculada à consulta, que segue a retenção de 20 anos. Pendências vencidas continuam sendo apenas transicionadas para `EXPIRED`; nenhuma linha é apagada por `npm run retention:apply` nesta fase. Aprovação registrada em `<evidência>`.”

**Efeito técnico já existente:** `scripts/apply-retention.mjs` declara `appointmentRequests` com `decisionId: "D7"`, `status: "pending_approval"`, `proposedRetentionYears: 5` e `automaticPurge: false`; o comando apenas contabiliza e transiciona pendências vencidas para `EXPIRED`. **Atenção à guarda:** `tests/privacy-and-retention.test.mjs` exige que `docs/PRIVACY.md` mantenha D7 marcada como `sem aprovação`/`pendente de aprovação`; ao registrar a aprovação real, ajustar documento, script e guarda no mesmo commit.

## 2. Gate G2 — Aditivo LGPD de dados sensíveis de saúde (rascunho para revisão e aprovação)

**Estado:** redigido pelo agente conforme `docs/ROADMAP_CLINICAL.md` §2.1 como rascunho v0.1 e **aprovado pelo responsável em 17/12/2026 como decisão D8** (`docs/PRIVACY.md` §5 e §8). **Não publicado**: a seção pública só entra em `/privacidade` quando a Fase 6 estiver em operação, pois antes disso descreveria tratamento inexistente. Não substitui revisão jurídica.

### 2.1 Proposta de nova seção para `docs/PRIVACY.md`

> **Aditivo — Dados pessoais sensíveis de saúde (Art. 11, II, “f”, da Lei nº 13.709/2018) — rascunho v0.1, sem aprovação**
>
> 1. **Base legal.** Dados pessoais sensíveis de saúde serão tratados exclusivamente com fundamento no Art. 11, II, “f”, da LGPD — tutela da saúde, em procedimento realizado por profissional de saúde. O tratamento ocorre no âmbito do atendimento prestado pelo Dr. Douglas Vaz nesta operação única; não há outra finalidade, outro controlador nem outro profissional.
> 2. **Categorias e finalidades.** Serão tratados, quando o módulo clínico correspondente for aprovado e ativado: anamnese e evolução longitudinal, exame do estado mental, hipóteses diagnósticas (CID), conduta e plano terapêutico, adendos; documentos médicos emitidos (receituário simples e de controle especial, atestados, solicitações de exames, relatórios); documentos e exames enviados pelo próprio paciente; registro de teleconsulta e respectivo Termo de Consentimento Livre e Esclarecido; respostas de escalas psicométricas atribuídas pelo médico; recibos de atendimento particular. A finalidade é exclusivamente a assistência à saúde do titular pelo profissional responsável e as obrigações legais e regulatórias correlatas.
> 3. **Controles técnicos mínimos.** (i) acesso restrito ao papel `DOCTOR` no servidor, sem herança de `ADMIN` isolado e sem qualquer acesso de `SECRETARY`, com reforço de autenticação definido no Gate G4 antes de abrir prontuário, exportar histórico ou assinar documento; (ii) criptografia de envelope `AES-256-GCM` aplicada no servidor aos campos narrativos antes da gravação no PostgreSQL, com versão de chave (`keyVersion`) e chave fora do banco; (iii) integridade verificável por `SHA-256` do conteúdo finalizado; (iv) imutabilidade: após finalização, o registro não é editado nem excluído, e retificações ocorrem apenas por adendo vinculado e carimbado em UTC; (v) `AuditEvent` sem texto clínico, CID, medicamento, nome de exame, nome ou e-mail — apenas ação, ator, titular, tipo e UUID do recurso; (vi) respostas de API por allowlist, sem serialização de modelos inteiros, e ausência de dado clínico em logs, mensagens de erro, URLs ou notificações externas.
> 4. **Operadores e transferência internacional.** Permanecem os operadores aprovados em D4 (Vercel e Prisma Postgres em `iad1`). Os operadores adicionais exigidos pela Fase 6 — armazenamento privado de documentos e solução de assinatura digital ICP-Brasil — dependem do **Gate G3**; cada um somente será contratado e ativado após instrumento de tratamento de dados e atualização da lista publicada em `/privacidade`, observada a transferência internacional documentada em D4.
> 5. **Direitos do titular, portabilidade e cópia integral.** Pedidos são recebidos exclusivamente pelo canal oficial do titular (**D1**). Confirmada a identidade, o titular pode obter: confirmação do tratamento; acesso e cópia integral e legível do prontuário e dos documentos emitidos, em formato humano e estruturado; e informação sobre compartilhamentos e retenção. Correções de conteúdo clínico não alteram o registro original: são acrescidas por adendo. A eliminação observa a guarda legal obrigatória do prontuário e o pedido é respondido com a fundamentação e o prazo aplicável. A entrega ocorre por meio autenticado, nunca por link público.
> 6. **Retenção.** O prontuário e seus adendos são mantidos por, no mínimo, 20 anos a partir do último registro, alinhados a D3 e à Resolução CFM nº 1.821/2007 (Lei nº 13.787/2018); documentos assinados e anexos vinculados ao prontuário seguem a mesma guarda. Dados de contato operacionais continuam sujeitos aos prazos já decididos em D3 e D7.
> 7. **Proibições.** É vedado registrar texto clínico em campo livre fora do prontuário, em auditoria, em log ou em notificação; coletar dado de saúde no site público; e usar dado real de paciente em desenvolvimento, teste ou demonstração.

### 2.2 Proposta de seção pública em `/privacidade` (publicar somente após aprovação e com a Fase 6 em operação)

> **Dados de saúde (prontuário e documentos médicos).** Quando o atendimento for registrado no prontuário eletrônico deste consultório, os dados de saúde são tratados com fundamento no art. 11, II, “f”, da LGPD (tutela da saúde, em procedimento realizado por profissional de saúde), exclusivamente para a assistência prestada pelo Dr. Douglas Vaz. O acesso é restrito ao médico responsável, com criptografia em camada de aplicação, registro de integridade e retificações apenas por adendo. O titular pode solicitar cópia integral e legível do prontuário pelo canal oficial informado nesta página. O prontuário é mantido por, no mínimo, 20 anos a partir do último registro, conforme a legislação aplicável.

### 2.3 Registro proposto (D8)

Criar a decisão **D8** em `docs/PRIVACY.md` §5 e a linha correspondente em §8 somente após aprovação escrita:

> **D8 — Tratamento de dados sensíveis de saúde (Art. 11, II, “f”)** · Status: **rascunho sem aprovação** · Aprovador: `<responsável>` · Data: `<data>` · Evidência: `<documento ou mensagem>`.

## 3. Gate G3 — Assinatura digital ICP-Brasil e armazenamento privado (decisão do responsável)

Duas decisões independentes. Ambas envolvem contrato, credenciais e operador externo — nenhuma pode ser tomada pelo agente.

### 3.1 Assinatura digital dos documentos médicos (Lei nº 14.063/2020; CFM nº 2.299/2021)

| Critério | Opção 1 — Memed (ou provedor de prescrição homologado) | Opção 2 — Motor próprio de PDF/A + certificado em nuvem (Vidaas/BirdID) |
| --- | --- | --- |
| Escopo coberto | Receituário com catálogo farmacêutico ANVISA, alertas de interação e assinatura ICP-Brasil integrada; atestados/pedidos de exame podem exigir complemento | Todos os documentos (receita simples, controle especial, atestado, exames, relatório) no mesmo motor |
| Integração no código | SDK isolado em `src/providers/prescription/` | Geração server-side de PDF/A + assinatura PAdES via OAuth ICP-Brasil; validação em `validar.iti.gov.br` |
| Dependências externas | Contrato/credenciais do provedor, custo por emissão | Certificado em nuvem do médico, contrato do provedor de certificado, biblioteca de PDF (não instalada hoje) |
| Impacto em CSP/segurança | Novo domínio em `connect-src`/`script-src` conforme o SDK exigir | Nenhum domínio novo no navegador; chamadas server-side |
| O que ainda precisa ser decidido pelo titular | Contratar o provedor e informar as credenciais em segredo de ambiente | Escolher a autoridade certificadora em nuvem e contratar o certificado |
| Risco/limite conhecido | Dependência de terceiro para leiaute e disponibilidade | Maior esforço de implementação e validação do leiaute ITI/CFM |

### 3.2 Armazenamento privado de documentos (Fase 6C)

Requisitos já fixados em `docs/ROADMAP_CLINICAL.md` §3 (Fase 6C) que o provedor escolhido precisa atender: bucket 100 % privado, sem URL pública adivinhável; validação no servidor de tamanho, tipo MIME permitido (`application/pdf`, `image/jpeg`, `image/png`) e *magic bytes*; entrega apenas por endpoint autenticado ou URL assinada efêmera (`<= 60s`) com `Content-Disposition: attachment` e `X-Content-Type-Options: nosniff`; `AuditEvent(DOCUMENT_DOWNLOADED)`; `SECRETARY` sem acesso a laudo ou exame clínico. Nenhum SDK de storage está instalado hoje (`package.json`).

| Decisão a registrar | Escolha do responsável | Data | Evidência |
| --- | --- | --- | --- |
| Modalidade de assinatura ICP-Brasil | PDF/A próprio + certificado em nuvem (Vidaas/BirdID) — **revista em 18/12/2026: sem assinatura eletrônica; documento impresso e assinado/carimbado fisicamente** | 17/12/2026 (revista em 18/12/2026) | Decisão escrita do responsável no chat de 17/12/2026; revisão registrada em `docs/DECISIONS.md` (18/12/2026) |
| Provedor de storage privado | Vercel Blob (privado, mesmo operador de D4) | 17/12/2026 | Decisão escrita do responsável no chat de 17/12/2026; `docs/DECISIONS.md` |

## 4. Gate G4 — Reforço de autenticação para escopo clínico (decisão do responsável)

A decisão de 25/10/2026 removeu o 2FA do produto. O Gate G4 reaprecia esse ponto **somente para operações clínicas sensíveis** (abrir prontuário completo, exportar histórico, assinar documento). Opções verificadas contra o `better-auth` **1.7.30** instalado:

| Opção | Viabilidade verificada | Dependência / migration | Consequência prática |
| --- | --- | --- | --- |
| **A. Reautenticação recente** (*fresh session*) | `freshSessionMiddleware` e a config `freshAge` existem no pacote; a aplicação já valida a senha atual em `/painel/conta` | Nenhuma dependência nova; exige desenhar a marcação de “último step-up” (janela curta por sessão) | Menor esforço; não cria segundo fator persistente; o médico digita a senha de novo antes da ação clínica |
| **B. Step-up por TOTP** | Plugin `better-auth/plugins/two-factor` presente em 1.7.30 | Reintroduzir o plugin, migration aditiva (`User.twoFactorEnabled` + modelo `twoFactor`, removidos no schema limpo) e reabrir rotas de verificação | Reverte parcialmente a decisão de 25/10/2026 e devolve o custo operacional do autenticador |
| **C. Passkey / WebAuthn** | **Indisponível** no 1.7.30: `better-auth/plugins/passkey` não existe no pacote | Exige pacote adicional (novo fornecedor/dependência) e revisão de segurança | Melhor experiência, porém maior custo de adoção e de auditoria |

Escolha a registrar: opção (`A`, `B` ou `C`) e a quais ações o reforço se aplica. Em qualquer opção, o escopo clínico continua exigindo `ROLES.DOCTOR` no servidor — o reforço de autenticação complementa a autorização, não a substitui.

**Decisão registrada em 17/12/2026:** opção **A — reautenticação recente (*fresh session*)**, aplicada a abrir prontuário completo, exportar histórico e assinar documento. Evidência: decisão escrita do responsável no chat de 17/12/2026; `docs/DECISIONS.md`.

## 5. Critérios de evidência para marcar um gate como fechado

| Gate | Evidência mínima | Onde registrar |
| --- | --- | --- |
| **G1** | D1: checklist 3/3 em `/painel/administracao/configuracoes`, com o canal oficial visível em `/privacidade`. D7: decisão escrita do responsável | `docs/DECISIONS.md` + linha em `docs/PRIVACY.md` §8 + `scripts/apply-retention.mjs` |
| **G2** | Texto aprovado anexado a `docs/PRIVACY.md` e seção pública correspondente publicada em `/privacidade` junto da Fase 6 | `docs/PRIVACY.md` §5/§8 (D8) + `src/app/privacidade/page.tsx` |
| **G3** | Modalidade de assinatura e provedor de storage escolhidos, com credenciais apenas em segredo de ambiente | `docs/DECISIONS.md` + `docs/INTEGRATIONS.md` + `docs/PRIVACY.md` §3 (operadores) |
| **G4** | Opção escolhida e escopo de aplicação definidos | `docs/DECISIONS.md` + `docs/SECURITY.md` |

Somente com G1–G3 fechados e autorização explícita do responsável a **Onda 1** de `docs/ROADMAP_CLINICAL.md` §5 pode começar. Enquanto os gates estiverem abertos, permanecem as proibições de `docs/PRIVACY.md` §7 e a guarda `tests/clinical-gates.test.mjs`.

## 6. Formulário de decisão (preencher somente com decisão real)

| # | Decisão | Escolha do responsável | Data | Evidência |
| --- | --- | --- | --- | --- |
| 1 | **D7** — retenção de 5 anos para `AppointmentRequest` recusadas, retiradas e expiradas (Gate G1) | Aprovada como redigida: 5 anos após a decisão, sem exclusão física nesta fase | 17/12/2026 | Decisão escrita do responsável no chat de 17/12/2026; `docs/DECISIONS.md`; `docs/PRIVACY.md` §5/§8 |
| 2 | **D1** — CRM, RQE, canais institucionais e e-mail oficial do titular (Gate G1) | Pendente de preenchimento pelo titular em `/painel/administracao/configuracoes` (checklist 3/3); G1 liberado para desenvolvimento sem os dados | 17/12/2026 | Decisão escrita do responsável no chat de 17/12/2026; página e API já publicadas |
| 3 | **G2** — aprovação do aditivo LGPD de dados sensíveis (Art. 11, II, “f”) | Aprovado como D8 (aditivo v0.1); seção pública em `/privacidade` somente com a Fase 6 em operação | 17/12/2026 | Decisão escrita do responsável no chat de 17/12/2026; `docs/PRIVACY.md` §5 D8 |
| 4 | **G3** — modalidade de assinatura ICP-Brasil e provedor de storage privado | PDF/A próprio + certificado em nuvem (Vidaas/BirdID); storage privado Vercel Blob; credenciais apenas em segredo de ambiente | 17/12/2026 | Decisão escrita do responsável no chat de 17/12/2026; `docs/DECISIONS.md` |
| 5 | **G4** — reforço de autenticação clínica (`A`, `B` ou `C`) | Opção **A** — reautenticação recente (*fresh session*) antes de abrir prontuário, exportar histórico ou assinar | 17/12/2026 | Decisão escrita do responsável no chat de 17/12/2026; `docs/DECISIONS.md` |

## 7. O que permanece proibido até o fechamento

- Criar migration, tabela, permissão `clinical.*`/`prescription.*`, rota, API ou tela de saúde.
- Publicar em `/privacidade` texto que descreva tratamento de saúde inexistente.
- Preencher dados institucionais, CRM, RQE, canal LGPD, credenciais de provedor ou qualquer valor em nome do titular.
- Registrar aprovação, data ou evidência que não existam.
