#!/bin/bash
set -e

source ~/.cargo/env
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"

export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

cd /mnt/c/Users/USER/Downloads/desk-t

exec ./run_tests.sh
