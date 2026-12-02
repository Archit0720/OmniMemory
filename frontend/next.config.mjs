/** @type {import('next').NextConfig} */
// Static export so the site can be hosted on GitHub Pages. NEXT_PUBLIC_BASE_PATH
// is "/OmniMemory" for the project site and empty for local development.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

const nextConfig = {
  output: 'export',
  trailingSlash: true,
  basePath,
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

export default nextConfig
