#!/bin/bash
# Quick start: launch both NCM server and main server

cd "$(dirname "$0")"

# Clean up old processes
lsof -ti:3000 | xargs kill -9 2>/dev/null
lsof -ti:3001 | xargs kill -9 2>/dev/null
sleep 1

# Start NCM server
node ncm-server/app.js &
echo "NCM server starting..."
sleep 2

# Start main server
node server.js
