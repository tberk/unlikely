#!/bin/sh
# Serve the mock likes page with the real content script at /content.js and the real locales at /_locales.
cd "$(dirname "$0")" && ln -sf ../src/content.js content.js && ln -sfn ../_locales _locales && exec python3 -m http.server "${PORT:-8765}"
