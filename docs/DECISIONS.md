# Decisões
## 2026-10-23 — Separar protótipo e aplicação operacional
Preservar index.html e servir cópia em public/demonstracao.html. Iniciar Next.js sem apresentar interfaces fictícias como login ou prontuário real.
## 2026-10-23 — Autorização negada por padrão
Política centralizada, contexto confiável e vínculo explícito para médico. Admin e secretaria não recebem acesso clínico por herança.
## 2026-10-23 — Banco somente planejado
Prisma/PostgreSQL conforme especificação, sem executar migration ou criar persistência local de dados sensíveis. Integrações e autenticação exigem implementação e verificação próprias.

## 2026-10-23 — Build público independente de geração de banco
npm run build compila Next.js; npm run typecheck verifica TypeScript; npm run db:generate gera Prisma explicitamente. A experiência pública não precisa de conexão ao banco ou do download do motor Prisma para renderizar. Antes de integrar endpoints de banco, geração, schema e migrations precisam ser validados separadamente. Não há bypass de checksums ou erros de tipo.

## 2026-10-23 — Primeiro fluxo de agendamento é demonstrativo
A interface não recebe identificação nem apresenta disponibilidade real. O objetivo é validar UX enquanto autenticação e agenda transacional são construídas. Estado somente em memória; nenhuma submissão externa.

## 2026-10-23 — Blog público antes do editor CMS
Fase 3 dividida em 3A e 3B. Leitura pública versionada no Git implementada primeiro. Escrita administrativa depende de identidade, autorização e banco; nenhum editor público ou endpoint de escrita será simulado como operacional.

## 2026-10-23 — Prisma Postgres confirmado por evidência visual
Screenshot identifica serviço provisionado, mas credenciais e conexão ainda não verificadas. Diagnósticos somente no terminal, sem valores de variáveis nem erros brutos do provedor. Não executar migrations em banco conectado automaticamente.

## 2026-10-23 — Better Auth e ativação explícita
Escolhida biblioteca pronta para login/sessões/TOTP, sem criptografia ou hashing próprios. Auth permanece desabilitada até conexão, schema e provisionamento confiável. Não há conta padrão nem signup público.

## 2026-10-23 — MFA vinculado à sessão
User.twoFactorEnabled não garante que uma sessão antiga tenha passado por MFA. Session.mfaVerifiedAt só é gravado após verificação TOTP bem-sucedida no servidor e é exigido pelo guard de staff. Sem confiar em campo enviado pelo cliente.

## 2026-10-23 — Regenerar Prisma no build a partir da fase 4
A autenticação usa tipos dos novos modelos. O build agora gera o cliente Prisma antes de compilar Next.js para evitar cliente cacheado de schema antigo. Isso substitui a decisão anterior de build público independente de codegen. A geração não conecta ao banco nem aplica migrations.

## 2026-10-23 — Migrações somente no build de produção
A migration inicial foi validada em PostgreSQL 17 descartável antes da publicação. `npm run build` executa `prisma migrate deploy` apenas quando `VERCEL_ENV=production`; builds locais e de preview geram o cliente e compilam sem alterar o banco compartilhado. A ativação de autenticação continua separada da criação do schema.

## 2026-10-23 — Reconciliar o baseline existente sem recriar tabelas
O Prisma Postgres já continha o schema completo e a migration concluída `20261023120000_init`. Uma migration inicial equivalente, publicada depois, parou antes da primeira etapa porque o enum já existia. Antes da recuperação, uma inspeção somente leitura confirmou as 11 tabelas, colunas, índices, constraints, enum e checksum esperados, além de `applied_steps_count = 0` na tentativa interrompida. A migration equivalente foi então marcada como aplicada com `prisma migrate resolve --applied`; o `prisma migrate deploy` seguinte confirmou ausência de pendências. A rotina de recuperação foi removida após o deploy e o fluxo normal executa `migrate deploy` e depois inspeciona o resultado somente em produção.

## 2026-10-23 — Provisionamento e MFA exigem auditoria persistente
O primeiro usuário é criado por comando interativo confiável usando o hash do Better Auth; signup público continua desativado. A sessão criada pelo bootstrap é revogada. Provisionamento, verificação TOTP e consumo de código de recuperação gravam eventos controlados em AuditEvent. As referências a usuários usam `SET NULL` para preservar a trilha após eventual exclusão da identidade.

## 2026-10-24 — Ativar identidade antes dos módulos clínicos
Após a confirmação do provisionamento da primeira conta em terminal confiável, AUTH_ENABLED foi habilitado somente em Produção para validar login, MFA, recuperação, expiração e revogação. Essa ativação não libera APIs clínicas, CMS ou portais; esses módulos continuam condicionados ao E2E de segurança.

## 2026-10-24 — Workflow editorial com revisão clínica explícita
Conteúdo persistente usa blocos de texto estruturados, sem HTML arbitrário, e controle otimista por versão. ADMIN pode preparar e enviar textos para revisão; somente DOCTOR com MFA publica ou retira conteúdo público. Arquivamento é reversível. A importação inicial cria apenas slugs ausentes para nunca sobrescrever edições do CMS.

## 2026-10-24 — Agenda interna antes do autoagendamento público
A Fase 5A opera somente para médico/secretaria com MFA e pacientes previamente provisionados. `/agendar` continua demonstrativo até identidade do paciente, aviso de privacidade, retenção, subprocessadores e confirmação de contato estarem definidos. Agenda própria do médico é um escopo administrativo separado do vínculo clínico e não libera prontuário.

## 2026-10-24 — PostgreSQL como garantia final de concorrência
Verificação de disponibilidade na aplicação melhora a resposta, mas não evita corrida entre instâncias. Consultas usam intervalos UTC, buffers calculados pelo servidor, lock transacional por médico e exclusion constraints GiST. Criação também exige chave de idempotência; cancelamento preserva histórico e libera o intervalo sem exclusão física.

## 2026-10-24 — Revogação de sessões por rota própria
O painel de conta encerra apenas outros acessos ativos e preserva a sessão que iniciou a operação. A equipe precisa de MFA nessa sessão. A resposta informa somente quantidade; tokens, IP e user-agent não são projetados. Exclusão e auditoria são atômicas, com rate limit compartilhado. Endpoints crus de sessão ficam desativados; recursos de conta são expostos somente por wrappers com autorização e auditoria próprias.

## 2026-10-25 — Troca de senha atômica pela aplicação
A aplicação recebe somente senha atual, nova senha e confirmação; usuário e sessão vêm do contexto autenticado. O hash e a verificação continuam a cargo do Better Auth. Lock por usuário, troca da credencial, revogação das outras sessões e auditoria formam uma única transação. A sessão atual permanece válida porque a operação exige a senha atual e MFA quando a conta usa 2FA. O endpoint cru do provedor continua desativado.

## 2026-10-25 — Retirar o protótipo e ativar portais por papel
As decisões de 23 e 24 de outubro preservaram uma demonstração enquanto identidade e agenda eram construídas. Com esses controles implementados, `index.html`, `/demonstracao.html` e o estado fictício de agendamento deixam de fazer parte do produto. `/agendar` passa a encaminhar ao painel protegido ou ao primeiro contato, sem coletar dados publicamente.

`/painel` é a entrada autenticada e apresenta a união dos módulos autorizados pelos papéis da sessão. O paciente recebe uma visão somente leitura das próprias consultas, filtrada pelo `userId` autenticado. O administrador recebe resumo editorial e configurações autorizadas, sem agenda, pacientes ou prontuário. Não haverá credencial administrativa padrão: `ADMIN` continua sendo provisionado interativamente em terminal confiável e exige MFA.

## 2026-10-25 — Remover o segundo fator do produto
Por decisão explícita do responsável, o 2FA foi removido do código: plugin `twoFactor` do Better Auth, `/verificar-acesso`, cadastro de autenticador em `/conta`, códigos de recuperação, `mfaVerifiedAt`, guardas de MFA e auditoria `MFA_*`. O login passa a usar apenas senha provisionada, sessão em banco e autorização por papel, que continuam obrigatórias e validadas no servidor. O schema não foi alterado: `TwoFactor` e `Session.mfaVerifiedAt` permanecem sem uso para evitar migration destrutiva em Produção; uma limpeza de schema pode ser planejada depois. Riscos aceitos: perda do segundo fator para contas administrativas, dependência exclusiva da senha e revisão da política de segurança antes de dados reais.

## 2026-10-25 — Segundo fator acontece antes da sessão
No segundo login de equipe o provider não cria sessão: devolve `twoFactorRedirect` e apenas o cookie temporário do segundo fator. Por isso `/verificar-acesso` precisa renderizar o formulário para visitante sem sessão e as páginas protegidas precisam reconhecer esse cookie para enviar a pessoa à verificação, nunca ao login — e nunca conceder acesso. O MFA da equipe continua obrigatório; nenhuma rota foi liberada sem o fator confirmado.

A bateria E2E dos quatro papéis depende de PostgreSQL local e sessão real. Para que a aceitação não fique apenas manual, os critérios viraram teste: módulos, rótulos, MFA obrigatório, permissões permitidas/negadas e titularidade ficam fixados em `tests/role-matrix.test.mjs`; o guarda e a permissão de cada página e API, a validação de origem das mutações e a correspondência entre card de `/painel` e página real ficam fixados em `tests/protected-route-guards.test.mjs`. Isso não substitui o E2E: ele continua obrigatório para senha, TOTP, cookie, redirecionamentos e auditoria em banco. A entrega também aceita que o ambiente de desenvolvimento pode não ter Docker; nesse caso o bloqueio deve ser documentado em vez de apontar o Cline para Produção.

## 2026-10-25 — Aceite da agenda automatizado, local e sem dados pessoais
O ciclo operacional da Fase 5A deixou de depender de digitação manual. `scripts/e2e-scheduling.mjs` (`npm run e2e:scheduling`) executa por HTTP, contra um servidor local, regra semanal, criação com `Idempotency-Key`, repetição idempotente, conflito de sobreposição, reagendamento, versão obsoleta, cancelamento, repetição do cancelamento, liberação do horário e as negações de paciente e secretaria.

Guardas permanentes: o script exige `--confirm E2E`, recusa qualquer host que não seja `localhost`, `127.0.0.1` ou `::1` (inclusive Produção) e recusa URL com caminho ou credenciais embutidas. As identidades fictícias vêm de `.env.local.accounts`, fora do Git, e a saída contém apenas booleanos — nunca e-mail, senha, nome, identificador de paciente ou horário individual. A regra criada pelo aceite é desativada no final e uma consulta que fique confirmada por falha é cancelada, para não deixar o banco local sujo.

O script respeita os limites do próprio servidor: espera a janela de mutações por minuto e, em `429` do login, aguarda `Retry-After` antes de tentar novamente. A automação nunca afrouxa o limite para passar.

O cancelamento é idempotente por decisão do store (repetir devolve `200` sem novo evento e sem nova versão). O aceite fixa esse comportamento como invariante; o produto não foi alterado para satisfazer o teste. O ciclo é complementar ao E2E de papéis: ele cobre a operação da agenda, não substitui o aceite de login e permissões descrito em `docs/E2E_5A_ROLES.md`.

## 2026-10-25 — Aceite da conta com senha rotacionada e reversível
`npm run e2e:account` executa o aceite do marco 4D em dois acessos simultâneos da identidade fictícia `PATIENT`: revogação dos outros acessos com preservação da sessão atual, `401` sem sessão, `403` sem origem canônica, `404` nos endpoints crus do provedor, senha atual errada recusada, troca efetiva, senha antiga rejeitada, nova senha aceita e restauração da senha original do arquivo de identidades.

A troca é deliberadamente reversível: a senha nova é gerada em memória, nunca é impressa e é restaurada ao final, para que `.env.local.accounts` continue válido. Como o servidor limita a troca a 5 tentativas por 15 minutos, o script mantém `.e2e-account.lock` (ignorado pelo Git) e recusa execuções dentro de 16 minutos com `E2E_ACCOUNT_COOLDOWN`. A alternativa — executar duas vezes na mesma janela — poderia consumir a cota no meio da troca e deixar a senha local alterada; por isso a espera é obrigatória, não uma conveniência.

Os dois aceites passaram a compartilhar `scripts/lib/local-e2e.mjs`, que concentra alvo local obrigatório, confirmação explícita, leitura das identidades fictícias, cliente HTTP com cookie jar, espera pela janela do provedor em `429` e resumo apenas booleano. Nenhum dos scripts escreve `.env*`, imprime credenciais ou aceita host externo.

## 2026-10-25 — Identidade visual navy e homepage modular
A cor principal deixa de ser verde e passa a ser azul navy (`#0a1f44`/`#07162b`), com azul de apoio (`#1d4ed8`/`#2f6fed`), fundo off-white azulado (`#f6f8fc`) e superfícies brancas. A troca ocorre nos tokens globais e nas cores fixas do design system; cores semânticas de sucesso, alerta, erro e status não foram alteradas para preservar leitura operacional.

A homepage deixa de ser uma sequência editorial clara e passa a ser modular: hero escuro com retrato e cards flutuantes, faixa de diferenciais, pilares de cuidado, áreas de acompanhamento, bloco do médico, timeline de atendimento, leituras do blog, FAQ e CTA final. A vitrine do blog usa somente artigos estáticos publicados, sem consulta ao banco na home. Nenhum dado profissional, valor, disponibilidade ou depoimento foi inventado; a apresentação do médico segue informando que formação e registros serão publicados após confirmação.
## 2026-10-25 — Privacidade registrada como pendência explícita, não como política
O projeto exigia definir controlador, bases legais, retenção, subprocessadores, backup/restore e resposta a incidentes antes da Fase 5B, mas nenhum documento separava o fato verificado no código da decisão que ainda pertence ao responsável. `docs/PRIVACY.md` passa a fazer essa separação: inventário de dados conferido em `prisma/schema.prisma` e em `src/`, localização da infraestrutura, controles já implementados e seis decisões (D1–D6) marcadas como pendentes, cada uma com pergunta, opções e impacto técnico.

