/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: { remotePatterns: [{ protocol: 'https', hostname: 'image.tmdb.org' }] },
  eslint: { ignoreDuringBuilds: true },
};
export default nextConfig;
