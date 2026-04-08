/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@aggregator/types'],
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.API_GATEWAY_URL ?? 'http://localhost:3000'}/:path*`,
      },
    ];
  },
};

export default nextConfig;
