#!/bin/bash
# Starts the app. Ctrl+C stops it.
#   ./run.sh           keeps the data in the local database
#   ./run.sh --reset   deletes the local database first

cd "$(dirname "$0")" || exit 1

# Use the Node version in .nvmrc, if nvm is installed
if [ -s "$HOME/.nvm/nvm.sh" ]; then
	. "$HOME/.nvm/nvm.sh"
	nvm use || exit 1
fi

set -e                # stop at the first failed step
trap 'exit 130' INT   # Ctrl+C during setup stops the whole script

npm install                   # also turns on the commit hook
[ -f .env ] || cp .env.example .env

if [ "$1" = "--reset" ]; then
	npm run db:reset          # deletes the database, then sets it up with the sample stores
else
	npm run db:setup          # starts PostgreSQL and runs new migrations
	npm run db:sample         # adds or restores the sample stores and products
fi

# This machine's address, so a phone on the same network can open the app
ip=$(ipconfig getifaddr en0 || true)

if [ -n "$ip" ]; then
	echo "Open http://freshmart.$ip.nip.io:5173 or http://akes-livs.$ip.nip.io:5173"
	export PLATFORM_DOMAIN="$ip.nip.io"
	export __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=.nip.io
	exec npm run dev -- --host
else
	echo "No network: open http://freshmart.localhost:5173"
	exec npm run dev
fi
