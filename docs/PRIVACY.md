# Privacidade e operação de dados

**Situação: D1–D8 aprovadas (D1–D6 em 10/11/2026; D7 e D8 em 17/12/2026); Fase 5B autorizada para implementação; Gates G1–G4 liberados em 17/12/2026 para desenvolvimento.** As decisões da seção 5 foram aprovadas pelo responsável (registro na seção 8 e em `docs/DECISIONS.md`) e as consequências técnicas já foram executadas: rotina de retenção (`npm run retention:apply`) e teste de restauração (`docs/BACKUP_RESTORE.md`). O uso com dado real de paciente continua condicionado à publicação do canal oficial do titular em `/privacidade` (`D1` — preenchimento pelo titular em `/painel/administracao/configuracoes`). Este documento não substitui parecer jurídico.

Atualizado em 17/12/2026. Fatos conferidos no schema reconstruído limpo de 20 tabelas (`prisma/schema.prisma`, incluindo o singleton institucional `ClinicSettings`, sem tabelas legadas `MoodEntry`/`TwoFactor` nem colunas residuais de MFA), no código de `src/`, em `scripts/check-privacy.mjs`, `scripts/apply-retention.mjs` e nos scripts de aceite.

## 1. Escopo atual

- Público: home, páginas institucionais, blog e API pública somente leitura.
- Autenticado: `/painel`, `/painel/acompanhamento`, `/painel/agenda`, `/painel/conteudos*`, `/painel/administracao`, `/painel/administracao/configuracoes` e `/painel/conta` (com redirects permanentes `308` das rotas antigas).
- Fase 5A: agenda operacional interna para médico e secretaria, com pacientes provisionados em terminal confiável.
- Fase 5B: o paciente autenticado solicita horário real do catálogo, retira a própria pendência e cancela o próprio atendimento; a confirmação depende da aprovação da equipe.
- Fora de escopo neste marco: cadastro público, reagendamento pelo paciente, prontuário, prescrições, mensagens clínicas, documentos, uploads, pagamentos e lembretes (consulte `docs/ROADMAP_CLINICAL.md` para a análise completa das Fases 6A–6F e os *Gates* obrigatórios G1–G4 antes da abertura de dados sensíveis de saúde).

Não existe formulário público que receba dado pessoal. A única entrada de dado pessoal é o login de uma conta previamente provisionada.

## 2. Dados tratados hoje

| Categoria | Onde | Dados | Finalidade atual |
| --- | --- | --- | --- |
| Identidade | `User` | `id`, `email`, `name`, `emailVerified`, `image`, datas de criação/atualização | autenticar e identificar a conta |
| Credencial | `Account` | `providerId`, `accountId`, hash de senha do Better Auth, campos de token previstos pelo provedor (não usados no fluxo somente-senha) | login por e-mail e senha |
| Sessão | `Session` | `token`, `expiresAt`, `userId`, `ipAddress` e `userAgent` opcionais gravados pelo provedor | manter o acesso autenticado |
| Limite de tentativas | `RateLimit` (provedor) e `ApiRateLimit` (aplicação) | chave `escopo:userId:janela`, contador e expiração | conter abuso e força bruta |
| Papéis e vínculos | `UserRole`, `Patient`, `Doctor`, `CareAssignment` | papel, `userId` do titular, fuso do médico, vínculo paciente–médico | autorização e escopo |
| Catálogo e disponibilidade | `AppointmentService`, `AvailabilityRule`, `AvailabilityException` | código, nome do serviço, modalidade, duração, intervalos, buffers, janelas semanais e exceções | calcular horários |
| Agenda | `Appointment`, `AppointmentEvent` | rótulo do serviço, modalidade, estado, horários em UTC, duração, buffers, fuso, versão, chave de idempotência, autoria de criação/edição/cancelamento e histórico de eventos | operar e auditar a consulta |
| Solicitação de agenda | `AppointmentRequest` | serviço e horário desejados, expiração, estado da decisão, versão, chave de idempotência, autoria do pedido e da decisão, vínculo com a consulta aprovada | receber o pedido do paciente e registrar a decisão da equipe |
| Auditoria de segurança | `AuditEvent` | ação, resultado, origem, ator, titular, tipo e UUID do recurso, data | rastrear operações sensíveis |
| Editorial | `Article`, `ArticleBlock` | conteúdo publicado, autoria, revisão e publicação | blog e CMS |
| Configuração institucional | `ClinicSettings` | titulação pública (`PSYCHIATRIST` / `POSTGRAD_PSYCHIATRY`), CRM, RQE, minibiografia, canais de contato e canal oficial LGPD do consultório | publicar dados institucionais confirmados pelo titular sem tratar dados de pacientes |
| Contatos de apoio (branch `feat/contatos-apoio`) | `PatientSupportContact` | nome, relação e telefone de uma pessoa indicada pelo próprio paciente, cifrados (AES-256-GCM), com data/versão do consentimento e revogação | apoiar o cuidado em situações de segurança, exibido ao médico apenas enquanto o consentimento estiver ativo |

