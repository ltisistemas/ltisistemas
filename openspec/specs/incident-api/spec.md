# incident-api Specification

## Purpose

Estende a API de ingestão de incidentes (`POST /api/v1/incidents`) para receber eventos de telemetria preventiva (`HEALTHCHECK` e `PREVENTIVE_ROUTINE`), armazenar métricas estruturadas de saúde de infraestrutura/aplicação sem acionar SLA corretivo e calcular a disponibilidade mensal (`uptimePercentage`) do cliente.

## Requirements

### Requirement: Preventive Event Type Ingestion
The system SHALL extend `POST /api/v1/incidents` to accept an optional `eventType` field with allowed values `INCIDENT`, `HEALTHCHECK`, and `PREVENTIVE_ROUTINE`, defaulting to `INCIDENT` when omitted.

#### Scenario: Ingesting a standard corrective incident without eventType
- **WHEN** an authenticated client posts a valid incident payload without `eventType`
- **THEN** the system treats `eventType` as `INCIDENT`, applies standard corrective validation (`title`, `screenName`, `description`), and creates or updates an active ticket with SLA tracking

#### Scenario: Ingesting a HEALTHCHECK or PREVENTIVE_ROUTINE event
- **WHEN** an authenticated client posts a payload with `eventType` equal to `HEALTHCHECK` or `PREVENTIVE_ROUTINE` and a valid `title`
- **THEN** the system accepts optional `screenName` (defaulting to `"Monitoramento Preventivo"`) and optional `description` (derived from `title` and `metadata` if omitted), persists the record already resolved (`status: "FECHADO"` / `resolved: true`), and does NOT trigger corrective SLA alerts

#### Scenario: Rejecting an invalid eventType
- **WHEN** an authenticated client posts a payload with an unrecognized `eventType` value
- **THEN** the system responds with HTTP 400 Bad Request describing the allowed `eventType` values

### Requirement: Structured Health Telemetry Metadata and Daily Grouping
The system SHALL extract, sanitize, and store structured health metrics from `metadata` or `payload` (`responseTimeMs`, `databaseStatus`, `storageWritable`, `diskUsagePercent`, `lastBackupAt`, `environment`, `severity`, `checkedAt`) on preventive occurrences, and SHALL support explicit `fingerprint` grouping across resolved preventive records.

#### Scenario: Storing structured metrics on healthcheck occurrence
- **WHEN** a client sends `metadata` containing `responseTimeMs`, `databaseStatus` (or `database`), `storageWritable` (or `storage`), `diskUsagePercent`, and `lastBackupAt`
- **THEN** the system sanitizes sensitive keys, persists the structured metrics on the occurrence, and exposes parsed telemetry fields for reporting

#### Scenario: Grouping recurring daily healthchecks by fingerprint
- **WHEN** an automated cron job sends multiple `HEALTHCHECK` payloads on the same day with the same `fingerprint`
- **THEN** the system appends a new `TicketOccurrence` to the matching preventive record for that client and increments `occurrenceCount` instead of creating duplicate daily records

### Requirement: Period Uptime Percentage Calculation
The system SHALL compute a client's `uptimePercentage` over a date range from the ratio of healthy automated checks to total health checks recorded in that period.

#### Scenario: Calculating uptime with mixed healthy and unhealthy checks
- **WHEN** a client records 119 healthy `HEALTHCHECK` occurrences and 1 failed health check in the period
- **THEN** the system calculates `uptimePercentage` as `(119 / 120) * 100` (99.17%)

#### Scenario: Calculating uptime with all healthy checks
- **WHEN** a client records only healthy `HEALTHCHECK` occurrences in the period
- **THEN** the system calculates `uptimePercentage` as `100`
