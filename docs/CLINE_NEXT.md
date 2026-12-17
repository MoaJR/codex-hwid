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

## Registro da sessão atual — 17/12/2026 (Estados Explícitos de Carregamento/Erro, Descoberta Pública `robots.txt`/`sitemap.xml` e Breadcrumb Navegável; nenhum gate fechado)

1. **Por que esta sessão:** a **Próxima tarefa** anterior (fechamento dos Gates G1–G4) continua dependendo de decisões escritas do titular (D7, D1, G2, G3 e G4) que não podem ser inferidas. Seguindo a instrução de entrada nº 5, foi feita avaliação breve do estado e escolhido o próximo passo de maior valor **inteiramente fora do escopo clínico**. Nenhuma migration, model, permissão, rota, API ou tela de saúde foi criada; `tests/clinical-gates.test.mjs` permanece ativo e todos os gates seguem **Abertos**.

2. **Entregue:**
   - **Carregamento explícito no painel:** `src/components/dashboard/panel-loading.tsx` (`PanelLoadingSkeleton`, Server Component, sem `h1`, `role="status"`, `aria-live="polite"`, `aria-busy="true"`, texto `sr-only`, blocos decorativos `aria-hidden`) + `loading.tsx` em `src/app/painel/{agenda,acompanhamento,administracao,conta}/` (o de `administracao` cobre `configuracoes`). CSS tokenizado (`.panel-loading`, `.panel-skeleton-*`, `@keyframes panel-skeleton-pulse`) em `src/app/globals.css`, sem hex novos e neutralizado por `prefers-reduced-motion`.
   - **Contorno de erro global público:** `src/app/error.tsx` (client) reutiliza `SiteShell`, com `role="alert"`, botão `Tentar novamente` (`reset`) e link `Voltar ao início`; não expõe `error.message`, stack nem HTML arbitrário. `src/app/painel/error.tsx` permanece.
   - **Descoberta pública:** `src/modules/site/public-discovery.mjs` + `.d.mts` (política pura: `PUBLIC_STATIC_PATHS`, `ROBOTS_DISALLOW_PATHS`, `normalizeSiteOrigin`, `resolvePublicSiteOrigin`, `buildPublicSitemapEntries`), `src/app/robots.ts` e `src/app/sitemap.ts` (metadata routes `force-dynamic`; sitemap via `listPublicArticles`, nunca Prisma direto, tolerante a falha de banco; sem origem canônica válida em Produção o sitemap não é publicado). `robots.txt` bloqueia `/painel`, `/api/`, `/login`, `/primeiro-acesso` — orientação de rastreamento, não controle de acesso.
   - **Breadcrumb:** `nav.app-breadcrumb[aria-label="Localização atual"]` com `aria-current="page"`; links `white-space: nowrap`/`flex-shrink: 0`, setas `flex-shrink: 0`, item atual com `min-width: 0` + reticências (deixou de quebrar em duas linhas em `/painel/administracao/configuracoes`).
   - **Desenvolvimento:** `devIndicators: false` em `next.config.mjs` (somente `isDev`), pois o selo "N" do Next.js cobria `Sair da conta` e o item `Início` da barra inferior mobile.
   - **Testes:** novo `tests/site-states-and-discovery.test.mjs` (7 testes) e novo caso E2E em `tests/e2e/public-and-identity.spec.ts` (`/robots.txt` e `/sitemap.xml`).
   - **Documentação:** `docs/ROUTES.md`, `docs/UX_NAVIGATION.md`, `docs/DESIGN_SYSTEM.md`, `docs/DECISIONS.md` (entrada de 17/12/2026), `docs/PROGRESS.md`, `docs/CLINE_NEXT.md`.

3. **Correção durante a implementação (não repetir):** os boundaries `src/app/painel/loading.tsx` e `src/app/painel/conteudos/loading.tsx` foram criados e depois **removidos**: sob streaming, eles faziam o `notFound()` de `/painel/conteudos/[id]` (artigo inexistente) responder `200` em vez de `404` (verificado em navegador real). O `404` real foi restaurado e `tests/site-states-and-discovery.test.mjs` falha se algum `loading.tsx` ancestral (`src/app/loading.tsx`, `src/app/painel/loading.tsx`, `src/app/painel/conteudos/loading.tsx`) for recriado sem revisar esse contrato. Se for desejado skeleton também para `/painel` e `/painel/conteudos`, usar route group próprio que não envolva `[id]` e ajustar os testes que citam os caminhos atuais (`tests/security-contracts.test.mjs`, `tests/editorial-workflow.test.mjs`).

