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

## Registro da sessão atual — 17/12/2026 (Validação Online Completa Pós-Merge do PR #8 + Fase 6 Mantida Atrás dos Gates G1–G4)

1. **Ambiente de validação (VM online)**: `node_modules` instalados (`@prisma/client` v6.19.3), Chromium do Playwright presente, PostgreSQL local em `127.0.0.1:5433`, servidor Next em `:3000` e acesso SSH ao remoto funcionando. `npm ci` **não foi executado** de propósito (apagaria `node_modules` sob um `next dev` ativo); a integridade foi aferida pelos próprios checks (build, `npm test`, Playwright).

2. **Item 1 da tarefa anterior concluído — suíte completa com resultado real**:
   - `npm test`: **66/66** aprovados (`fail 0`), incluindo `privacy-and-retention` e `security-contracts` (antes bloqueados por ausência de `@prisma/client`).
   - `npm run typecheck`: **exit 0**.
   - `NODE_OPTIONS="--dns-result-order=ipv4first" NEXT_DIST_DIR=.next-build npm run build:next`: **exit 0**, sem warnings/erros (`prisma generate` + `next build` 15.5.31).
   - `E2E_CONFIRM=E2E E2E_REUSE_SERVER=1 npm run e2e:frontend`: **40/40** aprovados em `desktop-chromium` e `mobile-chromium` (4.6 min, `E2E_EXIT=0`), cobrindo os 6 casos novos de `tests/e2e/scheduling-and-portal.spec.ts`.
   - `npm run e2e:scheduling -- --confirm E2E`: **27/27** checks `true`, `failedChecks: []`.
   - `npm run db:inspect:schema` (`20/20` tabelas, `ready`), `npm run scheduling:check` (`ready`, 5/5 invariantes), `npm run privacy:check` (`ready`, `auditFreeOfEmailMarkers: true`), `npm run services:check` e `npm run auth:check -- --report-only` (`status: "ready"`).
   - **Nenhum defeito de produto encontrado**; nenhuma linha de código-fonte foi alterada nesta sessão.

3. **Ajustes operacionais (fora do repositório)**:
   - `next dev` que estava de pé desde 16:36 (antes do merge) foi reiniciado via `npm run dev` para descartar cache obsoleto de módulos antes do Playwright.
   - `next build` com `NEXT_DIST_DIR=.next-build` alterou `tsconfig.json` (include de `.next-build/types/**/*.ts`), revertido com `git checkout -- tsconfig.json`; `.next-build` permanece apenas em `exclude`.
   - `nohup.out` criado por execução em background foi removido; árvore final limpa.

4. **Decisão de produto registrada (Fase 6 permanece bloqueada)**:
   - O responsável questionou se a documentação autorizava iniciar receitas/prontuário; confirmado que `docs/ROADMAP_CLINICAL.md` §2/§5, `.clinerules/05-security-privacy-lgpd.md` e `docs/PRIVACY.md` §7 condicionam a Fase 6 aos Gates **G1–G4**, e o responsável determinou **seguir a recomendação da documentação**.
   - Registrado em `docs/DECISIONS.md` (entrada "Fase 6 (prontuário, receitas e documentos clínicos) mantida atrás dos Gates G1–G4") e em `docs/ROADMAP_CLINICAL.md` §2.1, com status e item exato de decisão de cada gate.
   - **Nenhuma** migration, permissão `clinical.*`/`prescription.*`, rota, API ou tela de saúde foi criada. `prisma/schema.prisma` continua com 20 models operacionais; `PANEL_MODULES` mantém os 6 módulos existentes; `/privacidade` segue declarando ausência de prontuário neste marco.
   - Nota técnica do Gate G4: Better Auth instalado `1.7.30` expõe `two-factor` (TOTP) e **não** expõe plugin de passkey (`better-auth/plugins/passkey` não resolve); reautenticação recente ou step-up TOTP são viáveis sem dependência nova.

---

## Próxima tarefa — Fechamento dos Gates G1–G4 com o titular (Etapa Preliminar; sem código clínico)

Obter do Dr. Douglas Vaz, por escrito, as decisões que destravam a Fase 6 e registrá-las em `docs/DECISIONS.md` e `docs/PRIVACY.md` §8:

1. **D7 (Gate G1)** — aprovar a retenção de 5 anos para `AppointmentRequest` recusadas, retiradas e expiradas (proposta em `docs/PRIVACY.md` §5-D7, hoje "sem aprovação").
2. **D1 (Gate G1)** — informar o **canal oficial do titular/encarregado LGPD**, CRM/RQE e canais institucionais, e preencher `/painel/administracao/configuracoes` em Produção (nunca inventar valores).
3. **G2** — aprovar o aditivo LGPD de dados sensíveis de saúde (Art. 11, II, "f") a ser redigido em `docs/PRIVACY.md` e `/privacidade`, incluindo operadores (D4) e portabilidade de cópia integral do prontuário.
4. **G3** — escolher a modalidade de assinatura ICP-Brasil (Memed embarcada **vs.** PDF/A próprio + certificado em nuvem Vidaas/BirdID) e o provedor de storage privado da Fase 6C.
5. **G4** — escolher o reforço de autenticação clínica: reautenticação recente (*fresh session*), step-up TOTP (`two-factor` já disponível) ou passkey (exige pacote adicional).

**Somente após G1–G3 fechados e autorização explícita**, iniciar a **Onda 1** (`docs/ROADMAP_CLINICAL.md` §5): fundação de criptografia de envelope `AES-256-GCM` + storage privado (6C base) e **Prontuário Eletrônico Psiquiátrico — Fase 6A** (`/painel/prontuarios` exclusivo para `ROLES.DOCTOR`, `clinical.*` negado a `SECRETARY` e a `ADMIN` isolado, `contentSha256`, imutabilidade com adendos, `AuditEvent` sem PII, testes negativos e Playwright; `implemented: true` apenas após cobertura completa).

**Estado de referência para retomar:** `main` limpo, `npm test` 66/66, `typecheck` 0, `build:next` exit 0, `e2e:frontend` 40/40, `e2e:scheduling` 27/27.
