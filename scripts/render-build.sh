#!/usr/bin/env bash
set -euo pipefail

cp install/package.json package.json
npm install --omit=dev
npm install --omit=dev ./plugins/nodebb-plugin-edu-forum
node node_modules/esbuild/install.js
