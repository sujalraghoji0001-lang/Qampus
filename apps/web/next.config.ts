import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@quiz/shared', '@quiz/db'],
  reactStrictMode: true,
  webpack: (config) => {
    config.resolve.extensionAlias = {
      '.js': ['.ts', '.tsx', '.js', '.jsx'],
      '.mjs': ['.mts', '.mjs'],
    };
    return config;
  },
};

export default nextConfig;