O agente não escolheu controlador, base legal, prazo de retenção, operador, rotina de backup nem fluxo de incidentes. A tabela de aprovação só pode ser preenchida com decisão real; sem isso, a 5B continua bloqueada e o ambiente segue restrito a identidades fictícias.

Fatos que sustentam o registro: não há integração externa no código (sem e-mail transacional, analytics, chat, pagamento, storage ou mídia de terceiros); o site usa apenas o cookie de sessão do Better Auth; os dados ficam na Vercel e no Prisma Postgres em `iad1`, o que exige decisão sobre transferência internacional; `AuditEvent` não guarda conteúdo clínico, nome, e-mail, IP ou corpo HTTP; e não existe rotina de retenção, anonimização, expurgo ou teste de restauração — cancelamentos preservam o registro.

A página pública `/privacidade` afirmava “verificação em duas etapas” mesmo depois da remoção do segundo fator em 25/10/2026. O texto passou a descrever credencial protegida por hash, sessões de servidor, cookie único de sessão, ausência de rastreadores de publicidade e a pendência de aprovação da política. A correção é de exatidão informacional, não de produto.

`tests/privacy-record.test.mjs` é a guarda permanente: impede remover o registro, marcar decisão como aprovada sem linha de aprovação preenchida, gravar e-mail, senha, token ou URL de banco no documento, deixar de referenciá-lo em `CLINE_START.md` e `README.md`, ou reintroduzir na página pública um controle que não existe mais.

## 2026-10-25 — Inventário de privacidade somente agregado, local e fora do build
As decisões D3 (retenção), D5 (escopo de backup) e D6 (escopo de incidente) precisam de números, mas não de dado pessoal. `npm run privacy:check` (`scripts/check-privacy.mjs`) lê o banco em transação `RepeatableRead` com `SET TRANSACTION READ ONLY` e publica apenas contagens por categoria, idade em dias inteiros do registro mais antigo e booleanos de consistência.

A recusa acontece antes de criar o cliente Prisma: sem `DATABASE_URL` o comando responde `DATABASE_URL_MISSING`; com host diferente de `localhost`, `127.0.0.1` ou `::1` responde `DATABASE_URL_NOT_LOCAL`. Erros do provedor nunca são impressos, porque podem carregar host ou credencial. A saída não inclui identidade, contato, token, identificador de recurso nem horário individual — o mesmo critério já usado pelos checkers e aceites anteriores.

O comando fica fora do build de produção, ao contrário de `scheduling:check`. Os registros legados de `TwoFactor` e `Verification`, ainda presentes por causa da retirada do segundo fator sem migration destrutiva, são um fato a considerar na retenção e não uma falha de build. Transformá-los em check obrigatório bloquearia deploy por dado histórico esperado; mantê-los como contagem preserva a informação sem alterar o pipeline.

O inventário não decide retenção, backup ou resposta a incidentes. Ele apenas reduz a incerteza das seis decisões registradas em `docs/PRIVACY.md` e continua exigindo aprovação do responsável antes da Fase 5B.

## 2026-11-09 — Identidade visual do manual aplicada ao produto

O material `docs/identidade visual/Apresentação Identidade Visual Douglas Vaz.pdf` passa a ser a fonte da marca, substituindo a paleta navy escolhida em 25/10/2026. Valores exatos lidos nas pranchas do próprio material: azul profundo `#023859`, azul principal `#0367A6`, azul médio `#0379A6`, ciano `#049DBF` e cinza claro `#F2F2F2`. Os neutros de texto e borda do produto (`#0B1A31`, `#55657D`, `#DCE4F0`) foram mantidos para não abrir uma segunda paleta neutra, e as cores de status existentes foram preservadas em tokens (`success`, `warning-text`, `danger`, `info`, `neutral`) com pares conferidos em AA.

A implementação vive em `src/styles/tokens.css`, importada antes de `globals.css`; o `:root` legado passou a referenciar os tokens, de modo que as 260 classes existentes herdaram a marca sem renomeação. A serifa `Georgia` saiu de títulos e do wordmark porque não pertence à identidade; até a fonte oficial ser entregue, `--font-display` usa a pilha de sistema.

O símbolo vetorial e o nome da fonte **não foram recuperados**: a apresentação é um export de Figma com o texto convertido em contorno (Type3), sem `ToUnicode` utilizável. O lockup do header/rodapé passa a ser o wordmark tipográfico com o descritor `PSIQUIATRIA`, sem recriar o cérebro/balão de fala — recriar a geometria da marca seria inventar ativo. As pendências (fonte, SVG, HEX do rosa, área de proteção, uso da assinatura, direitos das fotos) estão registradas em `docs/DESIGN_SYSTEM.md`.

`tests/design-tokens.test.mjs` é a guarda permanente: valida a paleta exata, impede cor nova fora dos tokens, impede o retorno da paleta navy, exige piso de 12px, recusa token inexistente e alfa colado em `var()`, e recalcula os contrastes AA. Os 89 hex legados que ainda restam em `globals.css` (168 ocorrências) estão em `legacyAllowlist`, que só pode encolher.

O hero da home permanece escuro (azul profundo da marca) porque converter a home para superfície clara exige redesenho de contraste dos elementos flutuantes; a decisão fica registrada como pendência de direção visual, não como identidade aplicada.

O repositório `nextlevelbuilder/ui-ux-pro-max-skill` foi avaliado e **não foi adicionado** como dependência nem instalado como skill: é um conjunto de bases de recomendação genéricas (com `--design-system` próprio, que proporia paleta e fontes alheias à marca) e assume pilhas como Tailwind/shadcn, ausentes neste projeto. Usei apenas suas verificações como checklist manual — a origem dos itens de contraste, piso de 12px e alvo de 44px aplicados aqui. Nenhuma instalação `npm`/Python foi feita e nenhum arquivo da skill entrou no repositório.

## 2026-11-09 — Produto de instância única com papéis acumulados no titular

O produto não é SaaS nem multi-tenant: atende exclusivamente o Dr. Douglas Vaz, em uma clínica única, com um profissional. Isso deixou de ser contexto informal e passou a regra em `.clinerules/00-project-context.md` e `.clinerules/06-auth-rbac-and-audit.md`.

O titular é médico **e** administrador. A conta dele acumula `DOCTOR` e `ADMIN`, e `/painel` já renderiza a união sem duplicata porque `modulesForRoles` filtra definições por interseção de papéis. A acumulação é explícita — dois registros em `UserRole` — e **não cria herança**: ADMIN continua sem agenda, paciente ou prontuário; quando ele opera a agenda, é o papel DOCTOR que autoriza. Nenhuma regra do tipo “se for o dono, libere” foi criada.

Para viabilizar a mesma conta sem SQL manual, `scripts/provision-access.mjs` ganhou `--add-role <PAPEL>`: exige conta existente, é incompatível com `--role`/`--name`, não cria usuário nem pede senha, é idempotente quando o papel já existe, cria o perfil `Doctor`/`Patient` que faltar e grava `AuditEvent(action:'ROLE_GRANTED', source:'TRUSTED_CLI')` na mesma transação. Não houve migration: `AuditEvent.action` é `String`. Sessões não são revogadas porque os papéis são lidos por requisição em `src/server/auth/session.ts`. A saída continua apenas com agregados — nunca e-mail, nome ou identificador.

## 2026-11-09 — Playwright como padrão de teste de frontend

Todo fluxo de interface passa a ser aceito em navegador. `@playwright/test` foi adicionado como **devDependency** (não entra no bundle) com Chromium, e `playwright.config.ts` recusa qualquer `E2E_BASE_URL` que não seja loopback, espelhando a política dos aceites já existentes em `scripts/lib/local-e2e.mjs` — que também é reutilizado para ler as identidades fictícias e autenticar.

Os specs cobrem páginas públicas (status, `h1` único, ausência de erro de console, overflow em 360/768/1440), guardas de rota anônimas, união de papéis no `/painel` e os invariantes da identidade visual no navegador (cor primária computada, piso de 12px, alvo de 44px, foco visível). `test-results/`, `playwright-report/` e `blob-report/` ficam fora do Git. A instalação foi autorizada explicitamente pelo responsável em 09/11/2026.

## 2026-11-10 — Decisões de privacidade D1–D6 aprovadas

O responsável aprovou explicitamente, em 10/11/2026, os seis defaults propostos em `docs/PRIVACY.md`: D1 controlador é o profissional titular, encarregado é o próprio titular e o canal atende pedidos de titular; D2 conta/agenda por execução de contrato, auditoria por legítimo interesse documentado, cookies estritamente necessários e sem consentimento para saúde enquanto não houver módulo clínico; D3 expiração própria para artefatos efêmeros, 5 anos para auditoria, 20 anos para consultas e histórico editorial permanente; D4 manter Vercel e Prisma Postgres em `iad1` com DPA e lista publicada; D5 backup diário com retenção de 30 dias, RPO/RTO de 24h e teste trimestral; D6 avaliação em 24h, comunicação ao titular e à ANPD e registro restrito.

As consequências técnicas foram executadas junto da aprovação. `scripts/apply-retention.mjs` (`npm run retention:apply`) implementa D3 com dry-run por padrão, recusa de banco não local, confirmação explícita e saída apenas agregada; a primeira execução registrada removeu 15 sessões expiradas, 4 registros de verificação e 2 limites de API, sem tocar consulta ou auditoria — categorias com guarda histórica são apenas reportadas, porque as FKs `Restrict` exigem procedimento próprio. D5 está em `docs/BACKUP_RESTORE.md`, com dump, restauração em banco descartável e contagens idênticas entre origem e destino.

A regra da Fase 5B muda: a implementação fica autorizada, inclusive com dado fictício em desenvolvimento e testes. O uso com dado real de paciente continua condicionado à publicação do canal oficial do titular em `/privacidade` (critério 2 de `docs/PRIVACY.md` §6). O canal é o único item aberto em D1 e não foi inventado: será preenchido quando o responsável informar o endereço oficial. O gate deixa de ser "5B bloqueada" e passa a ser "5B autorizada, dado real condicionado ao canal publicado".

## 2026-11-10 — Fase 5B: solicitação de horário aprovada pela equipe

O paciente autenticado passou a **solicitar** um horário real do catálogo e a acompanhar a decisão da equipe. A escolha do responsável foi por solicitação pendente com aprovação humana, e não por confirmação imediata como previa `docs/phases/PHASE-5.md`; a previsão histórica recebeu nota datada.

A implementação preserva a rede de segurança da 5A: a nova entidade `AppointmentRequest` é **aditiva**, e `Appointment`, seus enums e as duas exclusion constraints GiST continuam intactos. A solicitação não reserva o intervalo; a aprovação revalida a disponibilidade e cria a consulta pelo mesmo core transacional, com lock por médico, catálogo do servidor, evento e auditoria na mesma transação. Um conflito de horário na aprovação retorna 409 e a pendência permanece na fila.

O paciente recebeu três permissões próprias — `appointment.request`, `appointment.request.cancel` e `appointment.cancel` — sempre com `patientUserId` igual ao `userId` da sessão. `appointment.write` continua exclusiva da equipe, de modo que acumular papéis não concede reagendamento, disponibilidade ou agenda da clínica. Aprovar e recusar exigem `appointment.write`; ADMIN não decide.

Decisões operacionais registradas: no máximo uma pendência ativa por paciente e uma por par (médico, horário), garantidas por índices parciais únicos; `expiresAt` igual ao início do horário, com transição para `EXPIRED` aplicada no próprio fluxo, sem rotina agendada; a consulta criada na aprovação tem como autoria o usuário da equipe que aprovou, ficando o vínculo com o pedido em `AppointmentRequest.appointmentId`; a recusa **não** coleta motivo nem texto livre. A trilha de auditoria usa `APPOINTMENT_REQUEST_CREATED`, `APPROVED`, `REJECTED`, `WITHDRAWN` e `EXPIRED`, com origem `PATIENT_PORTAL`, `SCHEDULING_API` ou `SYSTEM_EXPIRY`, sem duplicar conteúdo.

A retenção da nova tabela foi proposta em `docs/PRIVACY.md` como **D7** (5 anos após a decisão) e permanece **pendente de aprovação** do responsável; `retention:apply` apenas reporta as pendências expiradas e não apaga solicitações, consultas ou auditoria.


## 2026-11-10 — Dashboard unificado com menu lateral e três perfis de interface

**Contexto.** O painel era uma grade de cartões e cada área (`/admin`, `/medico/*`, `/conta`, `/paciente`) era uma página isolada com cabeçalho e rodapé do site público. O titular é a mesma pessoa em `DOCTOR` e `ADMIN`.

**Escolha.** (1) Todas as áreas autenticadas passam a viver sob `/painel/*` dentro de um dashboard com menu lateral único (gaveta no mobile), alimentado por `navigationForRoles`. (2) A interface expõe três perfis — Médico e administrador, Secretaria e Paciente — derivados dos papéis gravados (`profileForRoles`). (3) As rotas antigas redirecionam com 308 para as novas.

**Consequências.** A unificação é **somente de apresentação**: `Role`, `UserRole`, `policy.mjs`, provisionamento e guards server-side não mudaram; `ADMIN` isolado continua sem agenda por herança e o acesso à agenda do titular vem de `DOCTOR`. Fundir os papéis no banco (3 valores no enum) fica **pendente de decisão formal** e de migration própria. Não há dark mode: os componentes usam tokens (`--sidebar-width`, `--topbar-height`, `--z-sidebar`) para permitir a evolução.

---