Observações verificadas:

- A agenda não guarda motivo da consulta, diagnóstico, observação clínica, anexo ou texto livre.
- `AuditEvent` não recebe nome, e-mail, IP, user-agent, corpo HTTP ou identificador de paciente em texto.
- Tabelas legadas pré-reconstrução (`MoodEntry`, `TwoFactor`) e colunas residuais de MFA (`twoFactorEnabled`, `Session.mfaVerifiedAt`) foram removidas do schema limpo atual (20 tabelas e 10 enums); em bancos pré-existentes com sobras legadas, o bootstrap executa reconciliação única antes de aplicar a baseline limpa.
- `Verification` e `CareAssignment` não são usados pelo fluxo atual (não há signup, recuperação de senha ou atribuição de cuidado).
- Não são tratados: dados de saúde, documentos, arquivos, imagens de paciente, pagamentos, geolocalização, biometria ou dados de criança e adolescente. **A partir de 17/12/2026, na branch `feat/fase6-onda1`**, a fundação da Fase 6C (`PrivateDocument`), o domínio da Fase 6A (`PatientClinicalSummary`, `ClinicalEncounter`, `ClinicalEncounterAddendum`) e a camada HTTP/UI do prontuário (`/painel/prontuarios` e `/api/clinical/encounters*`) existem em código para desenvolvimento com dados fictícios em PostgreSQL local; não operam em produção enquanto D1 não estiver preenchida, as credenciais de ambiente não estiverem configuradas e o deploy não for autorizado. Com a Fase 6A implementada em código, a página pública `/privacidade` passou a publicar a seção aprovada em D8 (Art. 11, II, “f”, tutela da saúde).

## 3. Onde os dados ficam

- Aplicação: funções da Vercel no projeto `vaz` (equipe `moajrs-projects`), publicada em `drdouglasvaz.vercel.app`.
- Banco: Prisma Postgres `prisma-postgres-yellow-helmet`, região `iad1`, associado ao mesmo projeto em preview e produção.
- Consequência: dados de titulares no Brasil são processados em infraestrutura nos Estados Unidos. A avaliação e a documentação dessa transferência internacional fazem parte de D4.
- Nenhuma integração externa no código: não há e-mail transacional, analytics, tag manager, chat, mídia de terceiros, pagamento, storage de arquivos ou chamada a API externa. As chamadas de `fetch` do navegador apontam somente para rotas do próprio domínio, e as imagens são assets em `public/images`.
- Cookies: apenas a credencial de sessão do Better Auth, marcada como HTTPOnly, Secure e SameSite pelo provedor. Não existe cookie de rastreamento ou publicidade.
- Segredos: somente em variáveis de ambiente; `.env*` é ignorado pelo Git e pelo Cline e nunca é lido por scripts de diagnóstico.

## 4. Controles já implementados

