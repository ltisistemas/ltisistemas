import { prisma } from "../db/prisma";
import {
  TicketStatus,
  TicketType,
  IncidentOrigin,
  IncidentEventType,
} from "@prisma/client";
import { formatTicketCode } from "../utils/ticket-code";
import {
  resolveIncidentFingerprint,
  sanitizePayload,
} from "../utils/incident-fingerprint";
import { extractHealthMetrics, isHealthFailureIncident } from "../utils/uptime";

export interface IngestIncidentInput {
  userId: string;
  title: string;
  screenName?: string;
  description?: string;
  eventType?: IncidentEventType | "INCIDENT" | "HEALTHCHECK" | "PREVENTIVE_ROUTINE" | string;
  type?: "BUG" | "FEATURE" | TicketType | string;
  origin?: "FRONT" | "BACK" | "INFRA" | "EVENT" | "OUTROS" | string;
  severity?: string;
  environment?: string;
  fingerprint?: string;
  sourceUrl?: string | null;
  targetUrl?: string | null;
  occurredAt?: Date | string | null;
  errorLog?: string | null;
  payload?: unknown;
  metadata?: unknown;
  headers?: unknown;
}

export interface IngestIncidentResult {
  success: boolean;
  isNew: boolean;
  ticketId: string;
  ticketNumber: number;
  code: string;
  occurrenceCount: number;
  occurrenceId: string;
  eventType: IncidentEventType;
  type?: TicketType;
  status: TicketStatus;
  resolved: boolean;
  slaDueAt: Date;
}

export class InvalidEventTypeError extends Error {
  constructor(value: string) {
    super(
      `eventType inválido: "${value}". Valores permitidos: INCIDENT, HEALTHCHECK, PREVENTIVE_ROUTINE.`
    );
    this.name = "InvalidEventTypeError";
  }
}

export function parseEventType(eventType?: string): IncidentEventType {
  if (!eventType || !eventType.trim()) {
    return IncidentEventType.INCIDENT;
  }
  const upper = eventType.toUpperCase().trim();
  if (upper in IncidentEventType) {
    return upper as IncidentEventType;
  }
  throw new InvalidEventTypeError(eventType);
}

function parseOrigin(origin?: string, fallback: IncidentOrigin = IncidentOrigin.OUTROS): IncidentOrigin {
  if (!origin) return fallback;
  const upper = origin.toUpperCase().trim();
  if (upper in IncidentOrigin) {
    return upper as IncidentOrigin;
  }
  return fallback;
}

function buildCombinedPayload(input: IngestIncidentInput): unknown {
  const hasMetadata = input.metadata !== undefined && input.metadata !== null;
  const hasContextFlags = Boolean(input.environment || input.severity);

  if (!hasMetadata && !hasContextFlags) {
    return input.payload;
  }

  const base: Record<string, unknown> = {};
  if (input.payload && typeof input.payload === "object" && !Array.isArray(input.payload)) {
    Object.assign(base, input.payload);
  } else if (input.payload !== undefined && input.payload !== null && input.payload !== "") {
    base.rawPayload = input.payload;
  }

  if (input.environment) base.environment = input.environment;
  if (input.severity) base.severity = input.severity;
  if (hasMetadata) {
    if (typeof input.metadata === "object" && !Array.isArray(input.metadata)) {
      base.metadata = input.metadata;
    } else {
      base.metadata = { value: input.metadata };
    }
  }

  return base;
}

