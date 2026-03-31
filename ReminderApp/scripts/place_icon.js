#!/usr/bin/env node
/**
 * Script to resize and place the AI Reminder app icon into Android res folders.
 * Run from the ReminderApp root: node scripts/place_icon.js
 * Requires: sharp  (npm install sharp --save-dev)
 */

const fs   = require('fs');
const path = require('path');

let sharp;
try { sharp = require('sharp'); }
catch {
  console.error('❌ sharp not found. Run: npm install sharp --save-dev');
  process.exit(1);
}

const SRC = path.resolve(__dirname, '../icon_source.png');
const RES = path.resolve(__dirname, '../android/app/src/main/res');

const SIZES = [
  { dir: 'mipmap-mdpi',    size: 48  },
  { dir: 'mipmap-hdpi',    size: 72  },
  { dir: 'mipmap-xhdpi',   size: 96  },
  { dir: 'mipmap-xxhdpi',  size: 144 },
  { dir: 'mipmap-xxxhdpi', size: 192 },
];

async function run() {
  if (!fs.existsSync(SRC)) {
    console.error(`❌ Source icon not found at ${SRC}`);
    console.error('   Copy your icon PNG to: android/icon_source.png');
    process.exit(1);
  }

  for (const { dir, size } of SIZES) {
    const outDir  = path.join(RES, dir);
    const outFile = path.join(outDir, 'ic_launcher.png');
    const rndFile = path.join(outDir, 'ic_launcher_round.png');
    fs.mkdirSync(outDir, { recursive: true });

    await sharp(SRC).resize(size, size).toFile(outFile);
    await sharp(SRC).resize(size, size).toFile(rndFile);
    console.log(`✅ ${dir}: ${size}x${size}px`);
  }

  // Also write ic_launcher_foreground for adaptive icons
  const adaptDir = path.join(RES, 'mipmap-anydpi-v26');
  fs.mkdirSync(adaptDir, { recursive: true });
  // adaptive_icon XML stays unchanged — only the png assets are replaced

  console.log('\n🎉 All icon sizes generated!');
  console.log('   Clean build: cd android && ./gradlew clean && cd ..');
}

run().catch(e => { console.error(e); process.exit(1); });