## Decisão de produto — instância única e painel unificado (10/11/2026)

O sistema é uma aplicação própria do consultório do Dr. Douglas Vaz, não um SaaS. O Dr. Douglas Vaz é o único médico e também o administrador; essas funções pertencem à mesma pessoa e devem ser apresentadas em uma única conta e uma única Área profissional. Não deve existir alternância Médico/Admin nem duas navegações para o titular. A união dos grants técnicos existentes deve resultar em uma navegação sem duplicatas. O portal do paciente é uma experiência separada.

A interface profissional deve usar sidebar desktop persistente/colapsável e navegação mobile adaptada (drawer e, quando útil, bottom navigation). O portal do paciente terá navegação própria com a mesma identidade visual. A identidade oficial e os assets estão em `docs/identidade visual/`; as regras estão em `docs/VISUAL_IDENTITY.md`.

Esta decisão atualiza a apresentação e a organização de navegação; não autoriza por si só novos módulos clínicos, novos dados coletados ou mudanças de segurança, privacidade, schema ou permissões. Documentos de fases anteriores que descrevam ADMIN e DOCTOR como pessoas distintas ficam como histórico e devem ser lidos à luz desta decisão.

---

## 2026-11-11 — Sidebar recolhível e barra inferior derivada das permissões

**Contexto.** A casca de 10/11 já tinha menu único, gaveta acessível e redirects 308, mas a sidebar do desktop não recolhia, a topbar mobile mostrava um título fixo (“Painel”) e o mobile dependia apenas da gaveta, mesmo para perfis com poucos destinos.

**Escolha.** (1) A sidebar desktop recolhe para 76 px (`--sidebar-width-collapsed`) e a preferência fica em `localStorage`, aplicada **depois** da hidratação para não gerar mismatch nem animação no carregamento. (2) Recolhida, os rótulos são clipados em vez de removidos: o nome acessível permanece e o `title` oferece tooltip nativa — um pseudo-elemento de tooltip seria recortado pelo `overflow-y:auto` da sidebar. (3) A topbar mobile exibe a seção atual via `sectionForPath`. (4) A barra inferior mostra no máximo três destinos prioritários (`overview`, `schedule`, `content`, `patient`, `account` filtrados pelas permissões) mais “Mais opções do menu”, que abre a mesma gaveta; `admin` nunca entra na barra.

**Consequências.** Continuam sendo apenas apresentação: nenhuma permissão, rota, schema ou provisionamento mudou, e cada página mantém o guard próprio. Em 320 px a barra cabe com alvos de 44 px e o conteúdo reserva `--app-bottom-nav-height`; perfis com mais de três módulos alcançam o restante pela gaveta. A decisão de limitar a três destinos e de deixar `admin` fora da barra pode ser revista se a operação passar a usar a administração como destino frequente no celular.

---

## 2026-12-16 — Reconstrução limpa do zero (Marco 1): tokens puros, fontes oficiais, duas cascas autenticadas e menu governado por `implemented`

**Contexto.** O repositório foi reiniciado no commit `c18f021` mantendo apenas `.clinerules/` e `docs/` para reconstruir o sistema do Dr. Douglas Vaz do zero, sem herdar dívidas históricas (como 85 hexadecimais legados no CSS global, fallback provisório de fonte do sistema ou resíduos de 2FA no schema inicial).

**Escolha.**
1. **Design system puro desde a origem:** `src/styles/tokens.css` declara os cinco tons institucionais oficiais (`#0367A6`, `#023859`, `#0378A6`, `#049DBF`, `#F2F2F2`) e as fontes `DM Sans` e `Gantari` auto-hospedadas por `next/font/google`; `src/app/globals.css` tem **zero** valores hexadecimais literais (guarda permanente em `tests/design-tokens.test.mjs`). Os assets oficiais em `docs/identidade visual/` foram preservados intactos e copiados para `public/brand/` e `public/images/`.
2. **Duas experiências autenticadas distintas na camada de casca:** `AppShell` diferencia visual e semanticamente o **Painel profissional** (`data-experience="professional"`, superfície estruturada em `#023859`, unificando `DOCTOR` + `ADMIN` na conta única do Dr. Douglas Vaz sem seletor de papel e atendendo `SECRETARY` no escopo permitido) e o **Portal do paciente** (`data-experience="patient"`, superfície clara e acolhedora com navegação e rótulos próprios em desktop e mobile).
3. **Menu estritamente fiel ao código implementado:** `PANEL_MODULES` em `src/modules/account/panel-access.mjs` mantém o catálogo canônico, mas filtra por `implemented: true` por padrão. No Marco 1 apenas `Visão geral` (`/painel`) e `Minha conta e segurança` (`/painel/conta`) são exibidos; `Conteúdos`/`Administração` (Marco 2) e `Agenda`/`Meus atendimentos` (Marco 3) só entram no menu quando suas rotas, APIs e testes estiverem concluídos.

**Consequências.** A CSP permanece 100% `'self'` (sem chamadas a servidores externos de fontes), não há links quebrados ou telas simuladas no painel, e a evolução dos Marcos 2 e 3 ocorrerá por migrations incrementais sobre a baseline limpa `20261216000000_init_foundation` (13 tabelas).

---

## 2026-12-17 — Liberação da conexão de agentes e ferramentas

**Contexto.** As regras anteriores em `.clinerules/` e `docs/PRIVACY.md` continham bloqueio absoluto contra conectar Cline/Codex/agentes a serviços externos ou ao ambiente/banco de Produção.

**Escolha.** Por decisão explícita do responsável em 17/12/2026, foi removida a proibição de conectar agentes/ferramentas. Permanecem vigentes a proteção contra exposição/versionamento de segredos em logs, chat ou commits, a proibição de usar dados reais de pacientes em testes/fixtures e a proteção contra comandos destrutivos (`drop`, `truncate`, `migrate reset` ou suítes E2E de mutação) contra Produção.

---

## 2026-12-17 — Fase 6 (prontuário, receitas e documentos clínicos) mantida atrás dos Gates G1–G4

**Contexto.** O `docs/ROADMAP_CLINICAL.md` documenta as Fases 6A–6F (prontuário eletrônico psiquiátrico, receituário digital com assinatura ICP-Brasil, cofre privado de documentos, telemedicina, lembretes e escalas), mas condiciona a primeira migration de dados de saúde ao fechamento dos Gates G1–G4. Em 17/12/2026 o responsável questionou se a documentação já autorizava iniciar esse desenvolvimento; após releitura de `docs/ROADMAP_CLINICAL.md` §2 e §5, `.clinerules/05-security-privacy-lgpd.md`, `docs/PRIVACY.md` §7 e `docs/CLINE_NEXT.md`, determinou **seguir a recomendação da documentação**.

**Escolha.**
1. Nenhuma tabela, enum, permissão (`clinical.*` / `prescription.*`), rota, API ou tela clínica é criada enquanto G1–G3 estiverem abertos; `PANEL_MODULES` continua com `implemented: true` apenas para os seis módulos operacionais existentes e `/privacidade` mantém a declaração de ausência de prontuário neste marco.
2. Segue-se o sequenciamento recomendado em `docs/ROADMAP_CLINICAL.md` §5: **Etapa Preliminar** (decisões do titular) → **Onda 1** (6C base + 6A + 6B).
3. **D7** (retenção de 5 anos de `AppointmentRequest` decididas) permanece **sem aprovação** e **D1** (canal oficial do titular) permanece pendente de informação real do titular, sem valor inventado.
4. A estratégia do Gate **G4** fica registrada tecnicamente: o Better Auth instalado é `1.7.30` e expõe o plugin `two-factor` (TOTP), mas **não** expõe plugin de *passkey* (`better-auth/plugins/passkey` não resolve); reautenticação recente ou step-up TOTP são as alternativas sem dependência nova, e passkey exigiria pacote adicional.

**Consequências.** O produto permanece sem dados de saúde e sem exposição regulatória até que o responsável aprove formalmente D7, informe D1/CRM/RQE, aprove o aditivo LGPD do Art. 11 e defina a modalidade de assinatura ICP-Brasil e o storage privado. O status e o item exato de decisão de cada gate estão em `docs/ROADMAP_CLINICAL.md` §2.1.

---

## 2026-12-17 — Dossiê de fechamento dos Gates G1–G4 e guarda automatizada de escopo clínico

**Contexto.** A Etapa Preliminar de `docs/ROADMAP_CLINICAL.md` §5 depende de decisões do responsável (D7, D1, G2, G3 e G4), mas os itens estavam espalhados entre `ROADMAP_CLINICAL.md`, `PRIVACY.md`, `DECISIONS.md`, o código de retenção e o pacote instalado do Better Auth. Além disso, a “regra de avanço” de 17/12/2026 (não criar escopo clínico com gates abertos) existia apenas como texto, sem verificação automatizada.

**Escolha.**
1. Criado `docs/GATES_G1_G4.md`, dossiê operacional com a linha de base técnica verificada em 17/12/2026, o passo a passo de D1, o texto proposto de D7, o rascunho do aditivo LGPD de dados sensíveis (Art. 11, II, “f”) para `docs/PRIVACY.md` e `/privacidade`, o comparativo das opções de assinatura ICP-Brasil e de storage privado (G3), o comparativo das opções de reforço de autenticação verificadas contra o Better Auth 1.7.30 (G4), os critérios de evidência de fechamento e um formulário de decisão em branco.
2. Criada a guarda `tests/clinical-gates.test.mjs`: enquanto qualquer gate estiver declarado **Aberto** em `docs/ROADMAP_CLINICAL.md` §2.1, o teste falha se existir permissão, modelo Prisma planejado da Fase 6, módulo implementado no painel, rota clínica em `src/app` ou remoção da declaração de ausência de prontuário em `/privacidade`; também impede que o formulário de decisão do dossiê seja preenchido sem decisão real e mantém D7 marcada como sem aprovação enquanto G1 estiver aberto.
3. Nenhum gate foi declarado fechado e nenhuma aprovação, data ou evidência foi registrada em nome do responsável. Nenhuma linha de código clínico, migration, permissão, rota ou tela foi criada.

**Consequências.** O fechamento dos gates passa a ter um caminho operacional único e verificável; o dossiê não substitui a decisão do responsável nem parecer jurídico. Quando o responsável decidir, a mesma alteração deve atualizar `docs/DECISIONS.md`, `docs/PRIVACY.md` §8, `scripts/apply-retention.mjs` (D7) e a linha de status em `docs/ROADMAP_CLINICAL.md` §2.1 — o que, por consequência, relaxa a guarda de escopo clínico de forma deliberada e rastreável.

---

## 2026-12-17 — Estados explícitos de carregamento/erro e descoberta pública (sem escopo clínico)

**Contexto.** A tarefa pendente naquele momento dependia de decisões do responsável (D7, D1, G2, G3 e G4) e não podia ser executada por inferência. A avaliação do estado do produto encontrou três lacunas dentro do escopo operacional, sem qualquer relação com dados de saúde: rotas do painel sem estado de carregamento explícito (`loading.tsx` só existia como padrão a implementar, embora `.clinerules/01` e `11` exijam loading/erro/vazio/sucesso explícitos), ausência de contorno de erro para as páginas públicas (apenas `/painel/error.tsx` existia), e ausência de `robots.txt`/`sitemap.xml`. Também foi observado que o selo flutuante do Next.js em desenvolvimento cobria o botão "Sair da conta" e o item "Início" da barra inferior mobile, e que o breadcrumb do topo quebrava em duas linhas em `/painel/administracao/configuracoes`.

**Escolha.**
1. **Carregamento no painel:** `PanelLoadingSkeleton` (`src/components/dashboard/panel-loading.tsx`) reutilizado por `loading.tsx` em `agenda`, `acompanhamento`, `administracao` (cobre `configuracoes`) e `conta`. Skeleton tokenizado, sem `h1`, com `role="status"`, `aria-live="polite"`, `aria-busy="true"`, blocos decorativos `aria-hidden` e pulso neutralizado por `prefers-reduced-motion`. **Nenhum boundary de loading é colocado acima de `/painel/conteudos/[id]`** (nem `src/app/loading.tsx`, `src/app/painel/loading.tsx` ou `src/app/painel/conteudos/loading.tsx`): sob streaming, o `notFound()` do artigo inexistente passaria a responder `200`; removidos os dois boundaries que estavam inicialmente previstos e adicionada guarda em `tests/site-states-and-discovery.test.mjs` para impedir a regressão.
2. **Erro público:** `src/app/error.tsx` (client) reutiliza `SiteShell` e mostra mensagem genérica com `role="alert"`, `reset` e link de volta ao início, sem expor `error.message`, stack ou detalhes internos.
3. **Descoberta pública:** `src/modules/site/public-discovery.mjs` (política pura, com `.d.mts`) concentra `PUBLIC_STATIC_PATHS`, `ROBOTS_DISALLOW_PATHS`, `resolvePublicSiteOrigin` (origem canônica de `BETTER_AUTH_URL`; `http://localhost:3000` apenas fora de Produção; `null` em Produção sem origem válida) e `buildPublicSitemapEntries` (allowlist de rotas públicas + artigos com `publishedAt` válido e não futuro, sem duplicatas). `src/app/robots.ts` e `src/app/sitemap.ts` são metadata routes `force-dynamic`; o sitemap usa `listPublicArticles` (nunca Prisma direto) e tolera falha de banco publicando apenas as rotas institucionais. `robots.txt` bloqueia `/painel`, `/api/`, `/login` e `/primeiro-acesso` — orientação de rastreamento, **não** controle de acesso, que continua server-side.
4. **Breadcrumb e topbar:** `nav.app-breadcrumb` como landmark com `aria-current="page"`; links com `white-space: nowrap`/`flex-shrink: 0` e item atual truncável com reticências.
5. **Desenvolvimento:** `devIndicators: false` em `next.config.mjs` (apenas `isDev`), para o selo do Next.js não cobrir ações da sidebar/barra inferior.

