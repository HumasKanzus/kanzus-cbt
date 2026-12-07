import { defineConfig } from 'drizzle-kit';
import { readEnvironment } from './src/config/env.js';

export default defineConfig({ dialect: 'postgresql', schema: './src/db/schema.ts', out: './drizzle', dbCredentials: { url: readEnvironment().DATABASE_URL }, strict: true, verbose: false });
