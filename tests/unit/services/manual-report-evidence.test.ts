import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  readClientPeriodEvidence,
  resolveClientPeriodEvidencePath,
} from "@/lib/services/manual-report-evidence";

describe("lib/services/manual-report-evidence", () => {
  let temporaryRoot: string | null = null;

  afterEach(async () => {
    if (temporaryRoot) {
      await rm(temporaryRoot, { recursive: true, force: true });
      temporaryRoot = null;
    }
  });

  it("maps an ISO date range to the exact client period evidence file", () => {
    expect(
      resolveClientPeriodEvidencePath(
        "C:\\reports",
        "cmublmxya0000l304tk1qfwsi",
        "2026-11-11",
        "2026-12-10"
      )
    ).toBe(
      path.join(
        "C:\\reports",
        "CLIENTES",
        "cmublmxya0000l304tk1qfwsi",
        "PERIODO_11112026_10122026",
        "coleta_dados.MD"
      )
    );
  });

  it("rejects unsafe client IDs and invalid or reversed dates", () => {
    expect(() =>
      resolveClientPeriodEvidencePath("C:\\reports", "..\\secrets", "2026-11-11", "2026-12-10")
    ).toThrow("Identificador de cliente inválido");
    expect(() =>
      resolveClientPeriodEvidencePath("C:\\reports", "client_1", "2026-02-30", "2026-03-01")
    ).toThrow("data inválida");
    expect(() =>
      resolveClientPeriodEvidencePath("C:\\reports", "client_1", "2026-12-10", "2026-11-11")
    ).toThrow("posterior à inicial");
  });

  it("reads only the matching period's evidence and reports a missing file", async () => {
    temporaryRoot = await mkdtemp(path.join(os.tmpdir(), "monthly-report-evidence-"));
    const evidenceDirectory = path.join(
      temporaryRoot,
      "CLIENTES",
      "client_1",
      "PERIODO_11112026_10122026"
    );
    await mkdir(evidenceDirectory, { recursive: true });
    await writeFile(
      path.join(evidenceDirectory, "coleta_dados.MD"),
      "Certificado AutoSSL válido no período.",
      "utf8"
    );

    await expect(
      readClientPeriodEvidence(
        "client_1",
        "2026-11-11",
        "2026-12-10",
        temporaryRoot
      )
    ).resolves.toBe("Certificado AutoSSL válido no período.");

    await expect(
      readClientPeriodEvidence(
        "client_1",
        "2026-12-11",
        "2027-01-10",
        temporaryRoot
      )
    ).rejects.toThrow("Não foi encontrado coleta_dados.MD");
  });
});
