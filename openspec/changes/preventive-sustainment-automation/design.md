## Context

O `ltisistemas` já possui ingestão de incidentes via `POST /api/v1/incidents` (`app/api/v1/incidents/route.ts` + `lib/services/incident-ingestion.ts`), gestão comercial por cliente (`ClientContract` em `prisma/schema.prisma`, `lib/actions/commercial-actions.ts`, `components/suporte/ClientHub360View.tsx`) e relatórios mensais (`lib/actions/report-actions.ts`, `lib/utils/report-copy.ts`, `components/suporte/ClientReportView.tsx`), além do portal do cliente (`app/suporte/cliente/page.tsx`). Consulte `proposal.md` para a motivação de negócio.

Restrições observadas no código atual:
- O enum `TicketStatus` em `prisma/schema.prisma` utiliza `ABERTO | PENDENTE | FECHADO` (onde `FECHADO` representa estado resolvido/encerrado).
- O model contratual existente chama-se `ClientContract` (mapeado para `client_contracts`).
- A suíte de testes (`vitest.config.mjs`) exige >= 85% de cobertura em `lib/**/*.{ts,tsx}` e `components/suporte/**/*.{ts,tsx}`.

## Goals / Non-Goals

**Goals:**
- Aceitar eventos preventivos (`HEALTHCHECK`, `PREVENTIVE_ROUTINE`) em `POST /api/v1/incidents` compatíveis tanto com o contrato existente de incidentes quanto com probes externos (ex.: comando Artisan `lti:telemetry` no Laravel 8 / cPanel enviando `eventType`, `title`, `severity`, `environment`, `fingerprint`, `metadata`).
- Isolar eventos preventivos das métricas e alertas de SLA corretivo, persistindo-os já resolvidos (`TicketStatus.FECHADO`) com agrupamento diário por `fingerprint` e extração de métricas estruturadas.
- Persistir checklists mensais de sustentação preventiva vinculados a `ClientContract` (`SustainmentChecklistItem`), com aplicação em 1 clique do template padrão Laravel/Angular no `ClientHub360View`.
- Consolidar disponibilidade (`uptimePercentage`), total de verificações automáticas e checklist preventivo no relatório mensal (`report-actions.ts`, `report-copy.ts`, `ClientReportView.tsx`) e no Portal do Cliente (`app/suporte/cliente/page.tsx`).

**Non-Goals:**
- Conectar diretamente via SSH/FTP ou armazenar credenciais do cPanel da APOSCHESF no `ltisistemas` (toda telemetria entra via HTTPS outbound com API Key).
- Criar um módulo separado de monitoramento ativo por polling (o modelo é push/ingestão passiva recebida do servidor do cliente).
- Alterar o fluxo de emissão de NFS-e ou cobranças financeiras.

## Decisions

### 1. Modelagem de Eventos Preventivos sobre `Ticket` + `TicketOccurrence`
- **Decisão**: Adicionar o enum `IncidentEventType` (`INCIDENT`, `HEALTHCHECK`, `PREVENTIVE_ROUTINE`) e o campo `eventType IncidentEventType @default(INCIDENT)` no model `Ticket`, além de campos estruturados opcionais em `TicketOccurrence` (`isHealthy Boolean?`, `responseTimeMs Int?`, `metadataJson String? @db.Text` ou reutilizando `payload` JSON estruturado + colunas indexáveis `isHealthy` e `responseTimeMs`).
- **Racional**: Reutiliza a autenticação por API Key (`authenticateApiRequest`), deduplicação por `fingerprint`, visualização de timeline (`OccurrenceTimeline`) e vínculo com `User` sem duplicar infraestrutura de tabelas. Para eventos `HEALTHCHECK` e `PREVENTIVE_ROUTINE`, o `Ticket` é gravado com `status: TicketStatus.FECHADO`, `slaDueAt = eventDate` e `eventType != INCIDENT`.
- **Agrupamento de Healthchecks**: Ao contrário de incidentes corretivos (que só agrupam em `ABERTO`/`PENDENTE`), eventos `HEALTHCHECK`/`PREVENTIVE_ROUTINE` com `fingerprint` explícito (ex: `aposchesf-health-2026-12-05`) buscam também registros `FECHADO` do mesmo `userId`, `fingerprint` e `eventType`. Assim, 4 pings diários geram 1 registro consolidado por dia com 4 `TicketOccurrence` cronológicas.
- **Compatibilidade de Payload**: Quando `eventType` for `HEALTHCHECK` ou `PREVENTIVE_ROUTINE`, `screenName` assume default `"Monitoramento Preventivo"` e `description` é derivada de `title` + resumo de `metadata` caso não enviados; `metadata` é aceito como alias/complemento de `payload`. A resposta HTTP retorna `status: result.status`, `resolved: result.status === TicketStatus.FECHADO`, `eventType: result.eventType`.
- **Alternativa considerada**: Criar uma tabela `TelemetryLog` totalmente separada. Rejeitada porque o plano SDD especifica a extensão de `POST /api/v1/incidents` e reaproveitamento de `OccurrenceTimeline`.

