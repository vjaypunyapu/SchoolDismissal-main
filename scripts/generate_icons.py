#!/usr/bin/env python3
"""
Generate simple PNG icons for PWA using PIL (Pillow)
These are placeholder icons - replace with professional designs for production
"""

import os
from pathlib import Path

try:
    from PIL import Image, ImageDraw, ImageFont
    PIL_AVAILABLE = True
except ImportError:
    PIL_AVAILABLE = False
    print("⚠️  Pillow (PIL) not installed")
    print("Install with: pip3 install Pillow")
    print("Or use online tool: https://realfavicongenerator.net/")
    exit(1)

ICONS_DIR = Path("client/public/icons")
ICONS_DIR.mkdir(parents=True, exist_ok=True)

def create_gradient_icon(size, filename, letter="D"):
    """Create a simple gradient icon with a letter"""
    # Create image with gradient background
    img = Image.new('RGB', (size, size))
    draw = ImageDraw.Draw(img)

    # Draw gradient (simple vertical gradient)
    for y in range(size):
        # Interpolate between two colors: #3b82f6 to #8b5cf6
        r1, g1, b1 = 59, 130, 246   # #3b82f6
        r2, g2, b2 = 139, 92, 246   # #8b5cf6

        ratio = y / size
        r = int(r1 + (r2 - r1) * ratio)
        g = int(g1 + (g2 - g1) * ratio)
        b = int(b1 + (b2 - b1) * ratio)

        draw.line([(0, y), (size, y)], fill=(r, g, b))

    # Draw letter
    try:
        # Try to use a nice font
        font_size = int(size * 0.6)
        try:
            font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", font_size)
        except:
            try:
                font = ImageFont.truetype("/Library/Fonts/Arial Bold.ttf", font_size)
            except:
                # Fallback to default font
                font = ImageFont.load_default()
    except:
        font = ImageFont.load_default()

    # Get text size and position
    bbox = draw.textbbox((0, 0), letter, font=font)
    text_width = bbox[2] - bbox[0]
    text_height = bbox[3] - bbox[1]

    x = (size - text_width) // 2
    y = (size - text_height) // 2 - bbox[1]

    # Draw white letter
    draw.text((x, y), letter, fill=(255, 255, 255), font=font)

    # Save with rounded corners (create alpha mask)
    mask = Image.new('L', (size, size), 0)
    mask_draw = ImageDraw.Draw(mask)
    radius = int(size * 0.2)  # 20% radius for rounded corners
    mask_draw.rounded_rectangle([(0, 0), (size, size)], radius, fill=255)

    # Apply mask
    output = Image.new('RGBA', (size, size))
    output.paste(img, (0, 0))
    output.putalpha(mask)

    # Save
    filepath = ICONS_DIR / filename
    output.save(filepath, 'PNG')
    print(f"✓ Created {filename}")

def create_solid_icon(size, filename, text, color):
    """Create a solid color icon with text"""
    img = Image.new('RGB', (size, size), color)
    draw = ImageDraw.Draw(img)

    try:
        font_size = int(size * 0.5)
        try:
            font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", font_size)
        except:
            font = ImageFont.load_default()
    except:
        font = ImageFont.load_default()

    bbox = draw.textbbox((0, 0), text, font=font)
    text_width = bbox[2] - bbox[0]
    text_height = bbox[3] - bbox[1]

    x = (size - text_width) // 2
    y = (size - text_height) // 2 - bbox[1]

    draw.text((x, y), text, fill=(255, 255, 255), font=font)

    filepath = ICONS_DIR / filename
    img.save(filepath, 'PNG')
    print(f"✓ Created {filename}")

def main():
    print("Creating PWA icons with Python...")
    print()

    # Create main app icons
    sizes = [72, 96, 128, 144, 152, 192, 384, 512]
    for size in sizes:
        create_gradient_icon(size, f"icon-{size}x{size}.png")

    # Create badge icon
    create_gradient_icon(72, "badge-72.png")

    # Create shortcut icons
    create_solid_icon(96, "checkin-icon-96x96.png", "✓", (16, 185, 129))  # #10b981
    create_solid_icon(96, "children-icon-96x96.png", "👤", (245, 158, 11))  # #f59e0b

    print()
    print("✅ All icons created successfully!")
    print()
    print("Next steps:")
    print("1. Review icons: ls -lh client/public/icons/*.png")
    print("2. Deploy: ./deploy-pwa.sh")
    print("3. Test install prompt on your phone")
    print()
    print("💡 For production, replace these with professionally designed icons")

if __name__ == "__main__":
    main()
