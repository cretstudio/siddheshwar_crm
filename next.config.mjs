const backendUrl = process.env.BACKEND_URL || process.env.NEXT_PUBLIC_API_URL

if (
  process.env.NODE_ENV === 'production' &&
  (!backendUrl || !/^https?:\/\//.test(backendUrl))
) {
  throw new Error(
    'BACKEND_URL must be set to an absolute http(s) URL before a production build or start.',
  )
}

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
