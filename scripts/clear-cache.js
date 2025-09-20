#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

console.log('🗑️  Clearing image cache...');

// Create an HTML file that clears localStorage when opened
const clearCacheHtml = `<!DOCTYPE html>
<html>
<head>
    <title>Clear Cache</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            display: flex;
            justify-content: center;
            align-items: center;
            height: 100vh;
            margin: 0;
            background: #1a1a1a;
            color: #fff;
        }
        .container {
            text-align: center;
            padding: 40px;
            background: #2a2a2a;
            border-radius: 10px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.3);
        }
        .success {
            color: #4CAF50;
            font-size: 24px;
            margin: 20px 0;
        }
        .info {
            color: #ccc;
            margin: 10px 0;
            font-size: 14px;
        }
        h1 {
            color: #fff;
            margin-bottom: 20px;
        }
        .progress {
            width: 300px;
            height: 20px;
            background: #444;
            border-radius: 10px;
            overflow: hidden;
            margin: 20px auto;
        }
        .progress-bar {
            height: 100%;
            background: #4CAF50;
            transition: width 0.3s ease;
        }
    </style>
</head>
<body>
    <div class="container">
        <h1>🗑️ Cache Cleaner</h1>
        <div class="progress">
            <div class="progress-bar" id="progress"></div>
        </div>
        <div id="status">Clearing cache...</div>
        <div id="info"></div>
    </div>
    <script>
        // Clear all image cache from localStorage
        const cacheKeys = Object.keys(localStorage).filter(key => key.startsWith('img_cache_'));
        const count = cacheKeys.length;

        // Calculate size before clearing
        let totalSize = 0;
        cacheKeys.forEach(key => {
            const item = localStorage.getItem(key);
            if (item) {
                totalSize += item.length;
            }
        });
        const sizeMB = (totalSize / (1024 * 1024)).toFixed(2);

        // Animate progress bar
        const progressBar = document.getElementById('progress');
        progressBar.style.width = '50%';

        // Clear the cache with a small delay for visual effect
        setTimeout(() => {
            cacheKeys.forEach(key => localStorage.removeItem(key));

            progressBar.style.width = '100%';

            // Display results
            document.getElementById('status').innerHTML =
                '<div class="success">✅ Cache Cleared Successfully!</div>';
            document.getElementById('info').innerHTML =
                '<div class="info">Removed <strong>' + count + '</strong> cached images</div>' +
                '<div class="info">Freed <strong>~' + sizeMB + ' MB</strong> of storage</div>' +
                '<div class="info" style="margin-top: 20px; color: #888;">This window will close automatically...</div>';

            console.log('Cleared ' + count + ' cached images (~' + sizeMB + ' MB)');

            // Auto-close after 3 seconds
            setTimeout(() => {
                window.close();
                // If window.close() doesn't work (some browsers block it)
                document.body.innerHTML = '<div style="display: flex; justify-content: center; align-items: center; height: 100vh; color: #4CAF50; font-size: 20px;">Cache cleared! You can close this window.</div>';
            }, 3000);
        }, 500);
    </script>
</body>
</html>`;

// Write the HTML file to the project root (where it will be served)
const htmlPath = path.join(__dirname, '..', 'dist', 'clear-cache.html');

// Ensure dist directory exists
const distDir = path.join(__dirname, '..', 'dist');
if (!fs.existsSync(distDir)) {
    fs.mkdirSync(distDir, { recursive: true });
}

fs.writeFileSync(htmlPath, clearCacheHtml);

console.log('✅ Cache cleaner created.');
console.log('📂 Opening http://localhost:8080/clear-cache.html in browser...');

// Try to open the URL in the default browser
const url = 'http://localhost:8080/clear-cache.html';
const platform = process.platform;

let command;
if (platform === 'darwin') {
    command = `open "${url}"`;
} else if (platform === 'win32') {
    command = `start "${url}"`;
} else {
    command = `xdg-open "${url}"`;
}

exec(command, (error) => {
    if (error) {
        console.error('⚠️  Could not open browser automatically.');
        console.log(`📋 Please open manually: ${url}`);
    } else {
        console.log('✅ Browser opened. Cache will be cleared.');
    }

    console.log('\n💡 Note: Make sure your dev server is running (npm run dev)');
    console.log('   The cache cleaner needs to run on the same localhost:8080 origin');

    // Don't delete the file immediately so the browser can load it
    setTimeout(() => {
        console.log('\n✨ Cache clearing complete!');
    }, 4000);
});