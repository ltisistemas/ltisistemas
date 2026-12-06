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
- **THEN** the executive narrative explicitly highlights that **99,9%+** operational stability (or the computed availability) and the absence of incidents result from continuous monitoring and the preventive maintenance routines listed in the report

#### Scenario: Exporting and printing the preventive sustainment block
- **WHEN** the user views `ClientReportView`, copies the executive text, or prints/generates a PDF
- **THEN** the **"Sustentação Preventiva, Disponibilidade e Segurança"** section with uptime, automated check totals, and checklist items with evidence notes is rendered and included in the copied text

### Requirement: Client Portal Active Monitoring and Preventive Summary
The system SHALL update `/suporte/cliente` (`app/suporte/cliente/page.tsx`) to display a **"Monitoramento Ativo / Operação Estável"** visual status card showing the current month's `uptimePercentage`, automated verification count, and completed preventive routines summary for the authenticated client.

#### Scenario: Client opens the customer portal
- **WHEN** an authenticated `CLIENTE` user accesses `/suporte/cliente`
- **THEN** the portal displays the **"Monitoramento Ativo / Operação Estável"** indicator, monthly uptime percentage, and the summary of completed preventive routines for their account
