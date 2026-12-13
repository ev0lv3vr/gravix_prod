import { deploymentEnv } from './deployment-env.mjs'

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: deploymentEnv(process.env),
  reactStrictMode: true,
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'avatars.githubusercontent.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
    ],
  },
}

export default nextConfig
