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

## Registro da sessão atual — 17/12/2026 (Home Pública pelo Repositório Editorial + HSTS de Produção em Módulo Puro; nenhum gate fechado)

1. **Por que esta sessão:** a **Próxima tarefa** (fechamento dos Gates G1–G4) continua dependendo de decisões escritas do titular (D7, D1, G2, G3 e G4) que não podem ser inferidas. Seguindo a instrução de entrada nº 5, foi feita avaliação breve do estado e corrigidas duas lacunas reais fora do escopo clínico: (a) `src/app/page.tsx` lia os artigos direto de `SEED_ARTICLES`, divergindo do CMS usado por `/blog`, `/blog/[slug]`, `/sitemap.xml` e `/api/articles`; (b) nenhuma rota enviava `Strict-Transport-Security`. Nenhuma migration, model, permissão, rota, API ou tela de saúde foi criada; `tests/clinical-gates.test.mjs` permanece ativo e todos os gates seguem **Abertos**.

2. **Entregue:**
   - **Home pela fonte única (`src/app/page.tsx`):** a seção “Leituras educativas” agora usa `listPublicArticles()` (repositório público, em `Promise.all` com `getPublicInstitutionalSettings()`) e mantém `.slice(0, 3)` e `force-dynamic`. `SEED_ARTICLES` e `filterPublicArticles` deixaram de ser importados pela página; allowlist, filtro de publicação e fallback para seeds seguem no repositório. Publicar, editar ou despublicar no painel passa a refletir na home e deixa de existir card apontando para slug ausente no banco.
   - **Estado vazio explícito:** sem artigo publicado, a grade dá lugar a um `div.panel` com `role="status"` e o texto “Nenhum conteúdo publicado no momento”, reutilizando classes e tokens existentes (nenhum CSS novo).
   - **Cabeçalhos em módulo puro (`src/modules/site/security-headers.mjs`, novo):** `buildContentSecurityPolicy`, `buildSecurityHeaders`, `HSTS_MAX_AGE_SECONDS` e `HSTS_HEADER_VALUE` reproduzem exatamente os seis cabeçalhos atuais (CSP com `unsafe-eval`/WebSocket só em desenvolvimento, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Opener-Policy`, `Permissions-Policy`) e só acrescentam `Strict-Transport-Security: max-age=63072000` com `isProductionDeployment` verdadeiro — sem `includeSubDomains` e sem `preload`.
   - **`next.config.mjs`:** importa `buildSecurityHeaders({ isDev, isProductionDeployment: process.env.VERCEL_ENV === "production" })`. Nenhum outro ajuste; HSTS fica ausente em `localhost`/preview e presente só no deploy de produção da Vercel.
   - **Guardas:** `tests/site-states-and-discovery.test.mjs` ganhou 3 casos (home usa `listPublicArticles` sem seeds diretos/Prisma, limite de 3 e estado vazio; política pura de cabeçalhos nos três cenários com HSTS só em produção e CSP de produção sem `unsafe-eval`/`ws:`; `next.config.mjs` importa o módulo, gateia por `VERCEL_ENV` e não duplica o cabeçalho). `tests/e2e/public-and-identity.spec.ts` ganhou 1 caso (desktop e mobile) que compara os cards da home com os três primeiros itens de `/api/articles`, valida `200` em cada `/blog/<slug>` e confere os cabeçalhos de `/` com HSTS ausente no servidor local.
   - **Documentação:** `docs/DECISIONS.md` (duas entradas de 17/12/2026), `docs/SECURITY.md`, `docs/ROUTES.md`, `docs/ARCHITECTURE.md`, `docs/DESIGN_SYSTEM.md`, `docs/PROGRESS.md`, `docs/CLINE_NEXT.md`.

3. **Regra que não pode ser perdida:** a home pública não pode voltar a importar `SEED_ARTICLES`/`filterPublicArticles` diretamente — a fonte de conteúdo público é `listPublicArticles()` (com fallback interno para seeds). O HSTS vive só em `src/modules/site/security-headers.mjs`, gateado por `VERCEL_ENV === "production"`, e não deve ganhar `includeSubDomains`/`preload` sem decisão explícita do titular. Continua valendo a regra anterior: `loading.tsx` não pode existir acima nem dentro de `/painel/conteudos/[id]`.

4. **Validação executada:** `npm test` **80/80**; `npm run typecheck` exit 0; `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next` exit 0 (reverter `tsconfig.json` com `git checkout -- tsconfig.json` após o build); `E2E_REUSE_SERVER=1 E2E_CONFIRM=E2E npx playwright test` **46/46** em `desktop-chromium` e `mobile-chromium` (4.0 min, exit 0), após reiniciar `node scripts/dev.mjs` na porta 3000.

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

**Estado de referência para retomar:** `main` sincronizada com `origin/main` após o push desta sessão, `npm test` **80/80**, `typecheck` exit 0, `build:next` exit 0, `e2e:frontend` **46/46** e `e2e:scheduling` **27/27** (17/12/2026). Gates G1–G4 **Abertos**; 20 models, 10 enums, 12 permissions e 6 módulos `implemented: true`, todos operacionais.