### 2. Cálculo de Uptime Percentual (`uptimePercentage`)
- **Decisão**: Criar helper puro em `lib/utils/uptime.ts` (ou em `lib/actions/report-actions.ts`) que calcula:
  - `totalHealthchecks`: total de `TicketOccurrence` pertencentes a tickets `HEALTHCHECK` no período, somado a ocorrências de falha de healthcheck (tickets `INCIDENT` originados por alerta de saúde, identificados por `fingerprint` com prefixo `aposchesf-health-` ou `screenName`/`metadata` marcados como falha de healthcheck, ou ocorrências `HEALTHCHECK` com `isHealthy === false`).
  - `successfulHealthchecks`: ocorrências `HEALTHCHECK` saudáveis (`isHealthy !== false`, onde `databaseStatus`/`database` e `storageWritable`/`storage` não indicam erro).
  - `uptimePercentage`: se `totalHealthchecks > 0`, `Number(((successfulHealthchecks / totalHealthchecks) * 100).toFixed(2))`; caso não haja healthchecks mas haja zero incidentes corretivos, `100` (ou indicador de ausência de telemetria automática).
- **Racional**: Permite que tanto pings saudáveis (`HEALTHCHECK`) quanto alertas disparados pelo mesmo comando (`INCIDENT` quando DB/Storage falham) componham um SLA de disponibilidade real e auditável.

### 3. Isolamento entre Chamados Corretivos e Telemetria Preventiva
- **Decisão**:
  - `getTicketsAction` (listagem padrão da central de chamados e contagem de SLA corretivo) filtra `eventType: IncidentEventType.INCIDENT` por padrão (com filtro opcional para visualizar eventos preventivos, se desejado).
  - `getClientReportAction` busca separadamente chamados corretivos (`eventType: INCIDENT`) e registros preventivos (`eventType in [HEALTHCHECK, PREVENTIVE_ROUTINE]`). Assim, `metrics.totalTickets` reflete exclusivamente chamados corretivos (`correctiveTickets.length`), garantindo que a regra `correctiveTickets.length === 0` funcione corretamente mesmo com ~120 healthchecks no mês.
- **Racional**: Evita inflar falsamente a contagem de "chamados abertos/fechados" ou distorcer o cálculo de SLA corretivo no dashboard de suporte.

### 4. Checklist Mensal de Sustentação (`SustainmentChecklistItem`)
- **Decisão**: Adicionar enum `SustainmentCategory` (`UPTIME`, `SECURITY`, `BACKUP`, `DATABASE`, `INFRASTRUCTURE`) e model `SustainmentChecklistItem` em `prisma/schema.prisma` com relação `contract ClientContract @relation(fields: [contractId], references: [id], onDelete: Cascade)` e índice `@@index([contractId, referenceMonth])`.
- **Template Mensal (Laravel/Angular)**: Definir constante compartilhada com as 6 rotinas padrão:
  1. `[UPTIME]` Verificação contínua de disponibilidade da API Laravel 8 e Frontend Angular 13
  2. `[BACKUP]` Validação de integridade dos backups automáticos (banco de dados e storage cPanel)
  3. `[DATABASE]` Auditoria de saúde do banco de dados, conexões e otimização de consultas
  4. `[SECURITY]` Auditoria de dependências (`composer audit` / `npm audit`) e revisão de logs de segurança
  5. `[INFRASTRUCTURE]` Monitoramento de uso de disco, fila/cron scheduler e rotação de logs no cPanel
  6. `[UPTIME]` Conferência de certificados SSL, headers HTTPS e tempos de resposta dos endpoints críticos
- **Idempotência**: A Server Action `applySustainmentTemplateAction({ contractId, referenceMonth })` verifica títulos já existentes para `(contractId, referenceMonth)` e insere apenas os faltantes.
- **Autorização**: Mutações (`applySustainmentTemplateAction`, `toggleSustainmentChecklistItemAction`, `updateSustainmentChecklistEvidenceAction`, `createSustainmentChecklistItemAction`, `deleteSustainmentChecklistItemAction`) exigem `session.role === "SUPORTE"`. Leituras (`getSustainmentChecklistAction`) permitem `SUPORTE` ou o `CLIENTE` dono do contrato.

### 5. Portal do Cliente (`/suporte/cliente`) e Relatório Executivo
- **Decisão**:
  - Em `app/suporte/cliente/page.tsx`, carregar no servidor (ou via action dedicada `getClientSustainmentSummaryAction`) o status de monitoramento ativo, `uptimePercentage` do mês vigente, total de verificações automáticas e resumo do checklist preventivo do mês vigente, exibindo um banner/card **"Monitoramento Ativo / Operação Estável"** acima do `ClientHub360View` (e também integrando os dados na aba de sustentação quando aplicável).
  - Em `lib/utils/report-copy.ts` e `components/suporte/ClientReportView.tsx`, adicionar bloco **"Sustentação Preventiva, Disponibilidade e Segurança"** tanto na visualização HTML/impressão quanto em `fullFormattedText`, mantendo compatibilidade com o toggle `includeSla`.

## Risks / Trade-offs

- **[Mudança de Schema Prisma em ambiente sem migração automática]** → Documentar atualização com `npx prisma generate` / `npx prisma db push` (ou migration) nas tasks e manter defaults seguros (`eventType @default(INCIDENT)`) para registros pré-existentes.
- **[Testes existentes de `report-actions`, `ticket-actions`, `incident-ingestion` e `ClientHub360View` mockam `prisma`]** → Garantir que mocks existentes continuem compatíveis usando defaults defensivos (`eventType` opcional nos mocks, retorno seguro se `sustainmentChecklistItem` não tiver itens) e atualizar/expandir os testes para manter cobertura >= 85% em linhas, funções, branches e statements.
- **[Timezone na competência `YYYY-MM`]** → Normalizar cálculo do mês de referência a partir da string `YYYY-MM-DD` selecionada no filtro do relatório para evitar deslocamento de dia/mês em UTC vs `-03:00`.
