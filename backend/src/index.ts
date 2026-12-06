import { createApp } from './app';
import { loadConfig } from './lib/config';
import { getAdmin } from './lib/firebaseAdmin';

const config = loadConfig();

// Production must not start without Admin credentials; locally the server can run without them.
if (config.NODE_ENV === 'production') getAdmin(config);

createApp().listen(config.PORT, () => {
  console.log(`PresensiLab API listening on port ${config.PORT} (${config.NODE_ENV})`);
});