**Consequências.** O painel passa a ter transição visível e anunciada durante a navegação entre rotas com dados, sem alterar a casca, a autorização ou o contrato das APIs; o `404` de `/painel/conteudos/[id]` continua real. Páginas públicas ganham contorno de erro seguro e passam a oferecer `robots.txt`/`sitemap.xml` dinâmicos, úteis para indexação, sem jamais listar rotas autenticadas. Nenhum gate foi fechado, nenhuma permissão/modelo/rota clínica foi criada e `tests/clinical-gates.test.mjs` permanece ativo.


---

## 2026-12-17 — Route groups para carregamento explícito em `/painel` e `/painel/conteudos`

**Contexto.** A entrega de 17/12/2026 deixou `agenda`, `acompanhamento`, `administracao` (inclui `configuracoes`) e `conta` com `loading.tsx`, mas `/painel` (Visão geral, que aguarda `requirePanelPage()` + `getAuthenticatedOverviewData`) e `/painel/conteudos` (que aguarda `requirePermissionPage` + `listEditorialArticles`) continuavam sem estado de carregamento. Criar `src/app/painel/loading.tsx` ou `src/app/painel/conteudos/loading.tsx` foi descartado: sob streaming, esses boundaries transformavam o `notFound()` de `/painel/conteudos/[id]` em resposta `200` (comprovado em navegador na sessão anterior).

**Escolha.**
1. As duas páginas passaram para **route groups próprios**, preservando a URL: `src/app/painel/(inicio)/page.tsx` (resolve `/painel`) e `src/app/painel/conteudos/(lista)/page.tsx` (resolve `/painel/conteudos`). `[id]` e `novo` ficam **fora** dos grupos.
2. Cada grupo recebeu seu `loading.tsx` (`src/app/painel/(inicio)/loading.tsx` e `src/app/painel/conteudos/(lista)/loading.tsx`), ambos Server Components que reutilizam `PanelLoadingSkeleton` — sem CSS novo, sem `h1`, com `role="status"`, `aria-live="polite"`, `aria-busy="true"` e pulso neutralizado por `prefers-reduced-motion`.
3. Como um grupo é um segmento próprio, nenhum boundary de loading fica acima de `/painel/conteudos/[id]`: o `404` real do artigo inexistente permanece.
4. `tests/site-states-and-discovery.test.mjs` passou a exigir os dois novos `loading.tsx`, a inexistência de `src/app/painel/page.tsx` e `src/app/painel/conteudos/page.tsx` (evita conflito de rota) e **nenhum** `loading.tsx` sob `src/app/painel/conteudos/[id]`. Novo caso Playwright em `tests/e2e/editorial-cms.spec.ts` confirma `/painel` e `/painel/conteudos` em `200`, `h1` único, ausência de resíduo do skeleton e `404` real em `/painel/conteudos/<uuid inexistente>`.
5. `tests/security-contracts.test.mjs` e `tests/editorial-workflow.test.mjs` passaram a ler as páginas no novo caminho; nenhuma autorização, permissão, URL ou contrato de API mudou.

**Consequências.** Todas as rotas do painel que consultam dados agora têm carregamento explícito e anunciado, com a casca preservada. O route group é a forma segura de escopar um `loading.tsx` sem atingir rotas irmãs; mover novamente essas páginas para fora do grupo anula o skeleton e reintroduz o risco de `200` em artigo inexistente. Nenhum gate foi fechado e nenhum escopo clínico foi criado.


---

## 2026-12-17 — Home pública lê artigos pelo repositório público (fonte única de conteúdo)

**Contexto.** `src/app/page.tsx` selecionava os três artigos da seção “Leituras educativas” direto de `SEED_ARTICLES` + `filterPublicArticles`, enquanto `/blog`, `/blog/[slug]`, `/sitemap.xml` e `/api/articles` usam `listPublicArticles()` (`src/modules/content/repository.ts`), que lê o banco e só cai para os seeds quando o banco está vazio ou indisponível. Com o CMS em uso, a home ficava defasada: artigo editado ou despublicado no painel continuava na home, artigo novo nunca aparecia e um slug do seed ausente no banco gerava card apontando para `404`. Além disso, com zero artigos publicados a seção ficava com `h2` + botão e grade vazia, sem estado vazio anunciado.

**Escolha.**
1. A home passou a chamar `listPublicArticles()` (em `Promise.all` com `getPublicInstitutionalSettings()`) e a manter `slice(0, 3)`; `SEED_ARTICLES`/`filterPublicArticles` deixaram de ser importados pela página. A allowlist de campos, o filtro de publicação e o fallback para seeds continuam concentrados no repositório.
2. Quando não há artigo publicado, a seção mostra um `div.panel` com `role="status"` e o texto “Nenhum conteúdo publicado no momento”, reutilizando classes e tokens existentes — nenhum CSS novo.
3. `tests/site-states-and-discovery.test.mjs` passou a exigir o repositório público, a ausência dos seeds diretos, o limite de três e o estado vazio; `tests/e2e/public-and-identity.spec.ts` compara os cards da home com os três primeiros itens de `/api/articles`, confirma que cada link `/blog/<slug>` responde `200` e cobre o estado vazio quando a lista vem vazia.

**Consequências.** A home, o blog, o sitemap e a API pública passam a compartilhar a mesma fonte de verdade editorial: publicar, editar ou despublicar no painel reflete em todos eles sem alterar código. Nenhuma rota, API, permissão, migration ou model mudou; os gates clínicos continuam **Abertos**.

---

## 2026-12-17 — Cabeçalhos de segurança em módulo puro com HSTS apenas em produção

**Contexto.** `next.config.mjs` montava CSP e cabeçalhos de hardening inline e não enviava `Strict-Transport-Security`. O repositório já gateia comportamento de produção por `VERCEL_ENV === "production"` (build, migrations, seeds, live reload), mas a política de cabeçalhos não era testável fora do Next.

**Escolha.**
1. A política foi extraída para `src/modules/site/security-headers.mjs` (`buildContentSecurityPolicy`, `buildSecurityHeaders`, `HSTS_MAX_AGE_SECONDS`, `HSTS_HEADER_VALUE`), reproduzindo exatamente os seis cabeçalhos atuais e a CSP de desenvolvimento (que libera `'unsafe-eval'` e WebSocket só para o hot reload).
2. `next.config.mjs` importa o módulo e passa `isProductionDeployment: process.env.VERCEL_ENV === "production"`. O HSTS (`max-age=63072000`) só é acrescentado nesse caso, **sem** `includeSubDomains` e **sem** `preload` para não criar efeito irreversível em subdomínios/domínio personalizado; em `localhost` e preview o cabeçalho não é enviado.
3. `tests/site-states-and-discovery.test.mjs` valida a política pura nos três cenários (desenvolvimento, preview, produção), garante que a CSP de produção não tem `'unsafe-eval'` nem `ws:` e que o config não duplica o cabeçalho. O novo caso Playwright em `tests/e2e/public-and-identity.spec.ts` confere os cabeçalhos na resposta de `/` e a ausência de HSTS no servidor local.

**Consequências.** A superfície de segurança HTTP ganha HSTS em produção sem alterar CSP, isolamento de origem ou permissões, e a política passa a ser verificável por teste unitário. Nenhuma dependência nova; nenhum gate clínico foi fechado.

---

## 2026-12-17 — Autorização expressa da Onda 1 e decisões dos Gates G1–G4 (D7, D8, G3, G4; D1 no painel)

**Contexto.** O dossiê `docs/GATES_G1_G4.md` manteve os Gates G1–G4 abertos com as cinco decisões em branco, e `tests/clinical-gates.test.mjs` bloqueava qualquer escopo clínico enquanto algum gate constasse como **Aberto**. O responsável manifestou-se por escrito no chat de 17/12/2026, autorizando expressamente o desenvolvimento das fases G1–G4 e decidindo cada item, com a orientação de que dados que dependam de confirmação do titular ficam em `/painel/administracao/configuracoes` para preenchimento posterior.

**Escolhas registradas (todas em 17/12/2026; evidência: decisão escrita do responsável no chat de 17/12/2026).**
1. **D7 aprovada como redigida** — manter por 5 anos após a decisão as `AppointmentRequest` recusadas, retiradas e expiradas, alinhadas à trilha de auditoria; a aprovada segue vinculada à consulta (20 anos); nenhuma linha é apagada por `npm run retention:apply`. `scripts/apply-retention.mjs` passa a declarar `status: "approved"`, `retentionYears: 5`, `automaticPurge: false`.
2. **G2 / D8 aprovada como redigida** — aditivo LGPD de dados sensíveis (Art. 11, II, “f”), rascunho v0.1 do dossiê §2.1, transcrito em `docs/PRIVACY.md` §5. **A seção pública de `/privacidade` só é publicada quando a Fase 6 estiver em operação**; até então a página continua declarando ausência de prontuário.
3. **G3** — assinatura ICP-Brasil por **PDF/A próprio + certificado em nuvem (Vidaas/BirdID)** e storage privado **Vercel Blob** (mesmo operador aprovado em D4). Credenciais e certificados ficam exclusivamente em segredo de ambiente; a contratação antecede a ativação do adapter em produção.
4. **G4** — **opção A, reautenticação recente (*fresh session*)**, aplicada a abrir prontuário completo, exportar histórico e assinar documento. Sem dependência nova e sem reintroduzir TOTP.
5. **D1** — permanece dependente de dado real: o titular preenche CRM/RQE, biografia, canais e **e-mail oficial LGPD** em `/painel/administracao/configuracoes` (checklist 3/3), sem envio de dados por chat. O Gate G1 fica **liberado para desenvolvimento**; o uso com dados reais de paciente continua condicionado ao checklist 3/3 e à publicação do canal em `/privacidade`.

**Regra de avanço vigente.** Desenvolvimento da Onda 1 autorizado em **branch/PR**, com dados fictícios e PostgreSQL local. **Produção com dados reais de saúde continua bloqueada** até: D1 preenchida, credenciais de operador (G3) contratadas em segredo de ambiente e deploy autorizado pelo responsável. `scripts/build.mjs` aplica `prisma migrate deploy` em `VERCEL_ENV=production`, então migrations clínicas só chegam à produção quando a branch for mesclada em `main` com autorização.

**Guarda ajustada.** `tests/clinical-gates.test.mjs` mantém o bloqueio de escopo clínico se qualquer gate voltar a constar como **Aberto**, exige o formulário do dossiê preenchido e obriga `/privacidade` a continuar declarando ausência de prontuário enquanto a Fase 6A não existir no código; `tests/privacy-and-retention.test.mjs` passa a exigir D7 e D8 aprovadas em 17/12/2026.

**Consequências.** Os Gates G1–G4 deixam de bloquear o desenvolvimento; a Onda 1 (6C fundação + 6A PEP + 6B documentos) começa na branch `feat/fase6-onda1`. Nenhuma migration, model ou rota clínica foi criada nesta entrada — apenas o registro das decisões e os ajustes de guarda.


---

## 2026-12-17 — Fase 6C (fundação): cofre privado de documentos, criptografia de envelope e storage privado

**Contexto.** Com G3 decidido (PDF/A próprio + certificado em nuvem Vidaas/BirdID; storage privado Vercel Blob) e a Onda 1 autorizada em branch/PR, a fundação da Fase 6C precisava existir antes do prontuário: validação de arquivo confiável, armazenamento 100% privado sem URL pública, criptografia de envelope para narrativas e política de acesso estrita (paciente só nos próprios documentos; `SECRETARY`/`ADMIN` isolado sem acesso).

**Escolhas.**
1. **Criptografia** em `src/modules/clinical/crypto.mjs` (puro, `node:crypto`): `AES-256-GCM` com IV aleatório de 12 bytes, AAD canônico por recurso/campo (`buildClinicalEnvelopeAad`), `keyVersion` para rotação, `sha256Hex`/`sha256HexBytes` e leitura fail-closed de chave (32 bytes base64). Falhas usam códigos (`CLINICAL_DECRYPT_FAILED`, `CLINICAL_KEY_INVALID`), nunca ecoam texto claro ou a chave.
2. **Validação de arquivo** em `src/modules/clinical/document-files.mjs`: allowlist `application/pdf`, `image/jpeg`, `image/png`; detecção por *magic bytes*; rejeição de HTML/SVG/executável; limite de 10 MiB; MIME declarado precisa bater com o detectado; chave de storage opaca `private-documents/<uuid>.<ext>` (sem nome de arquivo original, sem PII).
3. **Storage** em `src/providers/storage/private-storage.ts` (server-only) + `src/modules/clinical/storage-config.mjs`: provedor `vercel-blob` com `access: "private"` exige `BLOB_READ_WRITE_TOKEN` (ou `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`) apenas do ambiente; `local` é aceito somente fora de produção (`CLINICAL_STORAGE_DIR` ou diretório privado do sistema); produção sem credencial falha fechado (`503`). Nenhuma URL pública é emitida — a entrega é streaming autenticado com `Content-Disposition: attachment`, `nosniff` e `Cache-Control: private, no-store`.
4. **Persistência** aditiva (`20261217190000_add_private_document`): `PrivateDocument` + enum `PrivateDocumentKind`, FKs `Restrict` para `Patient` e `User`, checks de tamanho, MIME e formato do `sha256` (21 tabelas, 11 enums, 16 checks; `db:inspect:schema` atualizado e validado localmente).
5. **Autorização e API**: `patient.document` para o próprio paciente (nunca equipe), `clinical.read`/`clinical.write` exclusivos de `DOCTOR`; `POST /api/paciente/documents` (multipart, origem canônica, rate limit por usuário, allowlist) e `GET /api/paciente/documents/[id]/download` (documento de terceiro responde 404); transação com auditoria `PRIVATE_DOCUMENT_UPLOADED`/`DOWNLOADED`/`DOWNLOAD_DENIED` sem PII; remoção best-effort do objeto se a gravação falhar.
6. **Dependência nova**: `@vercel/blob@^2.9.0` (aprovada por G3), com credencial somente em segredo de ambiente e nunca no banco ou no cliente.

