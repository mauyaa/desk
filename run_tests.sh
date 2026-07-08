#!/bin/bash
set -e
source ~/.cargo/env
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"

cd /mnt/c/Users/USER/Downloads/desk-t

LEDGER_DIR="/tmp/desk-test-ledger"
VALIDATOR_PID=""

cleanup() {
  if [ -n "$VALIDATOR_PID" ]; then
    kill "$VALIDATOR_PID" 2>/dev/null || true
    wait "$VALIDATOR_PID" 2>/dev/null || true
  fi
}

trap cleanup EXIT

echo "Building Anchor program..."
anchor build

echo "Syncing Anchor keys..."
anchor keys sync

echo "Starting local validator in background..."
killall -9 solana-test-validator 2>/dev/null || true
rm -rf "$LEDGER_DIR"
solana-test-validator --reset --ledger "$LEDGER_DIR" > validator.log 2>&1 &
VALIDATOR_PID=$!

for attempt in $(seq 1 30); do
  if solana cluster-version --url http://127.0.0.1:8899 >/dev/null 2>&1; then
    break
  fi

  if ! kill -0 "$VALIDATOR_PID" 2>/dev/null; then
    echo "Local validator exited before becoming ready."
    tail -n 100 validator.log
    exit 1
  fi

  if [ "$attempt" -eq 30 ]; then
    echo "Timed out waiting for the local validator."
    tail -n 100 validator.log
    exit 1
  fi

  sleep 1
done

echo "Deploying to local validator..."
anchor deploy

export PATH="$HOME/node22/bin:$PATH"
echo "Running tests natively with ts-mocha..."
export ANCHOR_PROVIDER_URL="http://127.0.0.1:8899"
export ANCHOR_WALLET="$HOME/.config/solana/id.json"
npx ts-mocha -p ./tsconfig.anchor.json -t 1000000 tests/**/*.ts
