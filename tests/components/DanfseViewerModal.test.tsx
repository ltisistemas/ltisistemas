import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDanfseDataAction } from "@/lib/actions/nfse-actions";
import { renderDanfseHtml, DanfseRenderData } from "@/lib/services/nfse/danfse-generator";
import { DanfseViewerModal } from "@/components/suporte/DanfseViewerModal";

vi.mock("@/lib/actions/nfse-actions", () => ({
  getDanfseDataAction: vi.fn(),
}));

vi.mock("@/lib/services/nfse/danfse-generator", () => ({
  renderDanfseHtml: vi.fn(),
}));

describe("components/suporte/DanfseViewerModal", () => {
  const invoiceData: DanfseRenderData = {
    numeroNfse: "NF-123",
    chaveAcesso: "access-key",
    codigoVerificacao: "verify-code",
    dataEmissao: "2026-12-01",
    dataCompetencia: "2026-12-01",
    status: "AUTORIZADA",
    prestador: {
      razaoSocial: "LTI Sistemas",
      cnpj: "12345678000199",
      inscricaoMunicipal: "123",
      codigoMunicipio: "3550308",
    },
    tomador: {
      razaoSocial: "APOSCHESF",
      cpfCnpj: "12345678000199",
    },
    servico: {
      codigoLc116: "1.01",
      discriminacao: "Serviço de suporte",
    },
    valores: {
      valorServicos: 500,
      aliquotaIss: 0.05,
      valorIss: 25,
      issRetido: false,
      valorLiquido: 500,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not fetch data while closed", () => {
    const { container } = render(
      <DanfseViewerModal isOpen={false} onClose={vi.fn()} invoiceId="invoice_1" />
    );

    expect(container).toBeEmptyDOMElement();
    expect(getDanfseDataAction).not.toHaveBeenCalled();
  });

  it("renders a DANFSE preview and opens the XML download", async () => {
    vi.mocked(getDanfseDataAction).mockResolvedValue({
      success: true,
      data: invoiceData,
    });
    vi.mocked(renderDanfseHtml).mockReturnValue("<html>invoice</html>");
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    render(
      <DanfseViewerModal isOpen onClose={vi.fn()} invoiceId="invoice_1" />
    );

    expect(await screen.findByTitle("DANFSE Preview")).toHaveAttribute(
      "srcdoc",
      "<html>invoice</html>"
    );
    expect(screen.getByText(/Nº NF-123/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Baixar XML" }));

    expect(openSpy).toHaveBeenCalledWith(
      "/api/nfse/danfse/invoice_1?format=xml",
      "_blank"
    );
  });

  it("shows action errors and disables printing when data cannot be loaded", async () => {
    vi.mocked(getDanfseDataAction).mockResolvedValue({
      success: false,
      error: "DANFSE indisponível",
    });
    render(
      <DanfseViewerModal isOpen onClose={vi.fn()} invoiceId="invoice_1" />
    );

    expect(await screen.findByText("DANFSE indisponível")).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Imprimir / PDF" })
      ).toBeDisabled();
    });
  });
});
