// Entry point for Cloud Run (and local runs). Reads configuration from the environment only.

import { assertConfigured, loadConfig } from './config.js';
import { createFirebase } from './store.js';
import { createApp } from './app.js';
import { createPhotoStorage } from './photos.js';

const cfg = loadConfig();
assertConfigured(cfg);
const { db, auth, bucket } = createFirebase(cfg);
const app = createApp({ cfg, db, auth, photos: createPhotoStorage(bucket) });

app.listen(cfg.port, () => {
  console.log(JSON.stringify({
    event: 'listening',
    port: cfg.port,
    allowlist: cfg.allowedEmails.length ? "on" : "off",
    writeLimitPerHour: cfg.writeLimitPerHour,
  }));
});