- Autorização negada por padrão, resolvida no servidor a partir da sessão e do banco (`docs/SECURITY.md`, `docs/PERMISSIONS.md`).
- Titularidade: `/painel/acompanhamento` (com redirect `308` de `/paciente`) parte do `userId` autenticado e projeta somente rótulo do serviço, modalidade, estado, início, fim e fuso, sem identificador de paciente.
- Escopo da equipe: médico opera a própria agenda; secretaria opera a clínica única; administrador não recebe agenda, paciente ou prontuário por herança.
- Mutações exigem origem canônica exata, JSON estrito com limite de tamanho, campos conhecidos e limite de requisições por usuário.
- Auditoria transacional sem conteúdo clínico.
- Cabeçalhos de segurança em todas as rotas (CSP, bloqueio de frame e objeto, `nosniff`, política de referência, Permissions Policy).
- Credenciais nunca trafegam por argumento de linha de comando, chat ou repositório; o provisionamento exige terminal interativo.
- Não existe rotina de retenção, anonimização ou expurgo automatizado. Nada é apagado fisicamente hoje; cancelamentos preservam o registro e os eventos.
- `npm run privacy:check` (somente local) produz contagens agregadas, idade em dias inteiros do registro mais antigo por categoria e booleanos de consistência, para dimensionar D3, D5 e D6. Ela não imprime identidade, contato, token, identificador de recurso ou horário individual, recusa qualquer banco que não seja `localhost`, `127.0.0.1` ou `::1` e não faz parte do build de produção.

## 5. Decisões registradas

As seis primeiras decisões foram aprovadas pelo responsável em 10/11/2026 com os defaults descritos e registradas em `docs/DECISIONS.md`. **D7** (retenção de solicitações de agenda) e **D8** (dados sensíveis de saúde, Art. 11, II, “f”) foram aprovadas em 17/12/2026, fechando o dossiê dos Gates G1–G4. O único item ainda dependente de dado real continua sendo o **canal oficial do titular** (D1), que não pode ser inventado: o titular o preenche em `/painel/administracao/configuracoes` e ele passa a ser publicado em `/privacidade`.

| ID | Decisão | Status |
| --- | --- | --- |
| D1 | Controlador, encarregado e canal do titular | aprovada em 10/11/2026 — canal do titular pendente de preenchimento pelo titular |
| D2 | Bases legais por finalidade | aprovada em 10/11/2026 |
| D3 | Retenção e expurgo por categoria | aprovada em 10/11/2026 |
| D4 | Subprocessadores e transferência internacional | aprovada em 10/11/2026 |
| D5 | Backup, restauração e continuidade | aprovada em 10/11/2026 |
| D6 | Resposta a incidentes e comunicação | aprovada em 10/11/2026 |
| D7 | Retenção da solicitação de agenda | aprovada em 17/12/2026 |
| D8 | Dados sensíveis de saúde (Art. 11, II, “f”) | aprovada em 17/12/2026 — seção pública em `/privacidade` somente com a Fase 6 em operação |

### D1 — Controlador, encarregado e canal do titular

**Pergunta.** Quem é o controlador dos dados (pessoa física/profissional liberal ou pessoa jurídica da clínica, com CNPJ), quem exerce a função de encarregado e qual canal oficial atende pedidos de titular.
**Opções.** (a) controlador é o profissional, com encarregado indicado e canal próprio; (b) controlador é a clínica, com encarregado interno; (c) controladoria conjunta documentada.
**Impacto técnico.** O canal escolhido precisa ser publicado em `/privacidade` e `/contato`. Hoje ambas as páginas informam que os canais oficiais aguardam confirmação, o que impede atender pedidos de titular.

### D2 — Bases legais por finalidade

**Pergunta.** Qual base legal ampara cada finalidade: autenticação e conta, operação da agenda, auditoria de segurança, conteúdo editorial e cookies estritamente necessários.
**Opções.** Execução de contrato ou procedimentos preliminares; cumprimento de obrigação legal ou regulatória (relevante para registros de saúde futuros); legítimo interesse para segurança, mediante avaliação documentada; consentimento apenas onde não houver outra base adequada.
**Impacto técnico.** A base escolhida determina o texto de `/privacidade`, o que pode ser retido (D3) e se há necessidade de registro de consentimento. Hoje não existe mecanismo de consentimento no produto.

