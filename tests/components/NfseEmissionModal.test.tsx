import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NfseEnvironment, NfseStatus, type NfseConfig } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emitNfseAction, getNfseConfigAction } from "@/lib/actions/nfse-actions";
import { NfseSummaryDTO } from "@/lib/services/nfse/types";
import { NfseEmissionModal } from "@/components/suporte/NfseEmissionModal";

vi.mock("@/lib/actions/nfse-actions", () => ({
  emitNfseAction: vi.fn(),
  getNfseConfigAction: vi.fn(),
}));

vi.mock("@/components/suporte/NfseConfigModal", () => ({
  NfseConfigModal: () => null,
}));

describe("components/suporte/NfseEmissionModal", () => {
  const config: NfseConfig = {
    id: "config_1",
    environment: NfseEnvironment.PRODUCAO_RESTRITA,
    prestadorCnpj: "12345678000199",
    prestadorRazaoSocial: "LTI Sistemas",
    prestadorNomeFantasia: null,
    prestadorInscricaoMunicipal: "123",
    prestadorCodigoMunicipio: "2611606",
    prestadorOptanteSimples: true,
    prestadorRegimeEspecial: null,
    prestadorAliquotaIss: 2,
    codigoServicoLc116: "01.07",
    codigoTributacaoMunicipal: null,
    cnae: "6202000",
    certificateBase64: null,
    certificatePassword: null,
    certificateExpiresAt: null,
    apiRestUrl: null,
    isConfigured: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  };
  const invoice: NfseSummaryDTO = {
    id: "invoice_1",
    receivableId: "receivable_1",
    userId: "client_1",
    clientName: "Gestor",
    companyName: "APOSCHESF",
    status: NfseStatus.AUTORIZADA,
    environment: NfseEnvironment.PRODUCAO_RESTRITA,
    numeroNfse: "NF-123",
    chaveAcesso: "access-key",
    codigoVerificacao: "verify-code",
    dataEmissao: new Date("2026-12-01T10:00:00Z"),
    dataCompetencia: new Date("2026-12-01T00:00:00Z"),
    valorServicos: 500,
    valorIss: 10,
    aliquotaIss: 2,
    valorLiquido: 500,
    discriminacaoServico: "Suporte técnico",
    codigoServicoLc116: "01.07",
    tomadorCpfCnpj: "12345678000199",
    tomadorRazaoSocial: "APOSCHESF",
    motivoRejeicao: null,
    motivoCancelamento: null,
    createdAt: new Date("2026-12-01T10:00:00Z"),
  };
  const receivable = {
    id: "receivable_1",
    description: "Suporte mensal",
    competence: "12/2026",
    amount: 500,
    contractTitle: "Contrato de suporte",
    user: {
      name: "Gestor",
      company: "APOSCHESF",
      email: "gestor@example.com",
      contractNumber: "12345678000199",
    },
  };
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  function renderModal() {
    return render(
      <NfseEmissionModal
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        receivable={receivable}
        clientName="Gestor"
        clientCompany="APOSCHESF"
      />
    );
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getNfseConfigAction).mockResolvedValue({
      success: true,
      data: config,
    });
  });

  it("loads fiscal defaults, previews taxes, and submits customer data", async () => {
    vi.mocked(emitNfseAction).mockResolvedValue({
      success: false,
      error: "Emissão recusada",
    });
    renderModal();

    expect(await screen.findByText("PRODUCAO_RESTRITA")).toBeInTheDocument();
    expect(screen.getByText("Valor do ISS (2%)")).toBeInTheDocument();
    expect(screen.getByDisplayValue("12345678000199")).toBeInTheDocument();

    fireEvent.change(
      screen.getByPlaceholderText("Inscrição Municipal"),
      { target: { value: "987654" } }
    );
    fireEvent.submit(
      screen.getByRole("button", { name: "Transmitir e Emitir NFS-e" }).closest("form")!
    );

    expect(await screen.findByText("Emissão recusada")).toBeInTheDocument();
    expect(emitNfseAction).toHaveBeenCalledWith({
      receivableId: "receivable_1",
      customDiscriminacao: expect.stringContaining("Competência 12/2026"),
      customAliquota: 2,
      issRetido: false,
      customLc116: "01.07",
      tomadorCpfCnpj: "12345678000199",
      tomadorRazaoSocial: "APOSCHESF",
      tomadorEmail: "gestor@example.com",
      tomadorInscricaoMunicipal: "987654",
    });
  });

  it("shows successful invoice details and notifies the caller", async () => {
    vi.mocked(emitNfseAction).mockResolvedValue({
      success: true,
      data: invoice,
    });
    renderModal();

    fireEvent.submit(
      screen.getByRole("button", { name: "Transmitir e Emitir NFS-e" }).closest("form")!
    );

    expect(await screen.findByText("NFS-e Emitida com Sucesso!")).toBeInTheDocument();
    expect(screen.getByText("NF-123")).toBeInTheDocument();
    expect(screen.getByText("access-key")).toBeInTheDocument();
    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(invoice));

    fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("displays thrown emission errors and does not report success", async () => {
    vi.mocked(emitNfseAction).mockRejectedValue(new Error("Falha de conexão"));
    renderModal();

    fireEvent.submit(
      screen.getByRole("button", { name: "Transmitir e Emitir NFS-e" }).closest("form")!
    );

    expect(await screen.findByText("Falha de conexão")).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
