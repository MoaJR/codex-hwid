import { buildSecurityHeaders } from "./src/modules/site/security-headers.mjs";

/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV !== "production";
const useWebpackDev = isDev && process.env.DEV_BUNDLER === "webpack";
const customDistDir = process.env.NEXT_DIST_DIR?.trim();

// HSTS apenas em deploy de produção da Vercel (nunca em localhost/preview).
const securityHeaders = buildSecurityHeaders({
  isDev,
  isProductionDeployment: process.env.VERCEL_ENV === "production",
});

const nextConfig = {
  ...(customDistDir ? { distDir: customDistDir } : {}),
  poweredByHeader: false,
  reactStrictMode: true,
  ...(isDev
    ? {
        allowedDevOrigins: ["localhost", "127.0.0.1", "::1", "[::1]"],
        // O selo flutuante do Next.js em desenvolvimento cobria o botão
        // "Sair da conta" da sidebar e o item "Início" da barra inferior mobile.
        devIndicators: false,
        experimental: {
          serverComponentsHmrCache: false,
        },
      }
    : {}),
  ...(useWebpackDev
    ? {
        webpack(config, { dev }) {
          if (dev) {
            const usePolling = process.env.DEV_WATCH_POLL === "1";
            config.watchOptions = {
              ...config.watchOptions,
              aggregateTimeout: 150,
              ...(usePolling ? { poll: 500 } : {}),
            };
          }
          return config;
        },
      }
    : {}),
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
  async redirects() {
    return [
      {
        source: "/conta",
        destination: "/painel/conta",
        permanent: true,
      },
      {
        source: "/admin",
        destination: "/painel/administracao",
        permanent: true,
      },
      {
        source: "/medico/conteudos",
        destination: "/painel/conteudos",
        permanent: true,
      },
      {
        source: "/medico/conteudos/novo",
        destination: "/painel/conteudos/novo",
        permanent: true,
      },
      {
        source: "/medico/conteudos/:id",
        destination: "/painel/conteudos/:id",
        permanent: true,
      },
      {
        source: "/medico/agenda",
        destination: "/painel/agenda",
        permanent: true,
      },
      {
        source: "/paciente",
        destination: "/painel/acompanhamento",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
