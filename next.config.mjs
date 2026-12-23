/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "web-push", "heic-convert"],
};

export default nextConfig;
