#!/usr/bin/env bash
# Claude Pro hesabınız için uzun ömürlü anahtar oluşturur (bir kez çalıştırın).
set -e
echo "Claude Code hazırlanıyor, biraz bekleyin..."
npx --yes @anthropic-ai/claude-code@latest setup-token