export async function ingestIncidentService(
  input: IngestIncidentInput
): Promise<IngestIncidentResult> {
  const eventTypeEnum = parseEventType(input.eventType);
  const isPreventive =
    eventTypeEnum === IncidentEventType.HEALTHCHECK ||
    eventTypeEnum === IncidentEventType.PREVENTIVE_ROUTINE;

  const title = input.title?.trim();
  const rawScreenName = input.screenName?.trim();
  const rawDescription = input.description?.trim();

  if (!isPreventive) {
    if (!title || !rawScreenName || !rawDescription) {
      throw new Error("Título, nome da tela/módulo e descrição são obrigatórios.");
    }
  } else if (!title) {
    throw new Error("Título é obrigatório para eventos preventivos.");
  }

  const screenName =
    rawScreenName ||
    (eventTypeEnum === IncidentEventType.HEALTHCHECK
      ? "Monitoramento Preventivo"
      : "Rotina Preventiva");

  const combinedPayload = buildCombinedPayload(input);
  const sanitizedPayloadStr = sanitizePayload(combinedPayload);
  const sanitizedHeadersStr = sanitizePayload(input.headers);

  const description =
    rawDescription ||
    (sanitizedPayloadStr
      ? `${title}\n\nTelemetria:\n${sanitizedPayloadStr}`
      : title);

  const defaultOrigin =
    eventTypeEnum === IncidentEventType.HEALTHCHECK
      ? IncidentOrigin.INFRA
      : eventTypeEnum === IncidentEventType.PREVENTIVE_ROUTINE
      ? IncidentOrigin.EVENT
      : IncidentOrigin.OUTROS;

  const originEnum = parseOrigin(input.origin, defaultOrigin);
  const eventDate = input.occurredAt ? new Date(input.occurredAt) : new Date();

  const healthMetrics = extractHealthMetrics(combinedPayload, {
    fallbackHealthy: isPreventive,
  });

  const occurrenceIsHealthy = isPreventive
    ? healthMetrics.isHealthy
    : isHealthFailureIncident({ fingerprint: input.fingerprint, screenName, title })
    ? false
    : null;

  const fingerprint = resolveIncidentFingerprint({
    explicitFingerprint: input.fingerprint,
    userId: input.userId,
    origin: originEnum,
    screenName,
    title,
    errorLog: input.errorLog,
  });

  // Preventive events group into existing daily/fingerprint record even when FECHADO;
  // corrective incidents only group into active ABERTO/PENDENTE tickets.
  const existingTicket = await prisma.ticket.findFirst({
    where: isPreventive
      ? {
          userId: input.userId,
          fingerprint,
          eventType: eventTypeEnum,
          deletedAt: null,
        }
      : {
          userId: input.userId,
          fingerprint,
          status: { in: [TicketStatus.ABERTO, TicketStatus.PENDENTE] },
          deletedAt: null,
        },
    select: {
      id: true,
      ticketNumber: true,
      status: true,
      eventType: true,
      slaDueAt: true,
      occurrenceCount: true,
      createdAt: true,
    },
  });

  if (existingTicket) {
    const occurrence = await prisma.ticketOccurrence.create({
      data: {
        ticketId: existingTicket.id,
        origin: originEnum,
        occurredAt: eventDate,
        sourceUrl: input.sourceUrl || null,
        targetUrl: input.targetUrl || null,
        stackTrace: input.errorLog || null,
        payload: sanitizedPayloadStr,
        headers: sanitizedHeadersStr,
        isHealthy: occurrenceIsHealthy,
        responseTimeMs: healthMetrics.responseTimeMs,
      },
      select: { id: true },
    });

    const updated = await prisma.ticket.update({
      where: { id: existingTicket.id },
      data: {
        occurrenceCount: { increment: 1 },
        lastOccurrenceAt: eventDate,
      },
      select: { occurrenceCount: true },
    });

    const resolvedEventType = existingTicket.eventType ?? eventTypeEnum;
    return {
      success: true,
      isNew: false,
      ticketId: existingTicket.id,
      ticketNumber: existingTicket.ticketNumber,
      code: formatTicketCode(existingTicket),
      occurrenceCount: updated.occurrenceCount,
      occurrenceId: occurrence.id,
      eventType: resolvedEventType,
      status: existingTicket.status,
      resolved: existingTicket.status === TicketStatus.FECHADO,
      slaDueAt: existingTicket.slaDueAt,
    };
  }

  // Preventive records are persisted already resolved without triggering corrective 6h SLA alerts.
  const slaDueAt = isPreventive
    ? eventDate
    : new Date(Date.now() + 6 * 60 * 60 * 1000);

  const initialStatus = isPreventive ? TicketStatus.FECHADO : TicketStatus.ABERTO;

  const ticketType = isPreventive
    ? TicketType.TECHNICAL_CONSULTATION
    : input.type === "FEATURE" || input.type === TicketType.FEATURE
    ? TicketType.FEATURE
    : TicketType.BUG;

  const newTicket = await prisma.ticket.create({
    data: {
      title,
      description,
      screenName,
      type: ticketType,
      eventType: eventTypeEnum,
      origin: originEnum,
      status: initialStatus,
      fingerprint,
      occurrenceCount: 1,
      lastOccurrenceAt: eventDate,
      sourceUrl: input.sourceUrl || null,
      targetUrl: input.targetUrl || null,
      slaDueAt,
      userId: input.userId,
      occurrences: {
        create: {
          origin: originEnum,
          occurredAt: eventDate,
          sourceUrl: input.sourceUrl || null,
          targetUrl: input.targetUrl || null,
          stackTrace: input.errorLog || null,
          payload: sanitizedPayloadStr,
          headers: sanitizedHeadersStr,
          isHealthy: occurrenceIsHealthy,
          responseTimeMs: healthMetrics.responseTimeMs,
        },
      },
    },
    select: {
      id: true,
      ticketNumber: true,
      status: true,
      eventType: true,
      slaDueAt: true,
      occurrenceCount: true,
      createdAt: true,
      occurrences: {
        select: { id: true },
        take: 1,
      },
    },
  });

  const createdEventType = newTicket.eventType ?? eventTypeEnum;
  return {
    success: true,
    isNew: true,
    ticketId: newTicket.id,
    ticketNumber: newTicket.ticketNumber,
    code: formatTicketCode(newTicket),
    occurrenceCount: 1,
    occurrenceId: newTicket.occurrences[0]?.id || "",
    eventType: createdEventType,
    status: newTicket.status,
    resolved: newTicket.status === TicketStatus.FECHADO,
    slaDueAt: newTicket.slaDueAt,
  };
}
