import type { NextConfig } from 'next'
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants'

export default function config(phase: string): NextConfig {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next-production',
    skipMiddlewareUrlNormalize: true,
    experimental: { cpus: 2, webpackMemoryOptimizations: true },
    turbopack: { root: process.cwd() },
  }
}