**Consequências.** O cofre privado está pronto para receber a Fase 6A (prontuário) e 6B (documentos assinados) sem nova infraestrutura. A UI do paciente para `/painel/documentos` (módulo do portal) fica para a entrega seguinte, junto do PEP. Nada foi publicado: a branch `feat/fase6-onda1` não foi mesclada em `main`, não há deploy e a produção continua sem escopo clínico ativo. Guardas: `tests/clinical-foundation.test.mjs` (7 casos) e `tests/role-matrix.test.mjs` (escopo clínico e documentos privados).


---

## 2026-12-17 — Fase 6A (domínio do PEP): prontuário cifrado, imutável e com sessão fresca (Gate G4-A)

**Contexto.** Com a fundação 6C entregue, faltava a camada de domínio do Prontuário Eletrônico Psiquiátrico: conteúdo estruturado, integridade verificável, imutabilidade após finalização, adendos, reforço de autenticação e auditoria sem texto clínico.

**Escolhas.**
1. **Schema aditivo** (`20261217200000_add_clinical_encounters`): `ClinicalEncounterStatus`, `Session.clinicalStepUpAt` (nullable) e `PatientClinicalSummary`, `ClinicalEncounter`, `ClinicalEncounterAddendum` com FKs `Restrict`. Checks: `version >= 1`, formato do `sha256`, `keyVersion >= 1` no adendo e `FINALIZED` sempre com `finalizedAt` + `contentSha256`. `db:inspect:schema` atualizado (24 tabelas, 12 enums, 22 checks, `ready`).
2. **Conteúdo estruturado** (`src/modules/clinical/encounter-content.mjs`): quatro blocos fixos (`anamnese`, `exameEstadoMental`, `hipotesesDiagnosticas`, `conduta`) com limites por campo, rejeição de campo desconhecido, canonização em ordem fixa (hash determinístico) e texto de adendo normalizado. Campos desconhecidos são recusados (evita texto clínico fora do prontuário).
3. **Criptografia e integridade**: todo o conteúdo narrativo é gravado só como envelope `AES-256-GCM` com AAD por recurso (`ClinicalEncounter`/`ClinicalEncounterAddendum`), `contentSha256` sobre o canônico; na abertura o servidor decifra, reverifica o hash e falha fechado em divergência (`INTEGRITY_MISMATCH`). Chave apenas em `CLINICAL_ENCRYPTION_KEY`; sem chave, as operações respondem `ENCRYPTION_UNAVAILABLE`.
4. **Imutabilidade**: rascunho `IN_PROGRESS` usa versão otimista; `FINALIZED` não aceita update nem delete (inexiste função de exclusão) — retificações só por adendo com carimbo UTC. As transições usam `updateMany` condicionado a `status: "IN_PROGRESS"` + `version`, fechando corrida entre dois salvamentos/finalizações.
5. **Gate G4-A**: abrir, salvar, finalizar e adendar exigem `Session.clinicalStepUpAt` dentro de 15 minutos; a marcação só é concedida por `POST /api/clinical/step-up` (senha atual via Better Auth, origem canônica, rate limit 5/15 min, auditoria `CLINICAL_STEP_UP_GRANTED`/`REJECTED`, marcação apenas da sessão atual).
6. **Autorização e escopo**: `clinical.read`/`clinical.write` exclusivos de `DOCTOR`; médico resolvido por `Doctor.userId = actor.userId`; nenhum `patientId`/`doctorId` do cliente é autoridade. Auditoria `CLINICAL_ENCOUNTER_CREATED`/`UPDATED`/`FINALIZED`/`ADDENDUM_ADDED`/`OPENED` sem texto clínico.

**Consequências.** O prontuário está pronto em domínio/persistência e coberto por testes unitários e de contrato (`tests/clinical-encounters.test.mjs`). **Ainda não há UI nem API HTTP de prontuário**: `/painel/prontuarios`, o módulo no painel, o atalho na agenda e a seção pública de `/privacidade` (aprovada em D8) ficam para a entrega seguinte. Nada saiu da branch `feat/fase6-onda1`: sem merge em `main` e sem deploy.

## 2026-12-17 — Fase 6A (HTTP e UI): rotas do prontuário, módulo exclusivo do médico e publicação da seção D8

**Contexto.** Com o domínio 6A pronto, faltavam as rotas HTTP, a interface `/painel/prontuarios`, o item de navegação exclusivo do médico, o atalho na agenda e a publicação da seção pública já aprovada em D8. O responsável autorizou commit/push na branch `feat/fase6-onda1`, mantendo merge em `main` e deploy fora do escopo.

**Escolhas.**
1. **Rotas**: `GET/POST /api/clinical/encounters`, `GET/PATCH /api/clinical/encounters/[id]`, `POST /api/clinical/encounters/[id]/finalize` (subrota explícita em vez de `POST` no próprio `[id]`, para deixar a ação legível e extensível) e `POST /api/clinical/encounters/[id]/addendums`. Todas reutilizam `src/server/http/clinical-route.ts` (sessão + `clinical.read`/`clinical.write`, rate limit `ApiRateLimit` por escopo/ator, `Cache-Control: no-store`, allowlist) e validam origem canônica, `readBoundedJson` e Zod `.strict()`.
2. **Semântica de erro estável**: `STEP_UP_REQUIRED` responde `403` com código próprio (a UI abre a reautenticação e repete a ação); conflitos/versão/imutabilidade/integridade respondem `409`; `ENCRYPTION_UNAVAILABLE` responde `503`; conteúdo inválido responde `400`; nunca há stack, SQL, nome de tabela, detalhe do provedor ou texto clínico em resposta ou log.
3. **UI**: `/painel/prontuarios/(lista)` (seletor de paciente sem dado clínico e `loading.tsx` escopado no route group) e `/painel/prontuarios/[id]` (editor sem `loading.tsx` acima, preservando o `404` real de `notFound()`); sem reautenticação recente, a página mostra apenas o formulário de senha. O editor usa `version` otimista, confirmação contextual para finalizar, estado somente leitura após `FINALIZED` e adendos.
4. **Navegação e RBAC**: módulo `records` (`Prontuários`, `/painel/prontuarios`) com `roles: [DOCTOR]`, `mobilePriority: null` (a barra inferior mobile continua com 3 destinos) e `implemented: true`; atalho “Abrir prontuário” no `AppointmentInspectDrawer` condicionado a `canOpenClinicalRecord` (derivado do papel em `/painel/agenda`). Secretaria, `ADMIN` isolado e paciente não recebem item, rota nem API.
5. **Privacidade**: com a Fase 6A em código, `/privacidade` publica a seção aprovada em D8 (item 5: Art. 11, II, “f” — tutela da saúde; categorias, controles AES-256-GCM/SHA-256, imutabilidade + adendos, retenção de 20 anos e direitos do titular), mantendo a condição de operação com dados reais (D1, credenciais e autorização de deploy).

**Consequências.** `npm test` 99/99, `npm run typecheck` 0, build seguro limpo e Playwright local `tests/e2e/clinical-record.spec.ts` 4/4 (desktop e mobile: módulo na navegação, gate de reautenticação antes de qualquer conteúdo e negativa de secretaria/paciente em página e API). Permanecem fora desta entrega: UI do paciente para documentos (6C), assinatura PDF/A + ICP-Brasil (6B) e teleconsulta (6D). Sem merge em `main` e sem deploy.

## 2026-12-17 — Fase 6C (UI do paciente) e evidência autenticada local do PEP

**Contexto.** A API do cofre privado (6C) e o Prontuário Eletrônico (6A) já existiam na branch `feat/fase6-onda1`, mas faltavam a interface do paciente para `/painel/documentos` e uma evidência em navegador do ciclo completo do PEP (reautenticação → rascunho → finalização → adendo → negativa de edição). O responsável autorizou commit/push na branch, mantendo merge e deploy fora do escopo.

**Escolhas.**
1. **Módulo `documents` no portal do paciente:** `experience: "patient"`, `patientGroup: "Meu acompanhamento"`, `roles: [PATIENT]`, `mobilePriority: 3`, `implemented: true` e ícone monoline próprio (`documents`). Com isso o paciente passa a 4 módulos e a barra inferior mobile prioriza `Início`, `Agenda` e `Documentos` (+ `Mais`); `Minha conta e segurança` permanece na sidebar desktop e no drawer mobile. Alternativa descartada: manter `Conta` na barra e esconder `Documentos` no drawer — o cofre é tarefa mais frequente do paciente que a gestão de segurança da conta.
2. **Guard dedicado de página:** `requirePatientDocumentPage()` em `src/server/auth/guards.ts` exige `patient.document` com `patientUserId` derivado da sessão e redireciona para `/painel`. Evita auto-referência na página e mantém a negação por padrão para equipe e titular, sem revelar o módulo.
3. **UI sem vazamento de identificadores:** a lista exibe tipo, tamanho, origem e data em `America/Sao_Paulo` (nunca UUID nem nome original, que o DTO nem expõe). O download usa `fetch` autenticado + objeto local com nome `documento-AAAA-MM-DD-HHmm.ext`, para que uma falha (503/404) apareça como mensagem acessível em vez de navegar para um JSON de erro.
4. **Validação no cliente espelha o domínio:** o componente importa `PRIVATE_DOCUMENT_MAX_BYTES` e `PRIVATE_DOCUMENT_MIME_TYPES` do módulo puro `document-files.mjs` (sem duplicar limites) e continua submetendo ao servidor como autoridade de MIME por *magic bytes*.
5. **Evidência local do PEP:** chave fictícia `CLINICAL_ENCRYPTION_KEY` (base64 de 32 bytes, nunca exibida), `CLINICAL_ENCRYPTION_KEY_VERSION=1` e `PRIVATE_STORAGE_PROVIDER=local` foram adicionados apenas a `.env.local` (gitignored); o servidor local foi reiniciado uma única vez. Novo Playwright `tests/e2e/clinical-record-flow.spec.ts` exercita o fluxo completo e comprova `409 IMMUTABLE_ENCOUNTER` em `PATCH` após finalização.

**Consequências.** `npm test` 102/102, `typecheck` 0, build seguro limpo e Playwright local com `patient-documents` 4/4, `clinical-record-flow` 2/2, `clinical-record` 4/4 + `shells-and-roles` 6/6 (10/10 juntos) e `a11y-structure` 6/6 incluindo `/painel/documentos`. Permanecem fora: assinatura PDF/A + ICP-Brasil (6B, depende de credencial contratada), teleconsulta (6D), suíte Playwright completa e `e2e:scheduling`/`e2e:account` nesta sessão. Sem merge em `main` e sem deploy.

## 2026-12-17 — Fase 6C: leitura clínica do cofre privado pelo médico responsável

**Contexto.** `docs/PERMISSIONS.md` e `docs/ROADMAP_CLINICAL.md` §4 já declaravam o cofre privado de documentos (6C) acessível ao médico via `clinical.read`, mas o código só implementava o lado do paciente (`uploadOwnPatientDocument`, `listOwnPatientDocuments`, `openOwnPatientDocument` e `/api/paciente/documents*`). Na prática, o paciente enviava exames em `/painel/documentos` e o médico não tinha como listá-los nem baixá-los — lacuna verificada entre documentação e código. A próxima tarefa do handoff (PR para `main` e 6B) estava bloqueada por autorização explícita e por credencial contratada, respectivamente.

**Escolhas.**
1. **Domínio no mesmo cofre:** `listPatientDocumentsForDoctor` e `openPatientDocumentForDoctor` em `src/modules/clinical/documents-store.ts` reutilizam `DOCUMENT_SELECT` (allowlist `id`, `kind`, `mimeType`, `sizeBytes`, `createdAt`) e `readPrivateObject`, sem nova migration, model ou dependência. Ambas exigem `clinical.read` (exclusivo de `DOCTOR`) e negam `SECRETARY`, `ADMIN` isolado e `PATIENT`.
2. **Step-up só no conteúdo:** a listagem mostra apenas metadados e segue o padrão da lista de prontuários (sem conteúdo clínico, exibida sem step-up); o download do arquivo exige sessão fresca do Gate G4-A (`Session.clinicalStepUpAt` em janela de 15 minutos, via `isClinicalStepUpFresh`), respondendo `403 STEP_UP_REQUIRED` sem marcação. Alternativa descartada: exigir step-up para listar — bloquearia a navegação na seleção do paciente sem ganho de proteção, já que a lista não expõe conteúdo nem identificadores.
3. **Rotas dedicadas:** `GET /api/clinical/patients/[patientId]/documents` (UUID validado, rate limit `clinical:patient-document-list` 120/min) e `GET /api/clinical/documents/[id]/download` (rate limit `clinical:document-download` 60/min, `Content-Disposition: attachment`, `nosniff`, `private, no-store`, sem `patientId` vindo do cliente). Erros usam `clinicalDocumentErrorResponse` em `src/server/http/clinical-route.ts` com mensagens próprias do cofre, sem stack/SQL/detalhe interno; documento inexistente responde `404` e é auditado (`PRIVATE_DOCUMENT_DOWNLOAD_DENIED`, `source: DOCTOR_DOCUMENT_DOWNLOAD`), sem PII ou texto clínico.
4. **UI dentro de Prontuários:** nova seção `Documentos privados do paciente` (`src/components/clinical/doctor-patient-documents.tsx`) em `/painel/prontuarios?paciente=<id>`, sem novo item de menu nem módulo no `PANEL_MODULES`. O download é feito por `fetch` autenticado + objeto local (`documento-AAAA-MM-DD-HHmm.ext`); em `403 STEP_UP_REQUIRED` o `ClinicalStepUpForm` existente retoma o download pendente após a confirmação. Estados vazio, indisponível, erro e sucesso explícitos, com `aria-live`, `role="alert"`, `aria-busy` e alvos ≥ 44 px.

