#!/bin/bash
echo "🔍 Verifying build environment..."
echo "===================================="

if command -v node &> /dev/null; then
    echo "✅ Node.js: $(node --version)"
else
    echo "❌ Node.js not found"
    exit 1
fi

if command -v npm &> /dev/null; then
    echo "✅ npm: $(npm --version)"
else
    echo "❌ npm not found"
    exit 1
fi

if [ -f app.json ]; then
    echo "✅ app.json found"
else
    echo "❌ app.json missing"
    exit 1
fi

if [ -f package.json ]; then
    echo "✅ package.json found"
else
    echo "❌ package.json missing"
    exit 1
fi

if [ -f assets/beep.wav ]; then
    echo "✅ beep.wav found"
else
    echo "⚠️ beep.wav missing - run: python3 assets/generate_beep.py"
fi

echo "===================================="
echo "✅ Environment looks good!"
