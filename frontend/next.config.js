/** @type {import('next').NextConfig} */
const nextConfig = {
  output:'export',reactStrictMode:false,
  experimental: { useTypeScriptCli: false, workerThreads: true, webpackBuildWorker: false },
};

module.exports = nextConfig;

