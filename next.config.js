/** @type {import('next').NextConfig} */
const { PHASE_DEVELOPMENT_SERVER } = require('next/constants')

const nextConfig = (phase) => ({
  // Required for Azure Static Web Apps hybrid hosting (small Functions bundle).
  output: 'standalone',
  // Keep dev compilation separate from production builds.
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
  experimental: {
    serverActions: {
      allowedOrigins: ['localhost:3000'],
    },
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.alias = {
        ...config.resolve.alias,
        process: require.resolve('next/dist/compiled/process'),
      }
    }
    return config
  },
  async rewrites() {
    return [
      {
        source: '/index.html',
        destination: '/',
      },
    ]
  },
})

module.exports = nextConfig
