#!/usr/bin/env node
/**
 * Test runner: bundle a test entry with esbuild (platform=node) and execute it.
 * Usage: node test/run.js <nestest|smoke|...> [args...]
 */
const esbuild = require('esbuild');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const name = process.argv[2];
if (!name) {
    console.error('usage: node test/run.js <test-name> [args...]');
    process.exit(2);
}
const entry = path.join(__dirname, `${name}.ts`);
if (!fs.existsSync(entry)) {
    console.error(`unknown test: ${entry}`);
    process.exit(2);
}
const outDir = path.join(__dirname, '..', 'out-test');
fs.mkdirSync(outDir, { recursive: true });
const outfile = path.join(outDir, `${name}.cjs`);

esbuild.buildSync({
    entryPoints: [entry],
    bundle: true,
    outfile,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    loader: { '.json': 'json', '.nes': 'binary' },
    logLevel: 'silent',
});

const result = spawnSync(process.execPath, [outfile, ...process.argv.slice(3)], { stdio: 'inherit' });
process.exit(result.status === null ? 1 : result.status);
