#!/bin/bash

echo "Fixing gcloud configuration..."

# Set Python version for gcloud
export CLOUDSDK_PYTHON=/Library/Frameworks/Python.framework/Versions/3.11/bin/python3

# Add to shell profile
SHELL_RC="$HOME/.zshrc"
if [ -f "$HOME/.bash_profile" ]; then
    SHELL_RC="$HOME/.bash_profile"
fi

echo ""
echo "Adding configuration to $SHELL_RC"

# Add Python configuration
if ! grep -q "CLOUDSDK_PYTHON" "$SHELL_RC" 2>/dev/null; then
    echo 'export CLOUDSDK_PYTHON=/Library/Frameworks/Python.framework/Versions/3.11/bin/python3' >> "$SHELL_RC"
    echo "✓ Added CLOUDSDK_PYTHON"
else
    echo "✓ CLOUDSDK_PYTHON already configured"
fi

# Add gcloud to PATH
if ! grep -q "google-cloud-sdk/bin" "$SHELL_RC" 2>/dev/null; then
    echo 'export PATH="/usr/local/share/google-cloud-sdk/bin:$PATH"' >> "$SHELL_RC"
    echo "✓ Added gcloud to PATH"
else
    echo "✓ gcloud already in PATH"
fi

# Source the completion file if it exists
if [ -f "/usr/local/share/google-cloud-sdk/completion.zsh.inc" ]; then
    if ! grep -q "completion.zsh.inc" "$SHELL_RC" 2>/dev/null; then
        echo 'source "/usr/local/share/google-cloud-sdk/completion.zsh.inc"' >> "$SHELL_RC"
        echo "✓ Added gcloud completion"
    fi
fi

# Source the path file if it exists
if [ -f "/usr/local/share/google-cloud-sdk/path.zsh.inc" ]; then
    if ! grep -q "path.zsh.inc" "$SHELL_RC" 2>/dev/null; then
        echo 'source "/usr/local/share/google-cloud-sdk/path.zsh.inc"' >> "$SHELL_RC"
        echo "✓ Added gcloud path configuration"
    fi
fi

echo ""
echo "Testing gcloud..."
/usr/local/share/google-cloud-sdk/bin/gcloud version

echo ""
echo "=========================================="
echo "Fix Complete!"
echo "=========================================="
echo ""
echo "To use gcloud in this terminal, run:"
echo "  source $SHELL_RC"
echo ""
echo "Or open a new terminal window."
echo ""
echo "Then try:"
echo "  gcloud version"
echo "  gcloud auth login"
echo ""