**Consequências.** O ciclo 6C fica fechado entre paciente e médico em código na branch `feat/fase6-onda1`, sem migration e sem deploy. `npm test` 106/106 (novo `tests/clinical-documents-doctor.test.mjs`), `typecheck` 0, build seguro limpo com as duas rotas no manifesto e Playwright local ampliado em `tests/e2e/patient-documents.spec.ts` (positivo do médico com step-up e negativas de secretaria/paciente). Permanecem fora: assinatura PDF/A + ICP-Brasil (6B, depende de credencial contratada), emissão de `ISSUED_DOCUMENT`, teleconsulta (6D), PR para `main` (exige autorização explícita) e deploy.

## 2026-12-18 — Fase 6A: resumo clínico longitudinal e vínculo do prontuário com a consulta

**Contexto.** A “Próxima tarefa” do handoff (PR para `main` e Fase 6B ICP-Brasil) seguia bloqueada por autorização explícita e credencial contratada. Na avaliação de estado foram encontradas duas lacunas reais da Fase 6A entre schema/documentação e código: (1) `PatientClinicalSummary` existia no schema e na migration `20261217200000_add_clinical_encounters` e estava listado na modelagem 6A do `docs/ROADMAP_CLINICAL.md`, mas não tinha domínio, rota nem UI; (2) `ClinicalEncounter.appointmentId` (coluna e índice único) não era usado em lugar algum — o atalho “Abrir prontuário” da agenda caía na lista do paciente e “Novo prontuário” criava um encontro sem vínculo com a consulta. O responsável aprovou as duas etapas e o adiamento de “contatos de apoio autorizados pelo paciente”. Sem migration e sem dependência nova; commit/push autorizados na branch `feat/fase6-onda1`, sem merge nem deploy.

**Escolhas.**
1. **Campos fixos, sem texto livre por conveniência:** o resumo tem exatamente quatro campos — `alergias` (2.000), `comorbidades` (4.000), `medicacoesContinuas` (4.000) e `alertasClinicos` (1.000) — canonicalizados em JSON de ordem fixa (`src/modules/clinical/summary-content.mjs`), com rejeição de campo desconhecido e de conteúdo vazio. “Contatos de apoio autorizados pelo paciente” ficaram fora desta entrega: é dado pessoal de terceiro e exigiria fluxo de consentimento do titular no portal do paciente; registrar antes de coletar respeita a minimização (LGPD, Art. 6º, III).
2. **Mesmo envelope do PEP:** `src/modules/clinical/summary-store.ts` (`server-only`) exige `clinical.read`/`clinical.write` (exclusivo de `DOCTOR`) e sessão fresca do Gate G4-A em abrir e salvar; cifra AES-256-GCM com AAD `clinical:PatientClinicalSummary:<id>:narrative` e falha fechado sem chave ou com autenticação divergente. O modelo não tem `contentSha256`, então a integridade repousa no AEAD (AAD por registro), e não há coluna de status/imutabilidade: o resumo é mutável, sem exclusão.
3. **Versão otimista com `version: 0` como “ainda inexistente”:** `PATCH /api/clinical/patients/[patientId]/summary` aceita `version` inteira ≥ 0; `0` cria o primeiro resumo (versão 1 no banco), qualquer divergência responde `409 VERSION_CONFLICT` sem sobrescrever edição concorrente, e o índice único por `patientId` garante um único resumo. Alternativa descartada: `POST` separado para criar e `PATCH` para atualizar — dobradinha de rotas sem ganho real.
4. **Leitura sob demanda na UI:** `PatientClinicalSummary` (`src/components/clinical/patient-clinical-summary.tsx`) é seção de `/painel/prontuarios?paciente=<id>`, busca o resumo só quando o médico pede, abre o `ClinicalStepUpForm` em `403 STEP_UP_REQUIRED` e retoma a ação pendente (abrir ou salvar). Nenhum conteúdo clínico entra no HTML inicial da lista; sem item de menu novo.
5. **Vínculo idempotente com a consulta:** `createClinicalEncounter` aceita `appointmentId` opcional, valida que a consulta existe, é do mesmo paciente e da agenda do médico da sessão (`404 APPOINTMENT_NOT_FOUND`, sem revelar recurso) e, se a consulta já tem prontuário, devolve o existente com `200` e `reused: true` (novo: `201`). Conflito concorrente no índice único responde `409 APPOINTMENT_CONFLICT`. Assim o botão “Novo prontuário da consulta” nunca cria dois prontuários para o mesmo atendimento.
6. **Atalho da agenda aponta para a consulta:** o link do `AppointmentInspectDrawer` passa a `/painel/prontuarios?paciente=<id>&consulta=<appointmentId>`; a lista valida o par (paciente, consulta, médico da sessão) via `getClinicalAppointmentOption` em `records-ui.ts` e troca o botão principal por “Abrir prontuário da consulta” (quando já vinculado) ou “Novo prontuário da consulta”; consulta inválida é ignorada e o botão padrão permanece. Nenhum item de menu novo e nenhum papel novo.

**Consequências.** A Fase 6A cobre agora a modelagem do roadmap sem migration nova: resumo clínico longitudinal e vínculo com a consulta em código na branch `feat/fase6-onda1`. `npm test` 113/113 (novo `tests/clinical-summary.test.mjs` e um caso de vínculo em `tests/clinical-encounters.test.mjs`), `typecheck` 0, build seguro limpo com a rota nova no manifesto, Playwright local 60/60 (7,8 min, desktop e mobile) e 6/6 nos specs clínicos, `e2e:scheduling` 27/27 (`failedChecks: []`). `docs/ROUTES.md`, `docs/PERMISSIONS.md`, `docs/SECURITY.md`, `docs/ARCHITECTURE.md`, `docs/UX_NAVIGATION.md`, `docs/PRIVACY.md` (D8 complementada, sem reescrever a decisão) e `/privacidade` foram atualizados na mesma tarefa. Permanecem fora: assinatura PDF/A + ICP-Brasil (6B, depende de credencial contratada), emissão de `ISSUED_DOCUMENT`, teleconsulta (6D), contatos de apoio do resumo (exigem consentimento no portal), PR para `main` (exige autorização explícita) e deploy.


---

## 2026-12-18 — Cópia integral do prontuário (Fase 6A): exportação autenticada em HTML imprimível

**Contexto.** `docs/PRIVACY.md` §5 e `docs/GATES_G1_G4.md` (§2.1, G2) prometem ao titular “acesso e cópia integral e legível do prontuário e dos documentos emitidos, em formato humano e estruturado”, entregue por meio autenticado, e o Gate G4-A nomeia “exportar histórico” entre as operações clínicas que exigem sessão fresca. Nenhuma dessas capacidades existia em código: não havia rota, domínio nem UI de exportação, e a única forma de atender ao pedido era cópia manual do médico. Com PR para `main` e Fase 6B bloqueados (autorização e credencial), esta era a lacuna aberta de maior valor dentro da Onda 1 já autorizada.

**Escolhas.**
1. **Formato HTML autocontido, sem dependência nova.** `src/modules/clinical/record-export-format.mjs` compõe um documento HTML imprimível (o médico salva em PDF pelo navegador), sem biblioteca de PDF, sem recurso externo, sem `<script>` e com `escapeHtml` obrigatório em todo texto clínico. Alternativa descartada: PDF/A gerado no servidor, que exigiria dependência nova e anteciparia decisão de formatação reservada à assinatura (6B).
2. **Escopo mínimo e explícito da cópia.** Reúne resumo clínico longitudinal, prontuários do paciente com adendos (em ordem cronológica, com status, versão, datas em `America/Sao_Paulo` e `SHA-256` do conteúdo canônico) e apenas os **metadados** dos documentos privados (origem, formato, tamanho, data). Nunca inclui `storageKey`, nome original de arquivo, contato, e-mail ou telefone; o conteúdo binário dos documentos continua sendo entregue somente por download autenticado já existente.
3. **Domínio server-only com as mesmas garantias do PEP.** `buildPatientRecordExport` (`src/modules/clinical/record-export.ts`) exige `clinical.read` (exclusivo de `DOCTOR`), sessão fresca do Gate G4-A, chave de ambiente (falha fechada em `503 ENCRYPTION_UNAVAILABLE`), decifra em memória com o mesmo AAD por recurso e reverifica `SHA-256`/conteúdo canônico, respondendo `409 INTEGRITY_MISMATCH` sem exibir dado. Consulta única de prontuários + adendos do paciente **na agenda do médico da sessão** (sem N+1 e sem `include` amplo) e um único evento de auditoria `PATIENT_RECORD_EXPORTED` (`source: CLINICAL_EXPORT_API`, `resourceType: Patient`), sem texto clínico, PII, IP, user-agent ou payload.
4. **Entrega como anexo, por endpoint autenticado.** `GET /api/clinical/patients/[patientId]/export` valida UUID, aplica rate limit `clinical:patient-export` (10/min por ator) e responde `Content-Type: text/html; charset=utf-8`, `Content-Disposition: attachment; filename="copia-integral-prontuario-AAAA-MM-DD.html"` (nome ASCII, sem PII, data em `America/Sao_Paulo`), `X-Content-Type-Options: nosniff` e `Cache-Control: private, no-store`. Nenhum link público, token ou URL adivinhável é criado.
5. **UI sem item de menu novo.** A seção “Cópia integral do prontuário” (`src/components/clinical/record-export-button.tsx`) aparece em `/painel/prontuarios` somente com paciente selecionado — página já protegida por `clinical.read` —, alerta que o arquivo contém dado sensível e que a entrega é por meio autenticado, e retoma o download por `ClinicalStepUpForm` quando o servidor responde `403 STEP_UP_REQUIRED`.
6. **Correção de documentação encontrada no caminho.** `docs/ROUTES.md` declarava “58 entradas: 24 páginas e 34 route handlers”, mas a tabela e o repositório têm 36 route handlers (60 arquivos de rota, 65 linhas de tabela com as 4 páginas estáticas de `/tratamentos/[slug]` e as 2 metadata routes); a contagem foi corrigida para 24 páginas, 36 route handlers e as 2 metadata routes.

**Consequências.** A cópia integral do prontuário passa a existir em código na branch `feat/fase6-onda1`, sem migration e sem dependência nova, fechando a lacuna entre o texto de privacidade e a implementação. A entrega ao titular continua sendo ato do médico por meio autenticado, e a solicitação segue pelo canal oficial (D1). Nada foi mesclado em `main` nem publicado. Permanecem fora: 6B (ICP-Brasil, depende de credencial), 6D/6E (dependem de provedor externo), 6F (Onda 3), contatos de apoio do resumo, PR para `main` e deploy. Guarda: `tests/clinical-export.test.mjs`.

## 2026-12-18 — Cópia integral do prontuário: conteúdo dos documentos privados embutido com orçamento e verificação de integridade

**Contexto.** A entrega anterior da cópia integral (`docs/DECISIONS.md`, 18/12/2026) fechou a lacuna entre `docs/PRIVACY.md` §5 e o código, mas deixou registrado que “o conteúdo dos documentos privados não é embutido na cópia” — apenas metadados, com o conteúdo disponível somente por download autenticado. O item 5 de `docs/PRIVACY.md` promete ao titular “acesso e cópia integral e legível do prontuário e dos documentos emitidos”. Com PR para `main` e Fase 6B bloqueados (autorização explícita e credencial contratada), esta era a lacuna aberta de maior valor da Onda 1, escolhida pelo responsável entre as duas pendências registradas (a outra — contatos de apoio com consentimento no portal — ficou para avaliação posterior). Sem migration, sem dependência nova, sem rota nova e sem coleta de dado pessoal nova.

**Escolhas.**
1. **Embutir como `data:` URI, sem dependência nova.** Imagens JPEG/PNG entram no HTML como `<img src="data:image/…;base64,…">` (imprimíveis); PDFs entram como `<a href="data:application/pdf;base64,…" download="documento-NN.pdf">`, que funciona offline no arquivo baixado. Alternativa descartada: gerar ZIP ou PDF/A no servidor, que exigiria dependência nova e anteciparia a decisão de formatação reservada à assinatura (6B).
2. **Orçamento explícito e falha fechada por arquivo.** `RECORD_EXPORT_EMBED_MAX_TOTAL_BYTES` (3 MiB de bytes crus; o base64 cresce ~33%, mantendo o HTML abaixo do limite de resposta de funções serverless) e `RECORD_EXPORT_EMBED_MAX_DOCUMENTS` (20 arquivos). A leitura é sequencial (sem `Promise.all` sobre blobs) e o stream é cancelado ao exceder o orçamento. Documento acima do limite, acima da quantidade ou ausente no cofre permanece listado com metadados e motivo explícito (`SIZE_LIMIT`, `DOCUMENT_LIMIT`, `STORAGE_UNAVAILABLE`); arquivo ausente **não** bloqueia a cópia.
3. **Integridade conferida antes de embutir.** Cada arquivo lido é comparado com o `sha256` persistido no `PrivateDocument` (`sha256HexBytes`) e com o tipo detectado por *magic bytes* (`detectPrivateDocumentMimeType`): divergência responde `409 INTEGRITY_MISMATCH` sem gerar a cópia, alinhado à regra já vigente para os envelopes do prontuário.
4. **Superfície mínima no módulo puro.** O `embed` só é aceito para `application/pdf`, `image/jpeg` e `image/png` com base64 em alfabeto estrito e comprimento múltiplo de 4; qualquer outro valor é ignorado e o documento cai em “Somente metadados”. A saída continua sem `<script>`, sem `<link>`, sem recurso externo, sem `storageKey`, sem nome original de arquivo e sem UUID: o anexo usa nome sequencial (`documento-01.pdf`) e legenda com data em `America/Sao_Paulo`.
5. **Nenhuma nova coleta e nenhuma nova auditoria.** O conteúdo embutido já existia no cofre privado do próprio titular sob a mesma sessão fresca (Gate G4-A) e o mesmo `clinical.read` exclusivo de `DOCTOR`; o evento continua sendo um único `PATIENT_RECORD_EXPORTED`, sem texto clínico, PII, IP, payload ou conteúdo de arquivo. O download individual permanece inalterado, com auditoria própria.
6. **UI sem item de menu novo.** A seção “Cópia integral do prontuário” em `/painel/prontuarios?paciente=<id>` apenas atualiza o texto para descrever o comportamento novo (documentos embutidos até o limite; acima dele, metadados).

