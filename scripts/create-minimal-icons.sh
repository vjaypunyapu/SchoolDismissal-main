#!/bin/bash

# Create minimal placeholder PNG icons for PWA
# These are simple colored squares - replace with professional icons later

ICONS_DIR="client/public/icons"
mkdir -p "$ICONS_DIR"

# Function to create a simple PNG using ImageMagick (if available) or online tools
create_icon() {
    size=$1
    filename="$ICONS_DIR/icon-${size}x${size}.png"

    # Try ImageMagick first
    if command -v magick &> /dev/null; then
        magick -size ${size}x${size} gradient:#3b82f6-#8b5cf6 \
            -gravity center -pointsize $((size/2)) -fill white \
            -font Arial-Bold -annotate +0+0 "D" \
            "$filename"
        echo "✓ Created $filename with ImageMagick"
    elif command -v convert &> /dev/null; then
        convert -size ${size}x${size} gradient:#3b82f6-#8b5cf6 \
            -gravity center -pointsize $((size/2)) -fill white \
            -font Arial-Bold -annotate +0+0 "D" \
            "$filename"
        echo "✓ Created $filename with ImageMagick (convert)"
    else
        echo "⚠️  ImageMagick not found. Creating placeholder marker for $filename"
        echo "Placeholder for ${size}x${size} icon" > "$filename.txt"
    fi
}

echo "Creating PWA icons..."
echo ""

# Create all required sizes
for size in 72 96 128 144 152 192 384 512; do
    create_icon $size
done

# Create badge icon
if command -v magick &> /dev/null; then
    magick -size 72x72 xc:#3b82f6 -gravity center -pointsize 40 -fill white \
        -font Arial-Bold -annotate +0+0 "D" \
        "$ICONS_DIR/badge-72.png"
    echo "✓ Created badge-72.png"
elif command -v convert &> /dev/null; then
    convert -size 72x72 xc:#3b82f6 -gravity center -pointsize 40 -fill white \
        -font Arial-Bold -annotate +0+0 "D" \
        "$ICONS_DIR/badge-72.png"
    echo "✓ Created badge-72.png"
fi

# Create shortcut icons
if command -v magick &> /dev/null; then
    magick -size 96x96 xc:#10b981 -gravity center -pointsize 48 -fill white \
        -font Arial-Bold -annotate +0+0 "✓" \
        "$ICONS_DIR/checkin-icon-96x96.png"
    magick -size 96x96 xc:#f59e0b -gravity center -pointsize 48 -fill white \
        -font Arial-Bold -annotate +0+0 "👤" \
        "$ICONS_DIR/children-icon-96x96.png"
    echo "✓ Created shortcut icons"
elif command -v convert &> /dev/null; then
    convert -size 96x96 xc:#10b981 -gravity center -pointsize 48 -fill white \
        -font Arial-Bold -annotate +0+0 "✓" \
        "$ICONS_DIR/checkin-icon-96x96.png"
    convert -size 96x96 xc:#f59e0b -gravity center -pointsize 48 -fill white \
        -font Arial-Bold -annotate +0+0 "👤" \
        "$ICONS_DIR/children-icon-96x96.png"
    echo "✓ Created shortcut icons"
fi

echo ""
if command -v magick &> /dev/null || command -v convert &> /dev/null; then
    echo "✅ All icons created successfully!"
    echo ""
    echo "Next steps:"
    echo "1. Check the icons: ls -lh $ICONS_DIR/*.png"
    echo "2. Deploy: ./deploy-pwa.sh"
    echo "3. Test install prompt on your phone"
else
    echo "❌ ImageMagick not installed!"
    echo ""
    echo "To install ImageMagick:"
    echo "  brew install imagemagick"
    echo ""
    echo "Or use online tool:"
    echo "  1. Go to https://realfavicongenerator.net/"
    echo "  2. Upload client/public/icons/icon.svg"
    echo "  3. Download and extract to client/public/icons/"
fi
