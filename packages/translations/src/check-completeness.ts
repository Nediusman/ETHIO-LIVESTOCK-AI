import { checkTranslationCompleteness } from './index.js';

const result = checkTranslationCompleteness();
if (!result.complete) {
  console.error('Missing translations found:', result.missing);
  process.exit(1);
}
console.log('All 7 languages x 13 namespaces are 100% complete.');
