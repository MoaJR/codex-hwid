# Sistema Web — Consultório Dr. Douglas Vaz

Aplicação web exclusiva da operação clínica e presença institucional do **Dr. Douglas Vaz** (psiquiatria). Produto de instância única — **não é SaaS e não é multi-tenant**.

## Pontos de partida obrigatórios

1. [`docs/CLINE_NEXT.md`](docs/CLINE_NEXT.md) — estado atual verificado e próxima tarefa específica.
2. [`.clinerules/CLINE_START.md`](.clinerules/CLINE_START.md) — regras operacionais, segurança e critérios de entrega.
3. [`docs/PRODUCT_BASELINE.md`](docs/PRODUCT_BASELINE.md), [`docs/VISUAL_IDENTITY.md`](docs/VISUAL_IDENTITY.md) e [`docs/UX_NAVIGATION.md`](docs/UX_NAVIGATION.md).
4. [`docs/LOCAL_DEVELOPMENT.md`](docs/LOCAL_DEVELOPMENT.md) e [`docs/PRIVACY.md`](docs/PRIVACY.md).

## Modelo de acesso

- **Painel profissional (`/painel/*`)**: o Dr. Douglas Vaz acumula os papéis técnicos `DOCTOR` e `ADMIN` na mesma conta e opera um único painel unificado, sem seletor de papel nem menus duplicados. A secretaria (`SECRETARY`) utiliza a casca profissional restrita estritamente às permissões operacionais concedidas.
- **Portal do paciente (`/painel/*` com casca dedicada)**: navegação própria, acolhedora e isolada estritamente nos dados do `userId` autenticado na sessão do servidor.

## Comandos principais de desenvolvimento local

```bash
docker compose -f compose.dev.yml up -d --wait
npm run db:generate
npm run db:migrate:deploy
npm run db:inspect:schema
npm run db:seed:articles

npm test
npm run typecheck
npm run build:next
npm run e2e:frontend
```

> Nunca utilize dados reais de pacientes nem exponha `.env*` ou segredos em desenvolvimento e testes.
