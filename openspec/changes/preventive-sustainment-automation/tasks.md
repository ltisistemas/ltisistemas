## 1. Modelagem de Dados (Prisma)

- [x] 1.1 Adicionar enums `IncidentEventType` (`INCIDENT`, `HEALTHCHECK`, `PREVENTIVE_ROUTINE`) e `SustainmentCategory` (`UPTIME`, `SECURITY`, `BACKUP`, `DATABASE`, `INFRASTRUCTURE`) em `prisma/schema.prisma`, adicionar `eventType` em `Ticket` e campos de telemetria (`isHealthy`, `responseTimeMs`) em `TicketOccurrence`, e criar o model `SustainmentChecklistItem` vinculado a `ClientContract`; verificar com `npx prisma validate` e `npx prisma generate`.

## 2. API de Telemetria Preventiva e Uptime (`incident-api`)

- [x] 2.1 Atualizar `lib/utils/incident-fingerprint.ts` e criar helper `lib/utils/uptime.ts` para extrair/normalizar métricas estruturadas (`responseTimeMs`, `databaseStatus`, `storageWritable`, `diskUsagePercent`, `lastBackupAt`) e calcular `uptimePercentage` por período; verificar com testes unitários em `tests/unit/utils/`.
- [x] 2.2 Atualizar `lib/services/incident-ingestion.ts` e `app/api/v1/incidents/route.ts` para suportar `eventType` (`INCIDENT | HEALTHCHECK | PREVENTIVE_ROUTINE`), `metadata`, `severity`, `environment` e `fingerprint` explícito, gravando eventos preventivos como `FECHADO` com agrupamento diário e sem acionar SLA corretivo; verificar com testes em `tests/unit/services/incident-ingestion.test.ts` e `tests/api/incidents-ingest.test.ts`.
- [x] 2.3 Atualizar `lib/actions/ticket-actions.ts` para isolar listagem/estatísticas corretivas (`eventType: INCIDENT`) dos pings preventivos por padrão e verificar compatibilidade com `tests/unit/actions/ticket-actions.test.ts`.

## 3. Checklist Mensal de Sustentação no Hub 360° (`client-commercial-management`)

- [x] 3.1 Implementar Server Actions e template Laravel/Angular (6 rotinas padrão) em `lib/actions/commercial-actions.ts` (ou módulo dedicado importado por ela) para listar checklist por contrato/mês (`YYYY-MM`), aplicar template idempotente, alternar conclusão (`completedAt`), atualizar `evidenceNote`, criar item customizado e excluir item com validação de role `SUPORTE`; verificar com testes em `tests/unit/actions/commercial-actions.test.ts`.
- [x] 3.2 Adicionar a aba **"Sustentação Preventiva"** em `components/suporte/ClientHub360View.tsx` com seletor de contrato e mês (`YYYY-MM`), botão **"Aplicar Template Mensal (Laravel/Angular)"**, toggle de conclusão e edição de evidências; verificar com testes em `tests/components/ClientHub360View.test.tsx`.

## 4. Relatório Executivo e Portal do Cliente (`client-support-report`)

- [x] 4.1 Atualizar `lib/actions/report-actions.ts` para agregar healthchecks preventivos, `uptimePercentage`, latência média (`avgResponseTimeMs`) e `SustainmentChecklistItem` do período separando chamados corretivos de eventos preventivos; verificar com testes em `tests/unit/actions/report-actions.test.ts`.
- [x] 4.2 Atualizar `lib/utils/report-copy.ts` e `components/suporte/ClientReportView.tsx` com o bloco **"Sustentação Preventiva, Disponibilidade e Segurança"** e a narrativa inteligente para `correctiveTickets.length === 0`; verificar com testes unitários de copywriting e `tests/components/ClientReportView.test.tsx`.
- [x] 4.3 Atualizar `app/suporte/cliente/page.tsx` para exibir o indicador visual **"Monitoramento Ativo / Operação Estável"**, `uptimePercentage` do mês vigente e resumo das rotinas preventivas concluídas; verificar renderização e testes de componente/página.

## 5. Verificação de Qualidade e Cobertura

- [ ] 5.1 Executar `npm run lint`, `npm run build` e `npm run test:coverage` garantindo cobertura mínima de 85% em linhas, funções, branches e statements sem regressões.
