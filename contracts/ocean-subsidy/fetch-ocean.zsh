#!/usr/bin/env zsh
# Fetch Ocean Protocol's own escrow and subsidy-provider sources at a pinned tag into vendor/
# (not committed; Apache-2.0). Also fetches OpenZeppelin 4.9.6, which those sources import.
# Usage: zsh fetch-ocean.zsh
set -euo pipefail
cd "${0:A:h}"
TAG=v3.2.0
rm -rf vendor && mkdir -p vendor
git -c advice.detachedHead=false clone -q --depth 1 --branch "$TAG" https://github.com/oceanprotocol/contracts.git vendor/ocean
git -c advice.detachedHead=false clone -q --depth 1 --branch v4.9.6 https://github.com/OpenZeppelin/openzeppelin-contracts.git vendor/oz
git -c advice.detachedHead=false clone -q --depth 1 --branch v1.9.4 https://github.com/foundry-rs/forge-std.git vendor/forge-std
echo "ocean $(git -C vendor/ocean rev-parse HEAD) ($TAG)"
