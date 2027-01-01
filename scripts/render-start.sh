#!/usr/bin/env bash
set -euo pipefail

if [ ! -f package.json ]; then
  cp install/package.json package.json
fi

node -e '
const fs = require("fs");
const redisUrl = new URL(process.env.REDIS_URL);
const port = Number(process.env.PORT || 4567);
const siteUrl = process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`;
const config = {
  url: siteUrl,
  port: port,
  secret: process.env.NODEBB_SECRET || "edu-forum-render-secret-2027",
  database: "redis",
  redis: {
    host: redisUrl.hostname,
    port: Number(redisUrl.port || 6379),
    password: redisUrl.password ? decodeURIComponent(redisUrl.password) : "",
    database: 0
  },
  trust_proxy: true
};
fs.writeFileSync("config.json", JSON.stringify(config, null, 4));
console.log("Generated config.json for", siteUrl, "port", port);
'

NEED_SETUP=$(node -e '
const redis = require("redis");
const cfg = require("./config.json");
const client = redis.createClient({
  socket: { host: cfg.redis.host, port: cfg.redis.port },
  password: cfg.redis.password || undefined
});
client.connect().then(async () => {
  const exists = await client.exists("global:nextUid");
  console.log(exists ? "no" : "yes");
  await client.quit();
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
')

if [ "$NEED_SETUP" = "yes" ]; then
  echo "Running initial NodeBB setup..."
  SETUP_JSON=$(node -e '
    const cfg = require("./config.json");
    console.log(JSON.stringify({
      url: cfg.url,
      secret: cfg.secret,
      database: "redis",
      "redis:host": cfg.redis.host,
      "redis:port": cfg.redis.port,
      "redis:password": cfg.redis.password,
      "redis:database": 0,
      "admin:username": process.env.ADMIN_USERNAME || "admin",
      "admin:email": process.env.ADMIN_EMAIL || "admin@eduforum.local",
      "admin:password": process.env.ADMIN_PASSWORD || "Admin@123456",
      "admin:password:confirm": process.env.ADMIN_PASSWORD || "Admin@123456"
    }));
  ')
  ./nodebb setup --skip-build "$SETUP_JSON"
fi

echo "Running edu-forum seed..."
node scripts/seed-edu-forum.js

if [ ! -f build/cache-buster ]; then
  echo "Building NodeBB assets in low-memory series mode..."
  NODE_OPTIONS="--max-old-space-size=350" ./nodebb build --series
fi

echo "Starting NodeBB..."
export NODE_OPTIONS="--max-old-space-size=384"
exec node loader.js --no-daemon
