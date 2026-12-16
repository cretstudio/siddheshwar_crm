const backendUrl = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL

if (!backendUrl || !/^https?:\/\//.test(backendUrl)) {
  throw new Error(
    'BACKEND_URL must be set to an absolute http(s) URL before running next build.',
  )
}

const normalizedBackendUrl = backendUrl.replace(/\/$/, '')

/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  typescript: {
    ignoreBuildErrors: true,
  },
  
  
  images: {
    unoptimized: true,
  },
  async headers() {
    return [
      {
        // Apply these headers to all API routes
        source: '/api/(.*)',
        headers: [
          {
            key: 'Access-Control-Allow-Origin',
            value: '*',
          },
          {
            key: 'Access-Control-Allow-Methods',
            value: 'GET, POST, PUT, DELETE, OPTIONS',
          },
          {
            key: 'Access-Control-Allow-Headers',
            value: 'Content-Type, Authorization, X-Requested-With',
          },
          {
            key: 'Access-Control-Allow-Credentials',
            value: 'true',
          },
        ],
      },
    ]
  },
}

export default nextConfig
