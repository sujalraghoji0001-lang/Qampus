import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@quiz/shared', '@quiz/db'],
  reactStrictMode: true,
  // Prevent NFT from tracing transient build locks or local storage directories into API bundles.
  outputFileTracingExcludes: {
    '*': [
      '.next/lock',
      '**/.next/lock',
      '.next/cache/**',
      '**/storage/uploads/**',
      '**/server-root/**',
    ],
  },
  webpack: (config) => {
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    };
    return config;
  },
};

export default nextConfig;
