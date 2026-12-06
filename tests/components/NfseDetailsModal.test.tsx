import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NfseEnvironment, NfseStatus } from "@prisma/client";
import { cancelNfseAction, replaceNfseAction } from "@/lib/actions/nfse-actions";
import { NfseSummaryDTO } from "@/lib/services/nfse/types";
import { NfseDetailsModal } from "@/components/suporte/NfseDetailsModal";

vi.mock("@/lib/actions/nfse-actions", () => ({
  cancelNfseAction: vi.fn(),
  replaceNfseAction: vi.fn(),
}));

vi.mock("@/components/suporte/DanfseViewerModal", () => ({
  DanfseViewerModal: () => <div>DANFSE viewer</div>,
}));

describe("components/suporte/NfseDetailsModal", () => {
  const invoice: NfseSummaryDTO = {
    id: "invoice_1",
    receivableId: "receivable_1",
    userId: "client_1",
    clientName: "Gestor",
    companyName: "APOSCHESF",
    status: NfseStatus.AUTORIZADA,
    environment: NfseEnvironment.SIMULADOR,
    numeroNfse: "NF-123",
    chaveAcesso: "access-key",
    codigoVerificacao: "verify-code",
    dataEmissao: new Date("2026-12-01T10:00:00Z"),
    dataCompetencia: new Date("2026-12-01T00:00:00Z"),
    valorServicos: 500,
    valorIss: 25,
    aliquotaIss: 5,
    valorLiquido: 500,
    discriminacaoServico: "Suporte técnico",
    codigoServicoLc116: "01.07",
    tomadorCpfCnpj: "12345678000199",
    tomadorRazaoSocial: "APOSCHESF",
    motivoRejeicao: null,
    motivoCancelamento: null,
    createdAt: new Date("2026-12-01T10:00:00Z"),
  };
  const onClose = vi.fn();
  const onUpdated = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders invoice details and copies its access key", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(
      <NfseDetailsModal
        isOpen
        onClose={onClose}
        onUpdated={onUpdated}
        invoice={invoice}
      />
    );

    expect(screen.getByText("NFS-e Nº NF-123")).toBeInTheDocument();
    expect(screen.getByText("Suporte técnico")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copiar Chave" }));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("access-key");
    });
    expect(screen.getByText("Copiada!")).toBeInTheDocument();
  });

  it("shows cancellation errors and closes after a successful cancellation", async () => {
    vi.mocked(cancelNfseAction).mockResolvedValueOnce({
      success: false,
      error: "Cancelamento recusado",
    }).mockResolvedValueOnce({
      success: true,
      data: { success: true },
    });
    render(
      <NfseDetailsModal
        isOpen
        onClose={onClose}
        onUpdated={onUpdated}
        invoice={invoice}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Cancelar Nota" }));
    fireEvent.change(
      screen.getByPlaceholderText("Justificativa legal do cancelamento..."),
      { target: { value: "Nota emitida em duplicidade" } }
    );
    const cancelForm = screen.getByRole("button", { name: "Confirmar Cancelamento" }).closest("form")!;
    fireEvent.submit(cancelForm);

    expect(await screen.findByText("Cancelamento recusado")).toBeInTheDocument();
    fireEvent.submit(cancelForm);

    await waitFor(() => {
      expect(cancelNfseAction).toHaveBeenLastCalledWith({
        invoiceId: "invoice_1",
        motivo: "Nota emitida em duplicidade",
      });
      expect(onUpdated).toHaveBeenCalledOnce();
      expect(onClose).toHaveBeenCalledOnce();
    });
  });

  it("allows cancellation reasons to be abandoned and hides actions for canceled invoices", () => {
    const { rerender } = render(
      <NfseDetailsModal
        isOpen
        onClose={onClose}
        invoice={invoice}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancelar Nota" }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(
      screen.queryByPlaceholderText("Justificativa legal do cancelamento...")
    ).not.toBeInTheDocument();

    rerender(
      <NfseDetailsModal
        isOpen
        onClose={onClose}
        invoice={{
          ...invoice,
          status: NfseStatus.CANCELADA,
          motivoCancelamento: "Solicitação do cliente",
        }}
      />
    );
    expect(screen.getByText("Solicitação do cliente")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancelar Nota" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Substituir" })).not.toBeInTheDocument();
  });

  it("submits replacement reason and handles a failed replacement", async () => {
    vi.mocked(replaceNfseAction).mockResolvedValue({
      success: false,
      error: "Substituição indisponível",
    });
    render(
      <NfseDetailsModal
        isOpen
        onClose={onClose}
        invoice={invoice}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Substituir" }));
    fireEvent.change(
      screen.getByPlaceholderText("Motivo da substituição (ex: correção de valores ou retenções)..."),
      { target: { value: "Corrigir descrição" } }
    );
    fireEvent.submit(screen.getByRole("button", { name: "Gerar Substituta" }).closest("form")!);

    expect(await screen.findByText("Substituição indisponível")).toBeInTheDocument();
    expect(replaceNfseAction).toHaveBeenCalledWith({
      invoiceId: "invoice_1",
      motivo: "Corrigir descrição",
    });
    expect(onClose).not.toHaveBeenCalled();
  });
});
