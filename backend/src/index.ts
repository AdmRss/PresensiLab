import { createApp } from './app';
import { assertProductionIntegrations, loadConfig } from './lib/config';
import { getAdmin } from './lib/firebaseAdmin';

const config = loadConfig();

// Production must not start without Admin credentials; locally the server can run without them.
if (config.NODE_ENV === 'production') getAdmin(config);
// ...nor without the real AI and Duitku adapters (no mock can be configured).
assertProductionIntegrations(config);

createApp().listen(config.PORT, () => {
  console.log(`PresensiLab API listening on port ${config.PORT} (${config.NODE_ENV})`);
});
