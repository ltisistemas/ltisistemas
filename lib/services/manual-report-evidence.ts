import { readFile, stat } from "node:fs/promises";
import path from "node:path";

const MAX_EVIDENCE_BYTES = 40_000;

function formatPeriodDate(value: string): { date: Date; folderPart: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    throw new Error("As datas do período devem usar o formato AAAA-MM-DD.");
  }

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("O período informado contém uma data inválida.");
  }

  return {
    date,
    folderPart: `${dayText}${monthText}${yearText}`,
  };
}

export function resolveClientPeriodEvidencePath(
  rootDirectory: string,
  clientId: string,
  startDate: string,
  endDate: string
): string {
  if (!/^[a-zA-Z0-9_-]+$/.test(clientId)) {
    throw new Error("Identificador de cliente inválido.");
  }

  const start = formatPeriodDate(startDate);
  const end = formatPeriodDate(endDate);
  if (end.date < start.date) {
    throw new Error("A data final do período deve ser igual ou posterior à inicial.");
  }

  const periodFolder = `PERIODO_${start.folderPart}_${end.folderPart}`;
  const root = path.resolve(rootDirectory);
  const evidencePath = path.resolve(
    root,
    "CLIENTES",
    clientId,
    periodFolder,
    "coleta_dados.MD"
  );
  const relativePath = path.relative(root, evidencePath);

  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    throw new Error("O caminho das evidências está fora da pasta permitida.");
  }

  return evidencePath;
}

export async function readClientPeriodEvidence(
  clientId: string,
  startDate: string,
  endDate: string,
  rootDirectory = process.cwd()
): Promise<string> {
  const evidencePath = resolveClientPeriodEvidencePath(
    rootDirectory,
    clientId,
    startDate,
    endDate
  );

  let fileStats;
  try {
    fileStats = await stat(evidencePath);
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "ENOENT"
    ) {
      throw new Error(
        `Não foi encontrado coleta_dados.MD para o cliente e período selecionados (${path.basename(path.dirname(evidencePath))}).`
      );
    }
    throw error;
  }

  if (!fileStats.isFile()) {
    throw new Error("O arquivo coleta_dados.MD do período não é um arquivo válido.");
  }
  if (fileStats.size > MAX_EVIDENCE_BYTES) {
    throw new Error("O arquivo coleta_dados.MD excede o limite de 40 KB para análise.");
  }

  const evidence = await readFile(evidencePath, "utf8");
  if (!evidence.trim()) {
    throw new Error("O arquivo coleta_dados.MD do período está vazio.");
  }

  return evidence;
}
