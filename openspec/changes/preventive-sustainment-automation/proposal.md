## Why

Contratos recorrentes de sustentação (como o da APOSCHESF em produção no cPanel com Laravel 8 e Angular 13) exigem comprovação mensal objetiva do valor técnico entregue, especialmente em meses estáveis com zero chamados corretivos abertos. Sem ingestão automatizada de telemetria preventiva e checklists contratuais auditáveis, o relatório executivo mensal carece de evidências concretas de observabilidade contínua, disponibilidade (uptime), backups e rotinas de manutenção.

## What Changes

- **Ingestão de Telemetria Preventiva (`incident-api`)**: Expandir `POST /api/v1/incidents` e `ingestIncidentService` para suportar `eventType` (`INCIDENT`, `HEALTHCHECK`, `PREVENTIVE_ROUTINE`), payload estruturado de saúde (`metadata`, `severity`, `environment`, `fingerprint`), persistência automática sem alertas de SLA corretivo para rotinas preventivas e cálculo de disponibilidade (`uptimePercentage`) no período.
- **Checklist Mensal de Sustentação por Contrato (`client-commercial-management`)**: Adicionar o modelo `SustainmentChecklistItem` no Prisma vinculado a `ClientContract` (com `referenceMonth` `YYYY-MM`, categoria `UPTIME | SECURITY | BACKUP | DATABASE | INFRASTRUCTURE`, conclusão e nota de evidência), Server Actions dedicadas e aba **"Sustentação Preventiva"** no `ClientHub360View` com botão **"Aplicar Template Mensal (Laravel/Angular)"** para gerar as 6 rotinas padrão em 1 clique.
- **Relatório Executivo & Portal do Cliente (`client-support-report`)**: Integrar métricas de uptime, total de verificações automáticas e checklist preventivo concluído em `report-actions.ts`, `report-copy.ts` e `ClientReportView.tsx` (com narrativa inteligente quando não houver incidentes corretivos), além de exibir o indicador visual de **Monitoramento Ativo / Operação Estável** e o resumo das rotinas preventivas no Portal do Cliente (`/suporte/cliente`).

## Capabilities

### New Capabilities
- `incident-api`: Suporte a eventos preventivos (`HEALTHCHECK` e `PREVENTIVE_ROUTINE`), métricas estruturadas de infraestrutura/aplicação e cálculo de uptime percentual na API `POST /api/v1/incidents`.
- `client-commercial-management`: Gestão de checklists mensais de sustentação preventiva (`SustainmentChecklistItem`) vinculados a contratos ativos no Hub 360° com template Laravel/Angular e registro de evidências.
- `client-support-report`: Consolidação executiva de disponibilidade, telemetria preventiva e checklist contratual no relatório mensal, copywriting automático e painel de saúde no portal do cliente.

### Modified Capabilities
<!-- Os specs base ainda residem nas changes anteriores não arquivadas; as extensões estão declaradas acima para validação consistente. -->

## Impact

- **Banco de Dados (`prisma/schema.prisma`)**: Adição de enum `IncidentEventType`, enum `SustainmentCategory`, campos de telemetria/evento em `Ticket` / `TicketOccurrence` e novo model `SustainmentChecklistItem` relacionado a `ClientContract`.
- **API & Serviços**: `app/api/v1/incidents/route.ts`, `lib/services/incident-ingestion.ts`, `lib/utils/incident-fingerprint.ts`.
- **Server Actions & Utilitários**: `lib/actions/commercial-actions.ts`, `lib/actions/report-actions.ts`, `lib/actions/ticket-actions.ts`, `lib/utils/report-copy.ts`.
- **Interface (Next.js App Router / React)**: `components/suporte/ClientHub360View.tsx`, `components/suporte/ClientReportView.tsx`, `app/suporte/cliente/page.tsx`.
- **Qualidade & Testes (Vitest)**: Novos testes unitários, de API e de componentes garantindo aderência à meta de cobertura mínima de 85% (`vitest.config.mjs`).