**Consequências.** A cópia integral passa a incluir o conteúdo dos documentos dentro do orçamento, com verificação de integridade e motivo explícito quando não embutir. Validação local (loopback, identidades fictícias): `npm test` **118/118** (novas asserções em `tests/clinical-export.test.mjs`, sem novo caso de teste), `npx tsc --noEmit` exit 0, `NEXT_DIST_DIR=.next-build npm run build:next` exit 0 com `tsconfig.json` inalterado, Playwright completo **60/60** (7,3 min, desktop e mobile; `tests/e2e/clinical-record-flow.spec.ts` agora envia um PDF fictício pelo cofre do paciente e exige `data:application/pdf;base64` e `download="documento-NN.pdf"` no HTML, sem `storageKey`/nome original), `npm run e2e:scheduling -- --confirm E2E` com `failedChecks: []`, e `db:inspect:schema`/`scheduling:check`/`privacy:check` em `ready`. Fora do escopo e sem alteração: PR para `main`, merge, deploy, Fase 6B (credencial), 6D/6E/6F e contatos de apoio do resumo. Guarda: `tests/clinical-export.test.mjs`.

## 2026-12-18 — Fase 6B sem assinatura eletrônica: documento preenchido no sistema, impresso e assinado/carimbado fisicamente

**Contexto.** O responsável comunicou que **não haverá assinatura eletrônica** no consultório: o médico preenche o documento no sistema, imprime e assina/carimba fisicamente. Isso revê a parte de assinatura do Gate G3 decidida em 17/12/2026 (PDF/A próprio + certificado em nuvem Vidaas/BirdID, com Memed como alternativa), sem tocar na outra metade de G3 (storage privado continua Vercel Blob) nem em G4 (opção A, reautenticação recente). Na mesma mensagem, o responsável autorizou explicitamente push, PR, merge e deploy, autorizou a pendência 1.7 (contatos de apoio autorizados pelo paciente) e esclareceu que **D1 já está implementada no painel** — o checklist 3/3 em `/painel/administracao/configuracoes` persiste em `ClinicSettings` e é preenchido pelo médico depois; o texto de `docs/PRIVACY.md` que fala em “preenchimento pendente” descreve o estado do dado, não uma lacuna de código.

**Escolhas.**
1. **Nenhuma assinatura eletrônica, nenhuma promessa de validade digital.** Ficam descartados assinatura ICP-Brasil (Vidaas/BirdID), integração Memed, PDF/A assinado e QR de validação ITI/CFM. O escopo técnico da Fase 6B passa a ser: formulário estruturado por tipo de documento, **saída imprimível** gerada pelo próprio sistema (mesma abordagem do HTML autocontido da cópia integral, sem biblioteca de PDF nova) e fluxo de impressão pelo navegador.
2. **Sem “assinatura caseira”.** Continua vedado criar assinatura eletrônica própria; o documento emitido não afirma autenticação digital — a validade vem do documento físico impresso, assinado e carimbado pelo médico.
3. **Registro opcional no cofre.** Quando o documento for arquivado, entra em `PrivateDocument` com `kind: "ISSUED_DOCUMENT"` — tipo já previsto em schema, DTO, lista do paciente, leitura clínica do médico, cópia integral e rótulos de UI. Nada no repositório cria esse tipo hoje.
4. **Histórico preservado.** `docs/GATES_G1_G4.md` (§2.1, §3 e formulário §6) e `docs/ROADMAP_CLINICAL.md` (§2.1, §3 Fase 6B e §4) recebem **nota datada de supersessão**; o texto aprovado em 17/12/2026 não é reescrito. `docs/SECURITY.md` ganha nota de que a frase “prontuário, documentos e APIs clínicas permanecem indisponíveis” descreve o marco de 25/10/2026 e foi superada pela Fase 6A/6C.
5. **Release e D1.** Com a autorização expressa de push, PR, merge e deploy e com D1 implementada, o merge de `feat/fase6-onda1` em `main` deixa de depender do preenchimento de dados pelo titular. Em produção, prontuário e cofre continuam **fechados por falta de credencial** até `CLINICAL_ENCRYPTION_KEY` (+ versão), `PRIVATE_STORAGE_PROVIDER` e a credencial de storage existirem em segredo de ambiente.

**Consequências.** A Fase 6B deixa de depender de contrato com autoridade certificadora ou provedor de prescrição; a decisão elimina custo e integração externa e mantém o produto coerente com o fluxo físico do consultório. Permanecem pendentes de implementação: 6B imprimível (Fase 3 do plano), contatos de apoio com consentimento (item 1.7, autorizado) e as Fases 6D/6E/6F do `docs/ROADMAP_CLINICAL.md`. Nenhum teste automatizado dependia de ICP-Brasil/Vidaas/PDF-A (verificado por busca em `tests/`). Validação desta mudança: `npm test`, `npx tsc --noEmit` e a regressão local já executada na sessão (118/118 Unit, Playwright 60/60, `e2e:scheduling` 27/27).

## 2026-12-18 — Contatos de apoio autorizados pelo paciente (Fase 6A): consentimento no portal, cifragem e leitura clínica

**Contexto.** “Contatos de apoio autorizados pelo paciente” estavam na modelagem da Fase 6A (`docs/ROADMAP_CLINICAL.md` §3) e foram deliberadamente adiados em 18/12/2026 por serem dado pessoal de terceiro e exigirem fluxo de consentimento do titular no portal. Com o release de 6A/6C em produção e a autorização expressa do responsável para o item 1.7, o fluxo foi implementado na branch `feat/contatos-apoio` como fatia vertical completa: consentimento no portal do paciente, cifragem, revogação e leitura somente leitura pelo médico no resumo clínico e na cópia integral.

**Escolhas.**
1. **Campos fixos e mínimos.** Nome (obrigatório, ≤ 120), relação (opcional, ≤ 60) e telefone (obrigatório, 8–20 dígitos, apenas `+`, dígitos, parênteses, hífen, ponto e espaço). Canonização em JSON de ordem fixa (`src/modules/clinical/support-contact-content.mjs`), com rejeição de campo desconhecido e de texto livre — o telefone nunca aceita HTML ou texto arbitrário.
2. **Consentimento explícito e versionado.** O registro exige `consentAccepted: true` e a versão vigente do texto (`SUPPORT_CONTACT_CONSENT_VERSION = "1"`); o servidor persiste `consentVersion` e `consentGrantedAt`. Versão divergente responde `409 CONSENT_VERSION_MISMATCH`, forçando releitura do texto. O texto é redação de produto registrada em `docs/PRIVACY.md` (terceira nota de 18/12) e sujeita a validação do responsável.
3. **Envelope AES-256-GCM por registro.** `PatientSupportContact` (25ª tabela, migration aditiva `20261218120000_add_patient_support_contact`) guarda apenas `contentCiphertext`/`contentIv`/`contentAuthTag`/`contentKeyVersion`, com AAD `clinical:PatientSupportContact:<id>:contact`; sem chave o domínio falha fechado (`ENCRYPTION_UNAVAILABLE`). Revogação é aditiva (`revokedAt`/`revokedByUserId`/`version` incrementada), sem exclusão física.
4. **Permissão própria do paciente.** Nova `patient.support-contact` no `policy.mjs`, exclusiva de `PATIENT` com `patientUserId === actor.userId`, negando `DOCTOR`, `ADMIN` isolado, `SECRETARY` e paciente de terceiros. O médico não acessa as rotas do paciente: lê apenas os contatos **ativos** por dentro de `openPatientClinicalSummary` e de `buildPatientRecordExport` (ambos sob `clinical.read` exclusivo de `DOCTOR` e sessão fresca do Gate G4-A).
5. **Limite e rate limit.** No máximo 5 contatos ativos por paciente (`MAX_ACTIVE`), com rate limit `patient:support-contacts-write` de 10/min por ator nas duas mutações do paciente.
6. **Superfície de UI enxuta e acessível.** Novo módulo do portal do paciente “Contatos de apoio” (`/painel/contatos-apoio`), fora da barra inferior mobile (`mobilePriority: null`) e ausente da navegação profissional; seção somente leitura no resumo clínico (`patient-clinical-summary.tsx`) e na cópia integral (`record-export-format.mjs`). Estados vazios/erro/sucesso explícitos, IDs estáticos (sem `useId`) e alvos ≥ 44 px.

**Consequências.** A Fase 6A passa a cobrir a modelagem do roadmap sem tocar em tabelas existentes. Validação local (loopback, identidades fictícias): `npm run db:migrate:deploy` aplicou a migration; `db:inspect:schema` `ready` (25/25 tabelas); `npm test` **124/124** (novo `tests/support-contacts.test.mjs` com 6 casos); `npx tsc --noEmit` exit 0; build seguro limpo; Playwright e `e2e:scheduling` conforme o registro desta sessão em `docs/PROGRESS.md`. A branch aguarda o merge/deploy autorizado. Permanecem fora: 6B imprimível (sem assinatura eletrônica), 6D/6E/6F.

## 2026-12-18 — Fase 6B imprimível (primeira fatia): quatro tipos de documento, HTML A4 e registro cifrado

**Contexto.** Com 6A/6C e os contatos de apoio em produção, a decisão de 18/12/2026 (“sem assinatura eletrônica: o médico preenche, imprime e assina/carimba fisicamente”) deixou a Fase 6B executável sem credencial externa. O responsável definiu o escopo da primeira fatia: **receita simples, atestado médico, pedido de exames e laudo/relatório** — controle especial C1 e Notificação de Receita B/A (SNCR/ANVISA) ficam para uma fatia posterior, por exigirem regras próprias de talonário e numeração.

**Escolhas.**
1. **Quatro tipos com campos fixos.** `IssuedClinicalDocumentType` (`SIMPLE_PRESCRIPTION`, `MEDICAL_CERTIFICATE`, `EXAM_REQUEST`, `CLINICAL_REPORT`) e o módulo puro `issued-document-content.mjs`: receita com até 10 itens (`medication`, `presentation`, `posology`, `quantity`) e `guidance`; atestado com `bodyText` e `leaveDays` opcional (1–365); pedido com até 20 exames e `clinicalIndication`; laudo com `addressee` e `bodyText`. Campo desconhecido é rejeitado, o canônico é JSON de ordem fixa e o `parse` exige que o texto decifrado seja exatamente o canônico.
2. **Sem CID nesta fatia.** O Código de Ética Médica condiciona a exibição de CID a autorização expressa do paciente; em vez de introduzir um campo sensível com flag de consentimento, o CID fica fora do formulário e do documento, e a UI diz isso ao médico. Alternativa descartada: campo `cid` opcional — minimização e ausência de fluxo de autorização do titular nesta fatia.
3. **Saída imprimível, sem biblioteca nova.** `issued-document-format.mjs` monta um HTML A4 autocontido com `@media print` e reutiliza `escapeHtml`, `dateKeyInSaoPaulo` e `formatRecordExportDateTimeSp` de `record-export-format.mjs`; o cabeçalho usa os dados de `ClinicSettings` (título profissional, CRM, RQE, contato, endereço) e **omite o que estiver em branco, sem inventar**. O rodapé traz “Assinatura e carimbo do(a) médico(a)” e o aviso de que o arquivo não possui assinatura eletrônica e não substitui o documento físico assinado.
4. **Registro cifrado e imutável, sem cópia no cofre.** Novo modelo `IssuedClinicalDocument` (26ª tabela, migration aditiva `20261218130000_add_issued_clinical_document`): envelope AES-256-GCM com AAD `clinical:IssuedClinicalDocument:<id>:content`, `contentSha256` do canônico, FKs `Restrict` para `Patient`/`Doctor` e `SetNull` para a consulta opcional. **O arquivo não é gravado em `PrivateDocument`**: uma cópia `text/html` no cofre exigiria ampliar a allowlist de MIME (hoje PDF/JPEG/PNG, que rejeita HTML/SVG) e duplicaria o mesmo dado clínico em duas tabelas, contra a minimização. `PrivateDocumentKind.ISSUED_DOCUMENT` continua sem produtor; o HTML é gerado sob demanda a partir do conteúdo cifrado. Alternativa descartada: migration para aceitar `text/html` no cofre.
5. **Step-up e RBAC reaproveitados.** Emitir e imprimir exigem `clinical.write`/`clinical.read` (exclusivo de `DOCTOR`) + sessão fresca do Gate G4-A; listar metadados exige `clinical.read`; o paciente lista metadados e baixa os próprios documentos via `patient.document` com titularidade da sessão (`404` para terceiro, com auditoria da negativa). `SECRETARY`, `ADMIN` isolado e `PATIENT` recebem `403` nas rotas clínicas. Auditoria: `ISSUED_DOCUMENT_CREATED`, `ISSUED_DOCUMENT_PRINTED`, `ISSUED_DOCUMENT_DOWNLOADED` e `ISSUED_DOCUMENT_DOWNLOAD_DENIED`, sem texto clínico.
6. **Impressão em nova aba via fetch autenticado.** O componente `IssuedDocumentWorkspace` busca `GET /api/clinical/issued-documents/[id]/print` com o cookie da sessão, abre o HTML em `blob:` numa nova aba (com link de fallback se o navegador bloquear o popup) e, em `403 STEP_UP_REQUIRED`, retoma a ação pendente pelo `ClinicalStepUpForm` existente. A rota de impressão responde `inline` com `nosniff` e `private, no-store`; o download do paciente responde `attachment`.