### D3 — Retenção e expurgo por categoria

**Pergunta.** Por quanto tempo cada categoria é mantida e com qual mecanismo de expurgo.
**Opções por categoria.** Sessões e limites de tentativas: expiração curta e limpeza oportunista já existente. Consultas e eventos de agenda: prazo definido pelo responsável, considerando a guarda de registros de assistência à saúde. Auditoria: prazo próprio de segurança. Editorial: histórico permanente ou versionado com poda. `MoodEntry`: excluir do escopo enquanto não houver módulo.
**Impacto técnico.** Nenhuma rotina de expurgo existe hoje. É necessário definir prazos, implementar rotina (script agendado ou tarefa operacional documentada), registrar evidência de execução e revisar as constraints `Restrict`, que impedem apagar registros referenciados. O comando local `npm run privacy:check` já entrega contagens por categoria e a idade do registro mais antigo, o que permite dimensionar prazos sem extrair dado pessoal.

### D4 — Subprocessadores e transferência internacional

**Pergunta.** Quais operadores são aceitos, com quais contratos, e como é documentada a transferência internacional para `iad1`.
**Opções.** Manter Vercel e Prisma Postgres como operadores, com lista publicada e DPA/cláusulas contratuais; migrar o banco para região no Brasil, se disponível e aprovada; restringir categorias enviadas ao exterior.
**Impacto técnico.** A região do banco é configuração de infraestrutura, não de código. A lista de subprocessadores precisa constar em `/privacidade` e ser revisada a cada nova integração.

### D5 — Backup, restauração e continuidade

**Pergunta.** Qual frequência de backup, retenção das cópias, criptografia, região, RPO, RTO e procedimento de restauração.
**Opções.** Backup gerenciado pelo provedor do banco com teste trimestral registrado; exportação lógica adicional com armazenamento privado; retenção curta para preview e produção separadas.
**Impacto técnico.** Não há rotina documentada nem teste de restauração registrado. A restauração precisa ser exercitada em ambiente descartável, nunca sobre o banco de produção.

### D6 — Resposta a incidentes e comunicação

**Pergunta.** Como classificar severidade, em quanto tempo avaliar, quem comunica titulares e a ANPD, e onde registrar o incidente.
**Opções.** Procedimento interno com prazos definidos; comunicação imediata ao responsável e, quando aplicável, aos titulares e à autoridade; registro em documento restrito com data, escopo e medidas.
**Impacto técnico.** A auditoria atual não detecta intrusão sozinha. É necessário definir alertas mínimos, responsáveis por plantão e um canal de contato que funcione fora do horário comercial.

### D7 — Retenção da solicitação de agenda (aprovada em 17/12/2026)

**Pergunta.** Por quanto tempo manter solicitações recusadas, retiradas e expiradas, e como preservar a que originou uma consulta?
**Decisão aprovada.** Manter por 5 anos após a decisão as solicitações recusadas, retiradas e expiradas, alinhadas à trilha de auditoria; a solicitação aprovada permanece vinculada à consulta, que segue a retenção de 20 anos. Pendências vencidas são apenas transicionadas para `EXPIRED`; nenhuma linha é apagada por `npm run retention:apply` nesta fase.
**Impacto técnico.** `scripts/apply-retention.mjs` declara `appointmentRequests` com `decisionId: "D7"`, `status: "approved"`, `retentionYears: 5` e `automaticPurge: false`; a exclusão física seguiria exigindo aprovação explícita e procedimento próprio por causa das FKs `Restrict`.
**Status.** Aprovada pelo responsável em **17/12/2026** (evidência: decisão escrita no chat de 17/12/2026, registrada em `docs/DECISIONS.md`).

### D8 — Tratamento de dados sensíveis de saúde (Art. 11, II, “f”) — aprovada em 17/12/2026

