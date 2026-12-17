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

## Registro da sessão atual — 17/12/2026 (Redesign Editorial Acolhedor, Iconografia Monoline/Duotone, Vetores Serenos e Suíte Playwright 34/34)

1. **Redesign visual completo do site institucional com personalidade acolhedora, elegante e fiel à identidade oficial**:
   - **Inspiração pesquisada**: analisados padrões visuais e de jornada do paciente de referências em psiquiatria e saúde mental (McLean Hospital, Talkiatry, Alma, Sheppard Pratt e Holiste Psiquiatria), traduzidos para a paleta oficial (`#0367A6`, `#023859`, `#0378A6`, `#049DBF`, `#F2F2F2`) sem inventar credenciais, depoimentos ou dados clínicos.
   - **Iconografia e vetores autorais (`src/components/site/site-icons.tsx`, `src/components/site/site-illustrations.tsx`, `src/components/dashboard/icons.tsx`)**:
     - `SiteIcon` entrega 22 ícones monoline com preenchimento duotone sutil (`strokeWidth={1.7}`, `aria-hidden="true"`, `focusable="false"`) e mapeamento temático `iconForTreatmentSlug` para Ansiedade, Depressão, TDAH em adultos e Transtorno bipolar.
     - `PortraitAuraVector` emoldura o retrato oficial do Dr. Douglas Vaz na Home e em `/sobre`; `SubtleHorizonVector` traz leveza orgânica aos cabeçalhos `.page-hero` das páginas internas em desktop; `CareConnectionVector` compõe o fundo do `.cta-banner`. `PanelIcon` recebeu refinamento de traço (`1.75px`) para harmonia com o painel.
   - **Tokens, tipografia e componentes (`src/styles/tokens.css`, `src/app/globals.css`, páginas públicas e `/painel`)**:
     - `h1` e `h2` passam a utilizar `Gantari` (`--font-display`), mantendo `DM Sans` para leitura corrida, formulários e navegação.
     - Novos tokens atmosféricos derivados da paleta oficial (`--color-surface-warm`, `--gradient-hero`, `--gradient-page-hero`, `--gradient-portrait`, `--gradient-cta`, `--gradient-auth`, `--shadow-card`, `--shadow-card-hover`, `--shadow-portrait`), mantendo **zero cores hexadecimais avulsas** em `src/app/globals.css` e nos SVGs.
     - Aplicados `.eyebrow-pill`, `.icon-chip`, `.portrait-stage`, `.journey-card` (etapas `01`–`03`), `.check-list` e `.feature-card-interactive` em `/`, `/sobre`, `/tratamentos`, `/tratamentos/[slug]`, `/consulta-online`, `/agendar`, `/contato`, `/blog`, `/blog/[slug]`, `/privacidade`, `/login`, `/primeiro-acesso`, `/not-found` e `/painel`, além de alinhamento exato de `.page-hero-inner` à grade `.container` e breakpoint `1120px` sem quebra de linha no header desktop.
   - **Correção de acessibilidade nos drawers mobile (`src/components/site/site-shell.tsx`, `src/components/dashboard/app-shell.tsx`)**:
     - Restauração de foco ao botão acionador (`Menu` / `Abrir menu`) movida para `useEffect` pós-commit (`restoreFocusRef`), garantindo que o foco retorne após a remoção de `inert` do cabeçalho ao pressionar `Escape` ou fechar a gaveta.
   - **Suporte a `NEXT_DIST_DIR` opcional (`next.config.mjs`, `.gitignore`)**: permite validar builds de produção isolados sem sobrescrever `.next` enquanto `next dev --turbopack` está ativo em `http://localhost:3000`.

2. **Checks validados em 17/12/2026**:
   - `npm test`: **44/44** testes aprovados (incluindo nova guarda para ícones e vetores em `tests/design-tokens.test.mjs`).
   - `npm run typecheck`: saída `0`.
   - `NEXT_DIST_DIR=.next-build npm run build:next`: compilado sem erros nem avisos.
   - `npm run e2e:frontend:install` + `E2E_REUSE_SERVER=1 E2E_CONFIRM=E2E npm run e2e:frontend`: **34/34** testes Playwright aprovados em `desktop-chromium` e `mobile-chromium`.
   - **Inspeção visual direta em navegador Chromium**: verificadas capturas reais e ausência de overflow horizontal em `320px`, `360px`, `375px`, `390px`, `768px`, `1024px`, `1120px`, `1280px` e `1440px`, mantendo o servidor `npm run dev` saudável em `http://localhost:3000`.

---

## Próxima tarefa — Confirmação Institucional pelo Titular e Preparação de Deploy Controlado

1. **Dados institucionais e governança pendentes de confirmação pelo Dr. Douglas Vaz (nunca inventar ou assumir)**:
   - Canal oficial LGPD do titular (D1) em `src/app/privacidade/page.tsx`;
   - Canais de contato, endereço/horários oficiais em `src/app/contato/page.tsx`;
   - Número de CRM/RQE e minibiografia definitiva em `src/app/sobre/page.tsx` e `src/config/doctor.ts`;
   - Aprovação formal da política D7 (retenção de 5 anos para `AppointmentRequest` decididas/expiradas em `docs/PRIVACY.md` e `scripts/apply-retention.mjs`).
2. **Deploy em Produção e ativação inicial controlada (somente mediante autorização explícita)**:
   - Executar suíte contra build `next start` (`E2E_CONFIRM=E2E E2E_SERVER=start npm run e2e:frontend`) quando encerrar o servidor de desenvolvimento;
   - Verificar aplicação das migrations (`20261216180000_add_appointment_outcome_events`) no build da Vercel e validar `/login`, `/blog`, `/api/articles` e `/primeiro-acesso` em Produção.
