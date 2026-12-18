/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['imapflow', 'mailparser', 'nodemailer', 'unpdf'],
  eslint: { ignoreDuringBuilds: true },
};
export default nextConfig;
