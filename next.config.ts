import type { NextConfig } from "next";
const config: NextConfig = {
  // Bundle the V1 backup with the server so the importer can read it on Vercel.
  outputFileTracingIncludes: { "/**": ["./data/v1/**"] },
};
export default config;
