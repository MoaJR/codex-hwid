/** @type {import('next').NextConfig} */
const isDev = process.env.NODE_ENV !== "production";
const useWebpackDev = isDev && process.env.DEV_BUNDLER === "webpack";
const customDistDir = process.env.NEXT_DIST_DIR?.trim();

const cspDirectives = [
  "default-src 'self'",
  isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob:",
  isDev ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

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
