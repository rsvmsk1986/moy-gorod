// PM2: сервер API и сайт. Переменные берутся из /opt/moy-gorod/.env (setup.sh загружает их перед запуском).
module.exports = {
  apps: [
    {
      name: "moy-gorod-api",
      cwd: "/opt/moy-gorod/apps/api",
      script: "npx",
      args: "tsx src/server.ts",
      env: { NODE_ENV: "production" },
      max_memory_restart: "400M",
    },
    {
      name: "moy-gorod-web",
      cwd: "/opt/moy-gorod/apps/web",
      script: "npx",
      args: "next start -p 3000 -H 127.0.0.1",
      env: { NODE_ENV: "production" },
      max_memory_restart: "500M",
    },
  ],
};
