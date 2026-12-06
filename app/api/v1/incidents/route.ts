import { NextResponse } from "next/server";
import { authenticateApiRequest } from "@/lib/auth/api-auth-middleware";
import {
  ingestIncidentService,
  InvalidEventTypeError,
  parseEventType,
} from "@/lib/services/incident-ingestion";
import { IncidentEventType } from "@prisma/client";

export async function POST(request: Request) {
  try {
    const session = await authenticateApiRequest(request);
    if (!session) {
      return NextResponse.json(
        {
          error:
            "Não autorizado. Por favor forneça o cabeçalho 'x-api-key' ou 'Authorization: Bearer <token>'.",
        },
        { status: 401 }
      );
    }

    let body: any;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Corpo da requisição inválido. JSON esperado." },
        { status: 400 }
      );
    }

    const {
      title,
      screenName,
      description,
      eventType,
      origin,
      severity,
      environment,
      fingerprint,
      sourceUrl,
      targetUrl,
      occurredAt,
      errorLog,
      payload,
      metadata,
      headers,
    } = body || {};

    let parsedEventType: IncidentEventType;
    try {
      parsedEventType = parseEventType(eventType);
    } catch (err) {
      if (err instanceof InvalidEventTypeError) {
        return NextResponse.json({ error: err.message }, { status: 400 });
      }
      throw err;
    }

    const isPreventive =
      parsedEventType === IncidentEventType.HEALTHCHECK ||
      parsedEventType === IncidentEventType.PREVENTIVE_ROUTINE;

    if (!isPreventive && (!title || !screenName || !description)) {
      return NextResponse.json(
        {
          error:
            "Campos obrigatórios ausentes: 'title', 'screenName' e 'description' são requeridos.",
        },
        { status: 400 }
      );
    }

    if (isPreventive && !title) {
      return NextResponse.json(
        {
          error:
            "Campo obrigatório ausente: 'title' é requerido para eventos preventivos.",
        },
        { status: 400 }
      );
    }

    const result = await ingestIncidentService({
      userId: session.userId,
      title,
      screenName,
      description,
      eventType: parsedEventType,
      origin,
      severity,
      environment,
      fingerprint,
      sourceUrl,
      targetUrl,
      occurredAt,
      errorLog,
      payload,
      metadata,
      headers,
    });

    const successMessage = isPreventive
      ? result.isNew
        ? "Telemetria preventiva registrada com sucesso."
        : "Verificação preventiva associada ao registro do período com sucesso."
      : result.isNew
      ? "Incidente registrado com sucesso."
      : "Ocorrência associada ao incidente existente com sucesso.";

    return NextResponse.json(
      {
        success: true,
        isNew: result.isNew,
        ticketId: result.ticketId,
        ticketNumber: result.ticketNumber,
        code: result.code,
        occurrenceCount: result.occurrenceCount,
        occurrenceId: result.occurrenceId,
        eventType: result.eventType,
        status: result.status,
        resolved: result.resolved,
        slaDueAt: result.slaDueAt,
        message: successMessage,
      },
      { status: result.isNew ? 201 : 200 }
    );
  } catch (error: any) {
    if (error instanceof InvalidEventTypeError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("API /api/v1/incidents error:", error);
    return NextResponse.json(
      { error: error.message || "Erro interno do servidor ao processar incidente." },
      { status: 500 }
    );
  }
}