**Pergunta.** Qual base legal e quais controles regem o tratamento de dados pessoais sensíveis de saúde quando a Fase 6 (prontuário e documentos médicos) entrar em operação?
**Decisão aprovada (aditivo v0.1).** O texto aprovado pelo responsável em 17/12/2026 é o do dossiê `docs/GATES_G1_G4.md` §2.1, transcrito aqui como aditivo desta política:

1. **Base legal.** Dados pessoais sensíveis de saúde serão tratados exclusivamente com fundamento no Art. 11, II, “f”, da LGPD — tutela da saúde, em procedimento realizado por profissional de saúde. O tratamento ocorre no âmbito do atendimento prestado pelo Dr. Douglas Vaz nesta operação única; não há outra finalidade, outro controlador nem outro profissional.
2. **Categorias e finalidades.** Serão tratados, quando o módulo clínico correspondente for aprovado e ativado: resumo clínico longitudinal (alergias medicamentosas, comorbidades clínicas, medicações contínuas em uso e alertas clínicos), anamnese e evolução longitudinal, exame do estado mental, hipóteses diagnósticas (CID), conduta e plano terapêutico, adendos; documentos médicos emitidos (receituário simples e de controle especial, atestados, solicitações de exames, relatórios); documentos e exames enviados pelo próprio paciente; registro de teleconsulta e respectivo Termo de Consentimento Livre e Esclarecido; respostas de escalas psicométricas atribuídas pelo médico; recibos de atendimento particular. A finalidade é exclusivamente a assistência à saúde do titular pelo profissional responsável e as obrigações legais e regulatórias correlatas.
3. **Controles técnicos mínimos.** (i) acesso restrito ao papel `DOCTOR` no servidor, sem herança de `ADMIN` isolado e sem qualquer acesso de `SECRETARY`, com reforço de autenticação definido no Gate G4 antes de abrir prontuário, exportar histórico ou assinar documento; (ii) criptografia de envelope `AES-256-GCM` aplicada no servidor aos campos narrativos antes da gravação no PostgreSQL, com versão de chave (`keyVersion`) e chave fora do banco; (iii) integridade verificável por `SHA-256` do conteúdo finalizado; (iv) imutabilidade: após finalização, o registro não é editado nem excluído, e retificações ocorrem apenas por adendo vinculado e carimbado em UTC; (v) `AuditEvent` sem texto clínico, CID, medicamento, nome de exame, nome ou e-mail — apenas ação, ator, titular, tipo e UUID do recurso; (vi) respostas de API por allowlist, sem serialização de modelos inteiros, e ausência de dado clínico em logs, mensagens de erro, URLs ou notificações externas.
4. **Operadores e transferência internacional.** Permanecem os operadores aprovados em D4 (Vercel e Prisma Postgres em `iad1`). O armazenamento privado de documentos aprovado no Gate G3 usa o **Vercel Blob** (mesmo operador Vercel); a solução de assinatura ICP-Brasil (PDF/A próprio + certificado em nuvem Vidaas/BirdID) será contratada e ativada somente após instrumento de tratamento de dados e atualização da lista publicada em `/privacidade`, observada a transferência internacional documentada em D4.
5. **Direitos do titular, portabilidade e cópia integral.** Pedidos são recebidos exclusivamente pelo canal oficial do titular (**D1**). Confirmada a identidade, o titular pode obter: confirmação do tratamento; acesso e cópia integral e legível do prontuário e dos documentos emitidos, em formato humano e estruturado; e informação sobre compartilhamentos e retenção. Correções de conteúdo clínico não alteram o registro original: são acrescidas por adendo. A eliminação observa a guarda legal obrigatória do prontuário e o pedido é respondido com a fundamentação e o prazo aplicável. A entrega ocorre por meio autenticado, nunca por link público.
6. **Retenção.** O prontuário e seus adendos são mantidos por, no mínimo, 20 anos a partir do último registro, alinhados a D3 e à Resolução CFM nº 1.821/2007 (Lei nº 13.787/2018); documentos assinados e anexos vinculados ao prontuário seguem a mesma guarda. Dados de contato operacionais continuam sujeitos aos prazos já decididos em D3 e D7.
7. **Proibições.** É vedado registrar texto clínico em campo livre fora do prontuário, em auditoria, em log ou em notificação; coletar dado de saúde no site público; e usar dado real de paciente em desenvolvimento, teste ou demonstração.

