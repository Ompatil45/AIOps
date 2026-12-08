import type { NextConfig } from 'next'

const config: NextConfig = {
  skipMiddlewareUrlNormalize: true,
  experimental: { cpus: 2, webpackMemoryOptimizations: true },
  turbopack: { root: process.cwd() },
}
export default config
