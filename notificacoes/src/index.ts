import 'dotenv/config';
import { buildApplication, readConfigFromEnv } from './composition-root.js';

const config = readConfigFromEnv(process.env);
const { app } = buildApplication(config);

app.listen(config.port, () => {
  console.log(
    `Aula 07 - notificações rodando em http://localhost:${config.port} (storage: ${
      config.useInMemory ? 'memory' : 'prisma'
    })`
  );
});