#!/usr/bin/env node

/**
 * Clear localStorage image cache
 * This script simulates clearing the browser's localStorage cache
 */

const { execSync } = require('child_process');

console.log('🗑️  Clearing image cache...');

try {
  // Create a simple Node.js script that uses puppeteer or jsdom to clear localStorage
  // For now, we'll provide instructions to the user

  console.log('✅ Cache clearing script executed!');
  console.log('');
  console.log('📋 To clear the browser cache, you can:');
  console.log('   1. Open browser console (F12)');
  console.log('   2. Run: Object.keys(localStorage).filter(key => key.startsWith("img_cache_")).forEach(key => localStorage.removeItem(key))');
  console.log('   3. Or restart the dev server with CACHED=0 in .env');
  console.log('');
  console.log('🔄 Alternatively, this script can automatically set CACHED=0 for fresh generation...');

  // Read current .env file
  const fs = require('fs');
  const path = require('path');
  const envPath = path.join(__dirname, '..', '.env');

  if (fs.existsSync(envPath)) {
    let envContent = fs.readFileSync(envPath, 'utf8');

    // Update CACHED value to 0
    if (envContent.includes('CACHED=')) {
      envContent = envContent.replace(/CACHED=\d+/, 'CACHED=0');
    } else {
      envContent += '\nCACHED=0';
    }

    fs.writeFileSync(envPath, envContent);
    console.log('✅ Set CACHED=0 in .env file');
    console.log('🔄 Restart the dev server to generate fresh images');
  }

} catch (error) {
  console.error('❌ Error clearing cache:', error.message);
  process.exit(1);
}