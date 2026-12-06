import { describe, it, expect } from "vitest";
import {
  extractHealthMetrics,
  isHealthFailureIncident,
  calculateUptimeSummary,
} from "@/lib/utils/uptime";

describe("lib/utils/uptime", () => {
  describe("extractHealthMetrics", () => {
    it("should return safe defaults for empty or invalid payloads", () => {
      expect(extractHealthMetrics(null)).toEqual({
        responseTimeMs: null,
        databaseStatus: null,
        storageWritable: null,
        diskUsagePercent: null,
        lastBackupAt: null,
        environment: null,
        severity: null,
        isHealthy: true,
      });

      expect(extractHealthMetrics("not-json", { fallbackHealthy: false }).isHealthy).toBe(false);
    });

    it("should parse structured metrics from Laravel-style metadata JSON", () => {
      const metrics = extractHealthMetrics(
        JSON.stringify({
          environment: "production",
          severity: "low",
          metadata: {
            responseTimeMs: 42,
            database: "ok",
            storage: "ok",
            diskUsagePercent: 34.56,
            lastBackupAt: "2026-12-05T03:00:00Z",
          },
        })
      );

      expect(metrics).toEqual({
        responseTimeMs: 42,
        databaseStatus: "ok",
        storageWritable: true,
        diskUsagePercent: 34.6,
        lastBackupAt: "2026-12-05T03:00:00Z",
        environment: "production",
        severity: "LOW",
        isHealthy: true,
      });
    });

    it("should detect unhealthy state when database or storage indicates error", () => {
      const dbDown = extractHealthMetrics({
        responseTimeMs: "150",
        databaseStatus: "error: SQLSTATE[HY000]",
        storageWritable: true,
      });
      expect(dbDown.isHealthy).toBe(false);
      expect(dbDown.responseTimeMs).toBe(150);

      const storageFail = extractHealthMetrics({
        database: "ok",
        storage: "error: permission denied",
      });
      expect(storageFail.storageWritable).toBe(false);
      expect(storageFail.isHealthy).toBe(false);

      const explicitFlag = extractHealthMetrics({
        database: "ok",
        storageWritable: true,
        healthy: false,
      });
      expect(explicitFlag.isHealthy).toBe(false);
    });
  });

  describe("isHealthFailureIncident", () => {
    it("should identify health failure incidents by fingerprint, screenName or title", () => {
      expect(isHealthFailureIncident({ fingerprint: "aposchesf-health-2026-12-05" })).toBe(true);
      expect(isHealthFailureIncident({ screenName: "Monitoramento Preventivo" })).toBe(true);
      expect(isHealthFailureIncident({ title: "Alerta de Saúde: Falha detectada" })).toBe(true);
      expect(isHealthFailureIncident({ fingerprint: "abc", screenName: "Login", title: "Erro 500" })).toBe(false);
    });
  });

  describe("calculateUptimeSummary", () => {
    it("should handle empty telemetry array", () => {
      expect(calculateUptimeSummary([])).toEqual({
        totalHealthchecks: 0,
        successfulHealthchecks: 0,
        failedHealthchecks: 0,
        uptimePercentage: null,
        avgResponseTimeMs: null,
        hasTelemetry: false,
      });
    });

    it("should compute uptime percentage and average response time accurately", () => {
      const healthyItems = Array.from({ length: 119 }, () => ({
        isHealthy: true,
        responseTimeMs: 50,
      }));
      const items = [
        ...healthyItems,
        {
          isHealthy: false,
          isHealthFailure: true,
          responseTimeMs: 170,
        },
      ];

      const summary = calculateUptimeSummary(items);
      expect(summary.totalHealthchecks).toBe(120);
      expect(summary.successfulHealthchecks).toBe(119);
      expect(summary.failedHealthchecks).toBe(1);
      expect(summary.uptimePercentage).toBe(99.17);
      expect(summary.avgResponseTimeMs).toBe(51);
      expect(summary.hasTelemetry).toBe(true);
    });
  });
});
