import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { deriveProjectFields } from '../src/services/projectDerivedFields.js';

assert.equal(env.embeddingProvider, 'transformers', 'Set EMBEDDING_PROVIDER=transformers before running this check.');
const description = 'The campus energy dashboard tracks electricity readings from smart meters. Students use campus electricity readings to identify energy waste. Facilities teams review electricity readings to investigate usage spikes. The launch posters use purple ink.';
const summaryWordLimit = 14;
const result = await deriveProjectFields(description, { summaryWordLimit, requiredEmbeddingModel: env.embeddingModel });

assert.equal(result.embeddingModel, env.embeddingModel, 'The configured transformer could not generate embeddings.');
assert.ok(result.descriptionEmbedding.some((value) => value !== 0), 'Expected a nonzero embedding.');
assert.ok(result.descriptionSummary.split(/\s+/).length <= summaryWordLimit, 'The summary exceeded its word budget.');
assert.ok(description.includes(result.descriptionSummary), 'Expected the summary to use a sentence from the original description.');
assert.match(result.descriptionSummary, /electricity readings/);
console.log(`${result.embeddingModel} (${result.descriptionEmbedding.length} dimensions)`);
console.log(result.descriptionSummary);
