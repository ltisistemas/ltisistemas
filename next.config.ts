import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/suporte/relatorios": ["./CLIENTES/*/PERIODO_*/coleta_dados.MD"],
  },
};

export default nextConfig;
