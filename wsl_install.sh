#!/bin/bash
set -e

source ~/.cargo/env
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"

if ! command -v anchor &> /dev/null; then
    echo "Installing AVM and Anchor..."
    cargo install --git https://github.com/coral-xyz/anchor avm --force
    avm install 0.30.1
    avm use 0.30.1
fi

if ! command -v npm &> /dev/null; then
    echo "Installing Node.js locally via nvm..."
    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
    export NVM_DIR="$HOME/.nvm"
    [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"
    nvm install 20
    nvm use 20
fi
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

if [ ! -f ~/.config/solana/id.json ]; then
    echo "Generating Solana keypair..."
    mkdir -p ~/.config/solana
    solana-keygen new --no-bip39-passphrase -s -o ~/.config/solana/id.json
fi

cd /mnt/c/Users/USER/Downloads/desk-t

npm install
npm install -g yarn
yarn install || npm install

echo "Building Anchor program..."
anchor build

echo "Syncing Anchor keys..."
anchor keys sync

echo "Running tests..."
anchor test