**Atualização de 18/12/2026 (branch `feat/fase6-onda1`).** O resumo clínico longitudinal do paciente (alergias medicamentosas, comorbidades clínicas, medicações contínuas em uso e alertas clínicos), implementado em `PatientClinicalSummary`, permanece na mesma base legal e finalidade (Art. 11, II, “f”, tutela da saúde), com acesso exclusivo de `DOCTOR`, cifragem AES-256-GCM e reforço de autenticação. “Contatos de apoio autorizados pelo paciente” ficaram deliberadamente fora desta entrega: envolveriam dados pessoais de terceiro e exigem fluxo de consentimento do titular no portal do paciente, a ser desenhado antes de qualquer coleta (minimização, Art. 6º, III).

**Atualização de 18/12/2026 (cópia integral do prontuário).** O direito de acesso e cópia integral descrito no item 5 passa a ter um mecanismo técnico: o médico responsável gera a **cópia integral do prontuário** em HTML autocontido e imprimível (`GET /api/clinical/patients/[patientId]/export`), com seu resumo clínico longitudinal, os prontuários e adendos e apenas os metadados dos documentos privados. A geração exige sessão fresca (Gate G4-A), é registrada em auditoria (`PATIENT_RECORD_EXPORTED`, sem texto clínico, PII, IP ou payload) e não cria canal público, link ou URL adivinhável: o arquivo é entregue como anexo por endpoint autenticado, cabendo ao médico encaminhá-lo ao titular pelo meio autenticado já previsto. A solicitação do titular continua sendo recebida exclusivamente pelo canal oficial (**D1**), e nenhum dado pessoal é adicionado à coleta, ao log ou a serviço externo por causa desta entrega. O conteúdo dos documentos privados não é embutido na cópia: ele permanece disponível apenas por download autenticado, com auditoria própria.

**Atualização de 18/12/2026 — segunda nota (documentos privados na cópia integral).** A restrição da nota anterior sobre o conteúdo binário foi revista para atender ao item 5 (“cópia integral e legível do prontuário e dos documentos emitidos”): a mesma cópia passa a **embutir o conteúdo dos documentos privados** como `data:` URI (imagens renderizadas no documento, PDFs como link de download offline), sem criar URL, link público ou armazenamento novo. O arquivo é lido do cofre privado pelo médico responsável na mesma requisição autenticada e com a mesma sessão fresca (Gate G4-A), em leitura sequencial limitada a **3 MiB e 20 arquivos** por cópia; acima do limite o documento permanece apenas com metadados e motivo explícito (`SIZE_LIMIT`, `DOCUMENT_LIMIT` ou `STORAGE_UNAVAILABLE`), e o arquivo ausente no cofre não bloqueia a cópia. Cada arquivo lido é conferido contra o `sha256` e o tipo declarados no banco antes de entrar no HTML: divergência **falha fechado** (`409 INTEGRITY_MISMATCH`) sem gerar a cópia. Nenhum nome original de arquivo, `storageKey` ou identificador interno entra no documento; o nome do anexo é sequencial (`documento-01.pdf`). A auditoria continua sendo um único `PATIENT_RECORD_EXPORTED`, sem texto clínico, PII, IP, payload ou conteúdo de arquivo, e nenhuma nova coleta de dados foi adicionada — o conteúdo embutido já existia no cofre do próprio titular. A entrega ao titular segue exclusivamente por meio autenticado; o download individual continua disponível com auditoria própria.