**Consequências.** A Fase 6B passa a existir em código na branch `feat/fase6b-imprimivel`, fechando o fluxo “preencher → emitir → imprimir → assinar/carimbar” sem provedor externo, sem biblioteca de PDF e sem assinatura eletrônica. Ficam fora: controle especial C1, Notificação de Receita B/A, arquivamento no cofre como `ISSUED_DOCUMENT`, 6D/6E/6F, merge em `main` e deploy. Guarda: `tests/issued-documents.test.mjs` e `tests/e2e/issued-documents.spec.ts`.

## 2026-12-18 — Navegação da Fase 6B: módulo “Documentos emitidos” no menu e atalho na Agenda

**Contexto.** A primeira entrega da 6B colocou a emissão apenas como seção de `/painel/prontuarios`, seguindo o padrão de 6A/6C (resumo clínico, cofre e cópia integral não criam item de menu). O responsável não encontrou o recurso na navegação e escolheu explicitamente o módulo próprio **e** o atalho na Agenda (opção B + C), com a recomendação de manter uma única superfície completa de emissão.

**Escolhas.**
1. **Módulo `issued-documents` em `PANEL_MODULES`** (`/painel/documentos-emitidos`, grupo `Atendimento`, `roles: [DOCTOR]`, `mobilePriority: null`, ícone monoline novo `prescription`). Fica entre `records` e `content`; a barra inferior mobile não muda (continua `Início`, `Agenda`, `Conteúdos` + `Mais`) e o titular passa a ver **7 módulos** unificados, sem seletor de papel.
2. **Página própria com seletor de paciente** (`/painel/documentos-emitidos`): `requirePermissionPage(PERMISSIONS.CLINICAL_READ)` (equipe e paciente redirecionam para `/painel`), `<form method="get">` com `?paciente=<id>` (padrão de `/painel/prontuarios`, sem dado clínico na lista), `loading.tsx` com o skeleton compartilhado (não há rota `[id]` abaixo, então nenhum `notFound()` é envolvido) e `<IssuedDocumentWorkspace>` recebendo `appointmentId` opcional. `?consulta=<appointmentId>` é validado por `getClinicalAppointmentOption` (consulta do paciente na agenda do médico da sessão) e, quando válido, o `POST` envia `appointmentId`, vinculando o emitido à consulta.
3. **Sem duplicar a superfície:** em `/painel/prontuarios?paciente=<id>` a seção completa foi substituída por um cartão curto “Documentos emitidos” com o botão `Emitir documento para este paciente`, que leva ao módulo já com o paciente (e a consulta, quando houver) selecionados. O formulário e a lista de emitidos passam a existir uma única vez.
4. **Atalho na Agenda:** `AppointmentInspectDrawer` ganha o link `Emitir documento` ao lado de `Abrir prontuário`, sob a mesma condição (`canOpenClinicalRecord`, exclusiva de `DOCTOR`), levando a `/painel/documentos-emitidos?paciente=<id>&consulta=<appointmentId>`.
5. **Sem nova permissão, sem nova rota de API e sem alteração de schema:** RBAC, step-up, cifragem, auditoria e o modelo `IssuedClinicalDocument` permanecem exatamente como na entrega anterior.

**Consequências.** A emissão fica a um clique no menu e no atendimento da agenda, sem aumentar a complexidade de RBAC nem duplicar UI. Validação local (loopback, identidades fictícias): `npm test` (ver `docs/PROGRESS.md`), `npx tsc --noEmit`, build seguro, Playwright completo e `db:inspect:schema`. Fora do escopo: merge em `main`, deploy e as fatias seguintes da 6B.

---

## Correção do menu de ações da DataTable (bug visual da página Pacientes) — 18/12/2026

**Contexto.** O responsável reportou, com print da página `/painel/pacientes`, o menu de ações “⋮” recortado no canto inferior da tabela, com faixa vazia no card e barra de rolagem vertical interna mesmo havendo uma única linha; também havia dois botões idênticos na barra de ferramentas (densidade e colunas usavam `Columns3`).

**Causa.** `.data-table-scroll` recebeu `max-height: 620px` na v2 e já tinha `overflow-x: auto` (que força `overflow-y: auto`); o `.data-table-menu-panel` era `position: absolute` dentro de um `<td>` e, ao abrir, ampliava a área rolável e era recortado. `.data-table-card { overflow: hidden }` agravava o recorte vertical. `DataTable` usava `useId()` e gerava avisos de hidratação em dev quando a árvore SSR/cliente divergia.

**Escolhas.**
1. **Menus em portal**: novo `DataTableMenuButton` interno em `src/components/dashboard/data-table.tsx` renderiza o painel em `document.body` com `position: fixed`, `left/top` calculados pela posição do gatilho, flip para cima, clamp à viewport, reposicionamento em scroll/resize e fechamento por clique fora/`Escape`/`Tab`; foco no primeiro item e retorno ao gatilho.
2. **CSS**: removidos `max-height` do `.data-table-scroll` e `position: sticky` do `.data-table-th`; nova classe `.data-table-menu-floating` com `z-index: var(--z-popover)` (`--z-popover: 280`).
3. **Ícones/estado**: densidade usa `AlignJustify` e ganha `.button-icon[aria-pressed="true"]`; colunas mantém `Columns3`.
4. **IDs determinísticos**: `DataTable` passou a derivar `baseId` de `id`/`caption` e `PatientPicker` de `id`/`action` (sem `useId`).
5. **Paleta ⌘K**: foco inicial manual após capturar o elemento ativo (para devolver o foco ao gatilho ao fechar); o `getByRole("dialog")` da paleta permanece como já existia.
6. **Testes visuais**: novo `tests/e2e/visual-audit.spec.ts` audita todas as rotas autenticadas e públicas em 1280/768/375/320 (overflow, texto < 12px, imagens quebradas, token `#0367A6`, erros de console/hidratação, screenshots em `test-results/visual/`) e cobre interações (menu sem recorte, sem scroll interno, foco, colunas, densidade, ⌘K e ficha).

**Consequências.** A página Pacientes e todas as tabelas com `DataTable` deixam de cortar menus; a correção atende o design system (tokens, AA, foco visível) sem alterar permissões, dados ou schema. O `next dev` precisou ser reiniciado para descartar HTML obsoleto de `/privacidade` que gerava falso aviso de hidratação na auditoria.

## Gestão de pacientes (Fase 7) e Painel moderno v2 — 18/12/2026

**Contexto.** O responsável aprovou redesenhar toda a área autenticada com componentes, tabelas e listas modernas, adicionar busca global e uma página dedicada de gestão de pacientes (cadastro, listagem, ficha com acesso a prontuários, agendamento e busca), além de autorizar dependências externas e o merge da Fase 6B em `main`.

**Escolhas.**
1. **Módulo próprio `Pacientes`** (`/painel/pacientes`) no grupo `Atendimento`, com `roles: [DOCTOR, SECRETARY]`, `mobilePriority: 3`. A aba `Pacientes` da Agenda permanece como atalho da grade; não foi removida para não quebrar fluxos nem testes existentes.
2. **Nenhuma permissão nova:** o diretório reutiliza a regra operacional da agenda (`appointment.write`). `ADMIN` isolado e `PATIENT` não acessam. Conteúdo clínico continua exclusivo de `clinical.read`/`clinical.write` + reautenticação.
3. **Ficha operacional sem dado clínico:** a API de detalhe retorna apenas identificação, agenda do médico da sessão e contadores. Prontuários aparecem como metadados (via `GET /api/clinical/encounters`, exclusivo de `DOCTOR`) e atalhos para `/painel/prontuarios` e `/painel/documentos-emitidos`; o conteúdo só abre na rota protegida.
4. **Busca global em ⌘K** com `cmdk`, sem indexar dados clínicos: navegação, ações rápidas e busca curta de pacientes por nome/e-mail (`GET /api/medico/patients?q=`, até 8 resultados, allowlist).
5. **Bibliotecas:** `cmdk` (paleta acessível), `sonner` (toasts) e `recharts` (gráfico da visão geral); `@tanstack/react-table`, `framer-motion` e `lucide-react` já existentes foram aprofundados. Nenhuma biblioteca de datas foi adicionada: permanece `Intl`.
6. **`DataTable v2`:** filtros em chips, colunas visíveis, densidade, paginação numerada, menu de ações por linha, skeleton, ordenação no mobile e linhas clicáveis por teclado, mantendo a API anterior (consumidores existentes continuam compilando).
7. **Seletores de paciente** em Prontuários/Documentos emitidos trocaram `<select>` por `PatientPicker` (combobox pesquisável), mantendo `?paciente=<id>` e o envio apenas após seleção explícita.

**Consequências.** O painel fica visualmente unificado (hero, KPIs, seções, listas, chips, toasts) e o paciente ganha fluxo completo de gestão. Os testes unitários de módulos/rotas e os E2E que usavam `<select>` nativo foram atualizados para o novo contrato de UI; nenhuma regra de RBAC, cifragem, step-up ou auditoria foi enfraquecida. Sem push ou deploy.


---

## 2026-12-18 — Home pública redesenhada (“Editorial clínico sereno”) em branch própria, com animações CSS e vetores autorais

**Contexto.** O responsável pediu refazer o design da página principal, com referências de sites de médicos e psiquiatras, interface moderna e elegante, animações e elementos gráficos, tudo alinhado e sem bugs visuais, validado por Playwright. Como outro subagente trabalhava no mesmo repositório em `main` com working tree sujo (Fase 7 / Painel moderno v2, incluindo `globals.css` e `tokens.css`), a entrega foi feita em **git worktree** próprio (`/home/moa/codex-hwid-home-redesign`, branch `feat/home-redesign` a partir de `02e9aa2`), sem tocar no HEAD nem nos arquivos não commitados do outro agente.

**Escolhas.**
1. **Direção visual “Editorial clínico sereno”.** Base clara (`--color-surface`/`--color-bg`), Azul Profundo na tipografia e na estrutura, Azul Suave apenas em ações e links, e **um único bloco escuro** (CTA final). Padrões observados em referências do setor (Talkiatry, One Medical, Headway e consultórios de psiquiatria contemporâneos), sem copiar conteúdo nem inventar credenciais, números, depoimentos, preços ou disponibilidade.
2. **Composição em seções:** hero assimétrico com o retrato oficial em moldura arqueada; pilares em 3 colunas com hairline superior; grade 2×2 de áreas vinda de `TREATMENTS`; timeline de 3 etapas (vertical no mobile, horizontal a partir de 860 px); faixa “Quem conduz o cuidado” (tipografia + símbolo oficial, sem foto duplicada); leituras educativas com a mesma fonte do blog (`listPublicArticles().slice(0, 3)`); CTA final em Azul Profundo.
3. **Animação só em CSS, sem JS nem dependência nova.** `@keyframes home-*`, cascata `.home-reveal-*`, hover discreto e `prefers-reduced-motion` neutralizando tudo pela regra global já existente; nenhum `"use client"` novo; bundle inalterado.
4. **Vetores SVG autorais** em `src/components/site/site-illustrations.tsx` (aura do retrato e anéis da faixa do médico), decorativos (`aria-hidden`, `focusable="false"`), sem hex. O contorno do hero criado na primeira versão (`HomeHeroContourVector`) foi removido na revisão de acabamento: seus anéis concêntricos duplicavam o arco da moldura e a aura do retrato.
5. **Sem selo flutuante no retrato.** O badge “Presencial e telepsiquiatria” era cortado pelo arco da moldura (`border-radius: 220px` + `overflow: hidden`) e duplicava o item da lista de meta — foi removido e a lista ficou com 2 itens (uma linha em ≥900 px).
6. **Alvo de toque com folga.** `.home-hero-actions .button { min-height: 48px }`: com exatamente 44 px, o Chromium em DPR fracionário (Pixel 7, 2,625) mede 43,99997 px e o teste de identidade visual falha; 48 px elimina o arredondamento e mantém os dois botões do hero alinhados.
7. **Escopo contido:** apenas `/` e seus recursos visuais; `SiteShell` (header/rodapé compartilhados), rotas, APIs, schema e permissões intocados. O CSS novo foi inserido na região do site público de `globals.css` (antes do bloco autenticado) e os tokens antes da seção 11 de `tokens.css`, para merge sem conflito com o Painel moderno v2.

**Consequências.** A home passa a ter hierarquia editorial, movimento discreto e elementos gráficos próprios sem custo de bundle. Validação no worktree (porta 3100, servidor próprio): `npm test` **132/132**, `npx tsc --noEmit` exit 0, build de produção com `NEXT_DIST_DIR=.next-build` exit 0 (`tsconfig.json` revertido), Playwright `public-and-identity` **12/12** (desktop + mobile) e `a11y-structure` público **2/2**; screenshots por seção em 1280/768/375/320 sem overflow, sem erro de console, com h1 único, piso de 12 px e CTA primário `#0367A6` ≥ 44 px. Fora do escopo: merge em `main`, push, PR e deploy (dependentes de autorização) e o `visual-audit.spec.ts`, arquivo ainda não rastreado do outro subagente e ausente neste branch.
