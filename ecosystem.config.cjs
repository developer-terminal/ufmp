module.exports = {
  apps: [
    {
      name: 'feeflow',
      script: 'npx',
      args: 'tsx server/start.ts',
      cwd: __dirname,
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      exp_backoff_restart_delay: 100,
      max_restarts: 10,
      min_uptime: '10s',
      kill_timeout: 5000,
      listen_timeout: 10000,
      env: {
        NODE_ENV: 'production',
        PORT: 4000,
      },
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      error_file: '/var/log/feeflow/error.log',
      out_file: '/var/log/feeflow/out.log',
      merge_logs: true,
    },
  ],
}