**Atualização de 18/12/2026 — terceira nota (contatos de apoio, branch `feat/contatos-apoio`).** O titular pode registrar, no próprio portal (`/painel/contatos-apoio`), **contatos de apoio** — nome, relação e telefone de uma pessoa por ele indicada —, com **consentimento explícito** do texto vigente registrado com data e versão, e revogar a qualquer momento. É dado pessoal de **terceiro** informado pelo próprio titular; o registro não é usado para contatar o terceiro pelo sistema. Nome, relação e telefone ficam cifrados (AES-256-GCM com AAD por registro) e só são exibidos ao médico responsável quando o resumo clínico ou a cópia integral do prontuário são abertos, sob `clinical.read` e sessão fresca; contato com consentimento revogado deixa de ser exibido e permanece apenas no histórico do titular (sem exclusão física). Nenhum texto clínico, IP ou user-agent vai para auditoria: os eventos registram apenas ação, ator, titular, tipo e UUID (`SUPPORT_CONTACT_CREATED`, `SUPPORT_CONTACT_REVOKED`, `SUPPORT_CONTACT_REVOKE_DENIED`). O texto do consentimento é redação de produto sujeita a validação do responsável.

**Atualização de 18/12/2026 — quarta nota (documentos emitidos para impressão, Fase 6B, branch `feat/fase6b-imprimivel`).** O médico responsável pode emitir, no sistema, **receita simples, atestado médico, pedido de exames e laudo/relatório** para um paciente da sua agenda. **Não há assinatura eletrônica**: o documento é gerado em HTML A4 autocontido, impresso pelo navegador e assinado/carimbado fisicamente; o arquivo nunca afirma validade digital. O conteúdo clínico do emitido (medicamentos, posologia, texto do atestado, exames, indicação clínica, destinatário) é cifrado no servidor com AES-256-GCM (AAD por registro), com `SHA-256` do conteúdo canônico reverificado em cada leitura e falha fechada sem chave. Emitir e imprimir exigem `clinical.read`/`clinical.write` (exclusivo de `DOCTOR`) e sessão fresca do Gate G4-A; o paciente acessa apenas os próprios documentos (`patient.document`, titularidade derivada da sessão) por rotas autenticadas, com download em anexo. **Não há CID nesta fatia** (a exibição de CID depende de autorização expressa do paciente, conforme o Código de Ética Médica; o campo fica fora do formulário e do documento). Nenhuma cópia adicional é gravada no cofre `PrivateDocument`: o emitido cifrado é a cópia única, o que evita duplicar dado clínico e mantém a allowlist rígida de MIME do cofre (PDF/JPEG/PNG). A retenção segue a guarda de 20 anos do prontuário (D3/D8). A auditoria registra apenas ação, ator, titular, tipo e UUID (`ISSUED_DOCUMENT_CREATED`, `ISSUED_DOCUMENT_PRINTED`, `ISSUED_DOCUMENT_DOWNLOADED`, `ISSUED_DOCUMENT_DOWNLOAD_DENIED`), sem texto clínico, PII, IP ou payload. O documento emitido é imutável: não há edição nem exclusão; correções são feitas por novo documento.

**Status.** Aprovada pelo responsável em **17/12/2026** como decisão D8 (evidência: decisão escrita no chat de 17/12/2026, registrada em `docs/DECISIONS.md`). **Atualização de 17/12/2026 (branch `feat/fase6-onda1`):** com a Fase 6A implementada em código (domínio, API HTTP e UI `/painel/prontuarios`), a seção pública correspondente foi publicada em `/privacidade` (item 5 da página). A operação com dados reais permanece condicionada a D1 preenchida pelo titular, credenciais de ambiente e autorização expressa de deploy.

## 6. Critérios para liberar a Fase 5B

A Fase 5B (agendamento pelo paciente autenticado) está **autorizada para implementação** desde 10/11/2026. O uso com dado real de paciente exige todos os itens abaixo:

