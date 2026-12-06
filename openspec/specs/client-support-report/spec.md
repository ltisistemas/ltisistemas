# client-support-report Specification

## Purpose

Integra indicadores de telemetria preventiva, disponibilidade (`uptimePercentage`) e checklists contratuais concluídos ao relatório executivo mensal e ao portal do cliente, garantindo comprovação técnica contínua mesmo em meses sem chamados corretivos.

## Requirements

### Requirement: Preventive Sustainment Aggregation in Monthly Reports
The system SHALL aggregate preventive telemetry (`HEALTHCHECK` and `PREVENTIVE_ROUTINE` occurrences, `uptimePercentage`, average `responseTimeMs`) and `SustainmentChecklistItem` records for the selected period in `report-actions.ts`, while keeping corrective ticket counts and SLA compliance metrics isolated from preventive telemetry pings.

#### Scenario: Generating report with preventive checks and zero corrective tickets
- **WHEN** a client has automated `HEALTHCHECK` occurrences and completed checklist items in the period and zero `INCIDENT` corrective tickets
- **THEN** the report metrics report `totalTickets = 0` for corrective incidents and populate the preventive sustainment summary with `uptimePercentage`, `totalHealthchecks`, and checklist completion counts

### Requirement: Intelligent Executive Narrative for Preventive Stability
The system SHALL update `report-copy.ts` and `ClientReportView.tsx` to include the executive section **"Sustentação Preventiva, Disponibilidade e Segurança"** and apply a smart narrative rule when `correctiveTickets.length === 0`.

#### Scenario: Narrative when no corrective tickets occurred
- **WHEN** `correctiveTickets.length === 0` (`totalTickets === 0`) for the selected period
- **THEN** if healthchecks exist, the executive narrative reports their measured availability without claiming that monitoring caused the absence of incidents; if no healthchecks exist, it states that availability was not measured and does not imply operational stability

#### Scenario: Exporting and printing the preventive sustainment block
- **WHEN** the user views `ClientReportView`, copies the executive text, or prints/generates a PDF
- **THEN** the **"Sustentação Preventiva, Disponibilidade e Segurança"** section with uptime, automated check totals, and checklist items with evidence notes is rendered and included in the copied text

#### Scenario: Reporting a period without healthchecks
- **WHEN** no automated healthchecks were recorded for the selected period
- **THEN** the report shows availability as unavailable rather than `100%`, and explains that the absence of corrective tickets does not establish uptime

### Requirement: Client Portal Active Monitoring and Preventive Summary
The system SHALL update `/suporte/cliente` (`app/suporte/cliente/page.tsx`) to display a **"Monitoramento Ativo / Operação Estável"** visual status card showing the current month's `uptimePercentage`, automated verification count, and completed preventive routines summary for the authenticated client.

#### Scenario: Client opens the customer portal
- **WHEN** an authenticated `CLIENTE` user accesses `/suporte/cliente`
- **THEN** the portal displays the measured monthly uptime and completed preventive routines; it shows **"Monitoramento Ativo / Operação Estável"** only when healthcheck telemetry exists and the operational status is stable

#### Scenario: Client portal has no healthcheck telemetry
- **WHEN** no automated healthchecks were recorded for the current month
- **THEN** the portal shows **"Sem dados de monitoramento"** and an unavailable uptime instead of reporting `100%` or stable operation

### Requirement: On-demand AI copy based on period evidence
The system SHALL allow support staff to generate an improved monthly executive copy with Gemini using the selected client's report metrics and only the matching `CLIENTES/{clientId}/PERIODO_{ddMMyyyy}_{ddMMyyyy}/coleta_dados.MD` file. The API key SHALL remain server-side, and the deterministic report SHALL remain available if AI generation fails.

#### Scenario: Support generates copy for one client and period
- **WHEN** an authenticated support user selects one client and a period with a matching evidence file, then requests Gemini copy
- **THEN** the server sends the report metrics and that period's evidence to Gemini, preserves the report's fixed indicators, and returns an executive narrative for review, copy, and printing

#### Scenario: Evidence or Gemini is unavailable
- **WHEN** the matching evidence file or `GEMINI_API_KEY` is missing, or Gemini returns an error
- **THEN** the action reports an explicit error and the existing deterministic report remains usable

#### Scenario: User requests AI copy without support authorization
- **WHEN** a user without the support role invokes Gemini copy generation
- **THEN** the action rejects the request without reading evidence files or calling Gemini
