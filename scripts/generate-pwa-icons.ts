/**
 * Generate PWA icons using canvas
 * This creates placeholder icons - replace with professional designs later
 */
import { createCanvas } from 'canvas';
import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ICONS_DIR = path.join(__dirname, '../client/public/icons');

// Ensure directory exists
if (!fs.existsSync(ICONS_DIR)) {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
}

function generateIcon(size: number, filename: string, letter: string = 'D') {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  // Background gradient
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, '#3b82f6');
  gradient.addColorStop(1, '#8b5cf6');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  // Draw letter
  ctx.fillStyle = 'white';
  ctx.font = `bold ${size * 0.6}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(letter, size / 2, size / 2);

  // Save to file
  const buffer = canvas.toBuffer('image/png');
  fs.writeFileSync(path.join(ICONS_DIR, filename), buffer);
  console.log(`✓ Generated ${filename}`);
}

function generateBadge() {
  const canvas = createCanvas(72, 72);
  const ctx = canvas.getContext('2d');

  // Background circle
  ctx.fillStyle = '#3b82f6';
  ctx.beginPath();
  ctx.arc(36, 36, 36, 0, Math.PI * 2);
  ctx.fill();

  // Badge text
  ctx.fillStyle = 'white';
  ctx.font = 'bold 40px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('D', 36, 36);

  const buffer = canvas.toBuffer('image/png');
  fs.writeFileSync(path.join(ICONS_DIR, 'badge-72.png'), buffer);
  console.log('✓ Generated badge-72.png');
}

function generateShortcutIcon(size: number, filename: string, emoji: string, color: string) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  // Background
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);

  // Icon/emoji
  ctx.fillStyle = 'white';
  ctx.font = `bold ${size * 0.5}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, size / 2, size / 2);

  const buffer = canvas.toBuffer('image/png');
  fs.writeFileSync(path.join(ICONS_DIR, filename), buffer);
  console.log(`✓ Generated ${filename}`);
}

console.log('Generating PWA icons...\n');

// Main app icons
const sizes = [72, 96, 128, 144, 152, 192, 384, 512];
sizes.forEach(size => {
  generateIcon(size, `icon-${size}x${size}.png`);
});

// Badge icon for notifications
generateBadge();

// Shortcut icons
generateShortcutIcon(96, 'checkin-icon-96x96.png', '✓', '#10b981');
generateShortcutIcon(96, 'children-icon-96x96.png', '👨', '#f59e0b');

console.log('\n✅ All icons generated successfully!');
console.log('📁 Location: client/public/icons/');
console.log('\n💡 Tip: Replace these placeholder icons with professionally designed ones for production.');
