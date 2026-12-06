export interface StructuredHealthMetrics {
  responseTimeMs: number | null;
  databaseStatus: string | null;
  storageWritable: boolean | null;
  diskUsagePercent: number | null;
  lastBackupAt: string | null;
  environment: string | null;
  severity: string | null;
  isHealthy: boolean;
}

export interface UptimeCalculationItem {
  isHealthy?: boolean | null;
  responseTimeMs?: number | null;
  payload?: string | null;
  isHealthFailure?: boolean;
}

export interface UptimeSummary {
  totalHealthchecks: number;
  successfulHealthchecks: number;
  failedHealthchecks: number;
  uptimePercentage: number | null;
  avgResponseTimeMs: number | null;
  hasTelemetry: boolean;
}

function parsePayloadObject(rawPayload: unknown): Record<string, unknown> | null {
  if (!rawPayload) return null;
  if (typeof rawPayload === "string") {
    try {
      const parsed = JSON.parse(rawPayload);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  if (typeof rawPayload === "object" && !Array.isArray(rawPayload)) {
    return rawPayload as Record<string, unknown>;
  }
  return null;
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const num = Number(val);
    if (Number.isFinite(num)) return num;
  }
  return null;
}

function isErrorStatusText(val: string | null): boolean {
  if (!val) return false;
  const lower = val.trim().toLowerCase();
  return (
    lower.startsWith("error") ||
    lower.startsWith("erro") ||
    lower === "down" ||
    lower === "fail" ||
    lower === "failed" ||
    lower === "unhealthy"
  );
}

/**
 * Extracts normalized infrastructure and application health metrics from
 * `metadata` or `payload` JSON.
 */
export function extractHealthMetrics(
  rawPayload: unknown,
  options?: { fallbackHealthy?: boolean }
): StructuredHealthMetrics {
  const obj = parsePayloadObject(rawPayload);
  const fallbackHealthy = options?.fallbackHealthy ?? true;

  if (!obj) {
    return {
      responseTimeMs: null,
      databaseStatus: null,
      storageWritable: null,
      diskUsagePercent: null,
      lastBackupAt: null,
      environment: null,
      severity: null,
      isHealthy: fallbackHealthy,
    };
  }

  const nestedMeta = parsePayloadObject(obj.metadata);
  const src = nestedMeta ? { ...obj, ...nestedMeta } : obj;

  const responseTimeRaw = toFiniteNumber(src.responseTimeMs ?? src.latencyMs);
  const responseTimeMs =
    responseTimeRaw !== null && responseTimeRaw >= 0
      ? Math.round(responseTimeRaw)
      : null;

  const rawDb = src.databaseStatus ?? src.database;
  const databaseStatus =
    typeof rawDb === "string" && rawDb.trim() !== "" ? rawDb.trim() : null;

  let storageWritable: boolean | null = null;
  if (typeof src.storageWritable === "boolean") {
    storageWritable = src.storageWritable;
  } else if (typeof src.storage === "string") {
    storageWritable = !isErrorStatusText(src.storage);
  } else if (typeof src.storage === "boolean") {
    storageWritable = src.storage;
  }

  const diskUsageRaw = toFiniteNumber(src.diskUsagePercent);
  const diskUsagePercent =
    diskUsageRaw !== null && diskUsageRaw >= 0 && diskUsageRaw <= 100
      ? Number(diskUsageRaw.toFixed(1))
      : null;

  const lastBackupAt =
    typeof src.lastBackupAt === "string" && src.lastBackupAt.trim() !== ""
      ? src.lastBackupAt.trim()
      : null;

  const environment =
    typeof src.environment === "string" && src.environment.trim() !== ""
      ? src.environment.trim()
      : null;

  const severity =
    typeof src.severity === "string" && src.severity.trim() !== ""
      ? src.severity.trim().toUpperCase()
      : null;

  const explicitHealthy =
    typeof src.isHealthy === "boolean"
      ? src.isHealthy
      : typeof src.healthy === "boolean"
      ? src.healthy
      : null;

  const isHealthy =
    explicitHealthy !== null
      ? explicitHealthy
      : !isErrorStatusText(databaseStatus) &&
        storageWritable !== false &&
        !isErrorStatusText(typeof src.storage === "string" ? src.storage : null) &&
        fallbackHealthy;

  return {
    responseTimeMs,
    databaseStatus,
    storageWritable,
    diskUsagePercent,
    lastBackupAt,
    environment,
    severity,
    isHealthy,
  };
}

/**
 * Determines whether a corrective INCIDENT ticket originated from an automated
 * health check failure so it counts toward downtime in uptime calculations.
 */
export function isHealthFailureIncident(ticket: {
  fingerprint?: string | null;
  screenName?: string | null;
  title?: string | null;
}): boolean {
  const fp = (ticket.fingerprint || "").toLowerCase();
  const screen = (ticket.screenName || "").toLowerCase();
  const title = (ticket.title || "").toLowerCase();
  return (
    fp.includes("-health-") ||
    fp.startsWith("health-") ||
    screen === "monitoramento preventivo" ||
    title.startsWith("alerta de saúde")
  );
}

/**
 * Calculates uptime percentage and latency metrics for a period.
 */
export function calculateUptimeSummary(
  items: UptimeCalculationItem[]
): UptimeSummary {
  const totalHealthchecks = items.length;
  if (totalHealthchecks === 0) {
    return {
      totalHealthchecks: 0,
      successfulHealthchecks: 0,
      failedHealthchecks: 0,
      uptimePercentage: null,
      avgResponseTimeMs: null,
      hasTelemetry: false,
    };
  }

  let successfulHealthchecks = 0;
  let failedHealthchecks = 0;
  let latencySum = 0;
  let latencyCount = 0;

  for (const item of items) {
    const metrics = extractHealthMetrics(item.payload, {
      fallbackHealthy: !item.isHealthFailure,
    });
    const itemHealthy =
      item.isHealthFailure === true
        ? false
        : typeof item.isHealthy === "boolean"
        ? item.isHealthy
        : metrics.isHealthy;

    if (itemHealthy) {
      successfulHealthchecks++;
    } else {
      failedHealthchecks++;
    }

    const latency =
      typeof item.responseTimeMs === "number" && Number.isFinite(item.responseTimeMs)
        ? item.responseTimeMs
        : metrics.responseTimeMs;

    if (latency !== null && latency >= 0) {
      latencySum += latency;
      latencyCount++;
    }
  }

  const uptimePercentage = Number(
    ((successfulHealthchecks / totalHealthchecks) * 100).toFixed(2)
  );
  const avgResponseTimeMs =
    latencyCount > 0 ? Math.round(latencySum / latencyCount) : null;

  return {
    totalHealthchecks,
    successfulHealthchecks,
    failedHealthchecks,
    uptimePercentage,
    avgResponseTimeMs,
    hasTelemetry: true,
  };
}
