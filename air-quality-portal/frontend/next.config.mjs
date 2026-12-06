import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Silence the "multiple lockfiles / workspace root" warning in this
  // monorepo — this folder is the Next.js app root.
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
