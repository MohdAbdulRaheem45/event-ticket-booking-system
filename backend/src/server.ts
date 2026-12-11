import 'dotenv/config';
import { createApp } from './app';

const { app, config, close } = createApp();

const server = app.listen(config.port, () => {
  console.log(`StagePass API listening on http://localhost:${config.port}`);
});

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down StagePass API...`);
  server.close(() => {
    close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
