import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getNfseConfigAction, saveNfseConfigAction } from "@/lib/actions/nfse-actions";
import { NfseConfigModal } from "@/components/suporte/NfseConfigModal";

vi.mock("@/lib/actions/nfse-actions", () => ({
  getNfseConfigAction: vi.fn(),
  saveNfseConfigAction: vi.fn(),
}));

describe("components/suporte/NfseConfigModal", () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getNfseConfigAction).mockResolvedValue({
      success: false,
      error: "Configuração não encontrada",
    });
  });

  it("loads defaults and saves non-MEI fiscal settings", async () => {
    vi.mocked(saveNfseConfigAction).mockResolvedValue({ success: true });
    render(<NfseConfigModal isOpen onClose={onClose} onSuccess={onSuccess} />);

    expect(await screen.findByRole("button", { name: "Salvar Dados Fiscais" })).toBeInTheDocument();
    expect(screen.getByText(/MEI: Isento de ISS por nota/)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Simples Nacional / ME (2% a 5%)"));
    fireEvent.change(screen.getByPlaceholderText("00.000.000/0001-00"), {
      target: { value: "12345678000199" },
    });
    fireEvent.change(screen.getByPlaceholderText("Nome Completo ou Razão Social MEI"), {
      target: { value: "LTI Sistemas" },
    });
    fireEvent.change(screen.getByPlaceholderText("Ex: 123456"), {
      target: { value: "987654" },
    });
    fireEvent.change(screen.getAllByRole("combobox")[0], {
      target: { value: "PRODUCAO_RESTRITA" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Salvar Dados Fiscais" }).closest("form")!
    );

    expect(await screen.findByText("Dados fiscais do prestador salvos com sucesso!")).toBeInTheDocument();
    expect(saveNfseConfigAction).toHaveBeenCalledWith({
      environment: "PRODUCAO_RESTRITA",
      prestadorCnpj: "12345678000199",
      prestadorRazaoSocial: "LTI Sistemas",
      prestadorNomeFantasia: "",
      prestadorInscricaoMunicipal: "987654",
      prestadorCodigoMunicipio: "2611606",
      prestadorOptanteSimples: true,
      prestadorAliquotaIss: 2,
      codigoServicoLc116: "01.07",
      cnae: "6202000",
    });
    expect(onSuccess).toHaveBeenCalledOnce();
  });

  it("reports load and save failures", async () => {
    vi.mocked(getNfseConfigAction).mockRejectedValueOnce(new Error("Falha ao consultar"));
    render(<NfseConfigModal isOpen onClose={onClose} />);
    expect(await screen.findByText("Falha ao consultar")).toBeInTheDocument();

    vi.mocked(saveNfseConfigAction).mockResolvedValueOnce({
      success: false,
      error: "Dados fiscais inválidos",
    });
    expect(await screen.findByRole("button", { name: "Salvar Dados Fiscais" })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("00.000.000/0001-00"), {
      target: { value: "12345678000199" },
    });
    fireEvent.change(screen.getByPlaceholderText("Nome Completo ou Razão Social MEI"), {
      target: { value: "LTI Sistemas" },
    });
    fireEvent.change(screen.getByPlaceholderText("Ex: 123456"), {
      target: { value: "987654" },
    });
    fireEvent.submit(
      screen.getByRole("button", { name: "Salvar Dados Fiscais" }).closest("form")!
    );

    expect(await screen.findByText("Dados fiscais inválidos")).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
