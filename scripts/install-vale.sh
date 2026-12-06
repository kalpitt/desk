#!/usr/bin/env bash
# Installs a pinned Vale and the ai-tells style, checking SHA-256 hashes. Used by CI.
set -euo pipefail
VALE_VERSION=3.30.0
VALE_SHA256=7405d6da97dc2484650a96fefad003f844ff968def2d7a816e6953f001ab4819
AI_TELLS_VERSION=1.37.0
AI_TELLS_SHA256=f8d1e981abbfbac1aa092d1623a1ac9bc935f0b15e8071e7a072915abddf0570

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$ROOT/.vale/bin"

curl -fsSL -o "$TMP/vale.tar.gz" "https://github.com/errata-ai/vale/releases/download/v${VALE_VERSION}/vale_${VALE_VERSION}_Linux_64-bit.tar.gz"
echo "${VALE_SHA256}  $TMP/vale.tar.gz" | sha256sum -c -
tar -xzf "$TMP/vale.tar.gz" -C "$ROOT/.vale/bin" vale

curl -fsSL -o "$TMP/ai-tells.zip" "https://github.com/tbhb/vale-ai-tells/releases/download/v${AI_TELLS_VERSION}/ai-tells.zip"
echo "${AI_TELLS_SHA256}  $TMP/ai-tells.zip" | sha256sum -c -
rm -rf "$ROOT/.vale/styles/ai-tells"
unzip -q "$TMP/ai-tells.zip" -d "$TMP/unz"
cp -R "$TMP/unz/ai-tells/styles/ai-tells" "$ROOT/.vale/styles/ai-tells"
"$ROOT/.vale/bin/vale" --version
