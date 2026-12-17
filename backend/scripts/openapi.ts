import { writeFileSync } from 'node:fs';
import { createApp } from '../src/main';
createApp().then(async ({ app, doc }) => { writeFileSync('openapi.json', JSON.stringify(doc, null, 2)); await app.close(); console.log('openapi.json ok'); });
