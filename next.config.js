/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  typescript: {
    // Ignore build errors for demo speed and ease of build in this environment
    ignoreBuildErrors: true,
  },
  eslint: {
    // Ignore ESLint errors on build
    ignoreDuringBuilds: true,
  },
}

module.exports = nextConfig
