#!/usr/bin/env bash
# Claude Pro hesabınız için uzun ömürlü anahtar oluşturur (bir kez çalıştırın).
# Telefonda kolaylık için tarayıcıda yardımcı bir sayfa açar.
cd "$(dirname "$0")"
echo "Claude Code hazırlanıyor, biraz bekleyin..."
python3 token_helper.py