4. **Validação executada:** `npm test` **77/77**; `npm run typecheck` exit 0; `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next` exit 0 (reverter `tsconfig.json` com `git checkout -- tsconfig.json` após o build); `E2E_REUSE_SERVER=1 E2E_CONFIRM=E2E npx playwright test` **42/42** em `desktop-chromium` e `mobile-chromium`; `npm run e2e:scheduling -- --confirm E2E` **27/27** — atenção: rodar imediatamente após o Playwright falha por 429 no bucket de 60s do rate limit `scheduling:mutate` (10/min por ator); aguardar ~60s e repetir resolve (artefato de limite, não regressão); `scheduling:check` e `privacy:check` em `ready`. Capturas de tela confirmaram: skeleton durante o carregamento de `/painel/agenda`, breadcrumb em linha única, ausência do selo "N" de desenvolvimento.

5. **Nenhum gate foi fechado** e nenhuma aprovação, data ou evidência foi registrada em nome do titular.

---


## Próxima tarefa — Fechamento dos Gates G1–G4 com o titular (Etapa Preliminar; sem código clínico)

Obter do Dr. Douglas Vaz as cinco decisões abaixo e registrá-las conforme o **formulário de decisão** de `docs/GATES_G1_G4.md` §6. **Nada pode ser preenchido por inferência do agente.**

1. **D7 (Gate G1)** — aprovar ou não a retenção de 5 anos para `AppointmentRequest` recusadas, retiradas e expiradas (texto proposto em `docs/GATES_G1_G4.md` §1.2).
2. **D1 (Gate G1)** — informar CRM, RQE, canais institucionais e o **e-mail oficial do titular/LGPD** e preencher `/painel/administracao/configuracoes` (checklist precisa fechar 3/3; `/privacidade` passa a exibir o canal).
3. **G2** — aprovar (ou revisar) o aditivo LGPD de dados sensíveis do Art. 11, II, “f” redigido em `docs/GATES_G1_G4.md` §2, com registro proposto como **D8** em `docs/PRIVACY.md` §5/§8 e seção pública correspondente em `/privacidade` (publicar apenas com a Fase 6 em operação).
4. **G3** — escolher a modalidade de assinatura ICP-Brasil (**Memed embarcada** vs. **PDF/A próprio + certificado em nuvem Vidaas/BirdID**) e o provedor de **storage privado** da Fase 6C (`docs/GATES_G1_G4.md` §3).
5. **G4** — escolher o reforço de autenticação clínica: **A** reautenticação recente (*fresh session*, sem dependência nova), **B** step-up TOTP (plugin presente no `better-auth` 1.7.30, mas exige migration aditiva de `User.twoFactorEnabled` + `twoFactor`) ou **C** passkey (exige pacote adicional) (`docs/GATES_G1_G4.md` §4).

**Como registrar cada decisão (mesma alteração, verificada por testes):**
- `docs/DECISIONS.md`: entrada nova com data, contexto, escolha e consequências.
- `docs/PRIVACY.md`: linha de aprovação em §8 (D7; D8 para o aditivo de saúde) e status na tabela de §5.
- `docs/ROADMAP_CLINICAL.md` §2.1: linha do gate correspondente passa de **Aberto** para **Fechado** com a evidência.
- **D7**: atualizar `status` de `appointmentRequests` em `scripts/apply-retention.mjs` (hoje `pending_approval`).
- **Guardas que precisam ser ajustadas junto**: `tests/privacy-and-retention.test.mjs` (exige D7 marcada como sem aprovação enquanto não houver aprovação) e `tests/clinical-gates.test.mjs` (formulário do dossiê em branco; escopo clínico bloqueado apenas enquanto algum gate estiver **Aberto**).

**Somente após G1–G3 fechados e autorização explícita**, iniciar a **Onda 1** (`docs/ROADMAP_CLINICAL.md` §5): fundação de criptografia de envelope `AES-256-GCM` + storage privado (6C base) e **Prontuário Eletrônico Psiquiátrico — Fase 6A** (`/painel/prontuarios` exclusivo para `ROLES.DOCTOR`, `clinical.*` negado a `SECRETARY` e a `ADMIN` isolado, `contentSha256`, imutabilidade com adendos, `AuditEvent` sem PII, testes negativos e Playwright; `implemented: true` apenas após cobertura completa).

**Estado de referência para retomar:** `main` sincronizada com `origin/main` após o push desta sessão, `npm test` **77/77**, `typecheck` exit 0, `build:next` exit 0, `e2e:frontend` **42/42** e `e2e:scheduling` **27/27** (17/12/2026). Gates G1–G4 **Abertos**; 20 models, 10 enums, 12 permissions e 6 módulos `implemented: true`, todos operacionais.

