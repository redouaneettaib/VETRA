import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

// Limit simultaneous build workers on small application hosts, and isolate the
// dev server output directory from production builds so concurrent dev requests
// never overwrite `.next` manifests while `next build` is running.
export default function nextConfig(phase) {
  return {
    distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
    htmlLimitedBots: /.*/,
    experimental: { cpus: 2 },
  };
}
