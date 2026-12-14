#!/bin/sh
cd /workspace/vanessa || exit 1
if curl -sf -o /dev/null --max-time 2 http://127.0.0.1:8080/; then
  exit 0
fi
npm run dev > /tmp/vanessa-dev.log 2>&1 &
exit 0
