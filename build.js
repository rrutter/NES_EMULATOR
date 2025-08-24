const esbuild = require('esbuild');
const fs = require('fs-extra');

esbuild.build({
    entryPoints: ['src/index.ts'],
    bundle: true,
    outfile: 'dist/index.js',
    platform: 'browser',
    format: 'iife',
    sourcemap: true,
    loader: { '.json': 'json', '.nes': 'binary' },
}).then(() => {
    // Check if dist/index.js was created
    if (!fs.existsSync('dist/index.js')) {
        throw new Error('Build failed: dist/index.js was not generated');
    }
    // Copy index.html from src/ (if it exists there) or root as fallback
    if (fs.existsSync('src/index.html')) {
        fs.copySync('src/index.html', 'dist/index.html');
    } else if (fs.existsSync('index.html')) {
        fs.copySync('index.html', 'dist/index.html');
    }
    // Copy game folder from src/game to dist/game
    fs.copySync('src/game', 'dist/game', { recursive: true });
    // Copy data folder from src/data to dist/data
    fs.copySync('src/data', 'dist/data', { recursive: true });
    console.log('Build succeeded and static files copied');
}).catch((error) => {
    console.error('Build failed:', error.message);
    process.exit(1);
});