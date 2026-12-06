import { describe, expect, it, vi } from "vitest";
import { generateExecutiveCopy } from "@/lib/utils/report-copy";
import {
  generateGeminiReportCopySections,
  mergeGeminiReportCopy,
  type GeminiReportCopyFacts,
  type GeminiReportCopySections,
} from "@/lib/services/gemini-report-copy";

const facts: GeminiReportCopyFacts = {
  companyName: "APOSCHESF",
  contactName: "Gestão",
  formattedRange: "11/11/2026 até 10/12/2026",
  includeSla: true,
  metrics: {
    totalTickets: 0,
    closedTickets: 0,
    openTickets: 0,
    pendingTickets: 0,
    resolutionRate: 100,
    slaComplianceRate: 100,
    totalOccurrences: 0,
    avgOccurrencesPerTicket: 1,
  },
  originBreakdown: [],
  topScreens: [],
  preventive: {
    uptimePercentage: null,
    hasTelemetry: false,
    totalHealthchecks: 0,
    successfulHealthchecks: 0,
    failedHealthchecks: 0,
    avgResponseTimeMs: null,
    preventiveRoutinesCount: 0,
    checklistItems: [],
  },
  manualEvidence: "Certificados AutoSSL reportados como válidos até fevereiro de 2027.",
};

const sections: GeminiReportCopySections = {
  executiveSummary: "A coleta do período registra as verificações e atividades informadas.",
  stabilityDiagnostic: "Não há verificações automáticas para apurar a disponibilidade.",
  telemetryInsights: "A coleta manual registra certificados válidos até fevereiro de 2027.",
  actionPlan: "Recomenda-se manter a revisão periódica dos certificados.",
  preventiveSustainment: "Evidências manuais do período foram consideradas na síntese.",
};

describe("lib/services/gemini-report-copy", () => {
  it("sends the report evidence to Gemini and parses the structured copy", async () => {
    const responseBody = {
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify(sections) }],
          },
        },
      ],
    };
    const request = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(responseBody), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(
      generateGeminiReportCopySections("test-api-key", facts, request)
    ).resolves.toEqual(sections);
    expect(request).toHaveBeenCalledOnce();

    const [url, options] = request.mock.calls[0];
    expect(url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent"
    );
    expect(options.headers).toMatchObject({
      "x-goog-api-key": "test-api-key",
    });
    expect(url).not.toContain("test-api-key");
    const body = JSON.parse(String(options.body));
    expect(body.contents[0].parts[0].text).toContain(facts.manualEvidence);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
  });

  it("surfaces API errors and rejects malformed model output", async () => {
    const failedRequest = vi.fn().mockResolvedValue(
      new Response("{}", { status: 503 })
    );
    const wait = vi.fn().mockResolvedValue(undefined);
    await expect(
      generateGeminiReportCopySections(
        "test-api-key",
        facts,
        failedRequest,
        wait
      )
    ).rejects.toThrow("temporariamente indisponível");
    expect(failedRequest).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledOnce();

    const malformedRequest = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{"executiveSummary":""}' }] } }],
        }),
        { status: 200 }
      )
    );
    await expect(
      generateGeminiReportCopySections("test-api-key", facts, malformedRequest)
    ).rejects.toThrow("campo inválido");
  });

  it("returns a clear message when the Gemini request times out", async () => {
    const timedOutRequest = vi.fn().mockRejectedValue(
      new DOMException("The operation was aborted due to timeout", "TimeoutError")
    );

    await expect(
      generateGeminiReportCopySections("test-api-key", facts, timedOutRequest)
    ).rejects.toThrow("O Gemini excedeu o tempo limite configurado");
    expect(timedOutRequest).toHaveBeenCalledOnce();
  });

  it("retries a transient 503 and succeeds when Gemini recovers", async () => {
    const responseBody = {
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify(sections) }],
          },
        },
      ],
    };
    const request = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(responseBody), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );
    const wait = vi.fn().mockResolvedValue(undefined);

    await expect(
      generateGeminiReportCopySections("test-api-key", facts, request, wait)
    ).resolves.toEqual(sections);
    expect(request).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledOnce();
  });

  it("uses Gemini narratives without changing fixed report indicators", () => {
    const baseCopy = generateExecutiveCopy({
      companyName: facts.companyName,
      contactName: facts.contactName,
      formattedRange: facts.formattedRange,
      ...facts.metrics,
      originBreakdown: [],
      topScreens: [],
      preventive: facts.preventive,
    });
    const merged = mergeGeminiReportCopy(baseCopy, sections);

    expect(merged.executiveSummary).toBe(sections.executiveSummary);
    expect(merged.fullFormattedText).toContain(sections.executiveSummary);
    expect(merged.fullFormattedText).toContain("- Total de Chamados Processados: 0");
    expect(merged.fullFormattedText).toContain("- Cumprimento de SLA Contratual: 100.0%");
    expect(merged.fullFormattedText).not.toContain(baseCopy.executiveSummary);
  });
});