1. D1 a D6 aprovadas pelo responsável e registradas em `docs/DECISIONS.md`. **Cumprido em 10/11/2026.**
2. `/privacidade` publicando controlador, encarregado, canal do titular, finalidades, bases legais, retenção, operadores e direitos. **Pendente do canal oficial do titular** — os demais itens já estão aprovados. A descrição publicada da operação de solicitação de horário (pedido do catálogo, análise da equipe, retirada antes da decisão e cancelamento do próprio atendimento, sem reserva automática) foi atualizada em 10/11/2026, sem antecipar prazo ou retenção ainda não aprovados.
3. Retenção definida com pelo menos uma execução registrada, mesmo que manual. **Cumprido em 10/11/2026** (`npm run retention:apply`).
4. Teste de restauração documentado em ambiente descartável. **Cumprido em 10/11/2026** (`docs/BACKUP_RESTORE.md`).
5. Revisão confirmando que a 5B não coleta categoria nova além de identidade autenticada, serviço, modalidade e horário. **Cumprido em 10/11/2026:** a solicitação grava somente serviço, modalidade, horários, estado, versão, autoria e chave de idempotência — sem motivo, texto livre, anexo ou dado clínico. A nova tabela representa uma **operação de tratamento adicional** (pedido do paciente), registrada na seção 2 e com retenção definida pela **D7 aprovada em 17/12/2026**.
6. `npm test`, `npm run typecheck`, `npm run build:next` e os aceites `e2e:scheduling`/`e2e:account` aprovados no PostgreSQL local, com identidades fictícias. **Cumprido em 10/11/2026** (ver `docs/E2E_5A_ROLES.md`).

## 7. Proibições vigentes

- Não cadastrar pacientes, médicos, secretarias ou administradores com dados reais.
- Não usar dados de saúde reais, ainda que fornecidos espontaneamente, em nenhuma tela ou banco.
- Não abrir prontuário, prescrição, documento, upload, mensagem clínica ou pagamento antes dos controles correspondentes.
- Não expor nem versionar segredos ou arquivos `.env*` (a conexão de agentes/ferramentas está liberada pelo responsável, mantendo sigilo de credenciais e proibição de testes destrutivos sobre dados reais).
- Não anunciar endereço, CRM, RQE, preço ou contato que não tenham sido confirmados pelo responsável. A política aprovada em 10/11/2026 pode ser publicada; o canal do titular entra apenas quando o endereço oficial for informado.

## 8. Registro de aprovação

Preencher apenas com aprovação real. As linhas abaixo foram preenchidas em 10/11/2026 com a aprovação explícita do responsável; qualquer novo item aberto volta a exigir aprovação antes de operar com dado real.

| ID | Decisão | Aprovador | Data | Evidência |
| --- | --- | --- | --- | --- |
| D1 | Controlador, encarregado e canal do titular | Responsável | 10/11/2026 | pacote de defaults aprovado; canal do titular ainda não informado |
| D2 | Bases legais por finalidade | Responsável | 10/11/2026 | `docs/DECISIONS.md`, entrada de 2026-11-10 |
| D3 | Retenção e expurgo por categoria | Responsável | 10/11/2026 | `docs/DECISIONS.md`; primeira execução em `npm run retention:apply` |
| D4 | Subprocessadores e transferência internacional | Responsável | 10/11/2026 | `docs/DECISIONS.md`; lista a publicar em `/privacidade` |
| D5 | Backup, restauração e continuidade | Responsável | 10/11/2026 | `docs/BACKUP_RESTORE.md`, execução de 10/11/2026 |
| D6 | Resposta a incidentes e comunicação | Responsável | 10/11/2026 | `docs/DECISIONS.md`, entrada de 2026-11-10 |
| D7 | Retenção da solicitação de agenda | Responsável | 17/12/2026 | `docs/DECISIONS.md`, entrada de 2026-12-17; `scripts/apply-retention.mjs` (`status: approved`) |
| D8 | Dados sensíveis de saúde (Art. 11, II, “f”) | Responsável | 17/12/2026 | `docs/DECISIONS.md`, entrada de 2026-12-17; texto integral em §5 e em `docs/GATES_G1_G4.md` §2.1 |

D7 e D8 foram aprovadas em 17/12/2026 com a liberação dos Gates G1–G4 para desenvolvimento. O canal oficial do titular (D1) continua pendente de preenchimento no painel e é a única condição de dado real para operar com pacientes.

