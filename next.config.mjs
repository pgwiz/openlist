/** @type {import('next').NextConfig} */
// On Vercel, API routes are proxied to the data server that sits next to
// MongoDB (the database port is firewalled, HTTPS is not). beforeFiles so
// the proxy wins over the local route handlers. On the data server itself
// API_ORIGIN is unset and routes run locally.
const apiOrigin = process.env.API_ORIGIN;
export default {
  async rewrites() {
    if (!apiOrigin) return [];
    return {
      beforeFiles: [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }],
    };
  },
};
