import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import {
  buildKnowledgeIndex,
  searchKnowledge,
  getKnowledgeStatus,
  discoverSources
} from '../knowledge/knowledge_engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const SKILLS_DIR = path.join(rootDir, '.agents', 'skills');
const KNOWLEDGE_DATA_DIR = path.join(rootDir, 'knowledge', 'data');

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'status';

  if (command === 'ingest') {
    console.log('============================================================');
    console.log('📚 DEVOPSLOCALPILOT — LOCAL O\'REILLY KNOWLEDGE BASE INGESTION');
    console.log('============================================================');
    console.log(`Source Directory: ${SKILLS_DIR}`);
    console.log(`Data Directory:   ${KNOWLEDGE_DATA_DIR}\n`);

    const result = await buildKnowledgeIndex(SKILLS_DIR, KNOWLEDGE_DATA_DIR);

    console.log('--- INGESTION REPORT ---');
    console.log(`Documents discovered: ${result.stats.discovered}`);
    console.log(`Documents processed:  ${result.stats.processed}`);
    console.log(`Documents skipped:    ${result.stats.skipped}`);
    console.log(`Documents changed:    ${result.stats.changed}`);
    console.log(`Chunks created:       ${result.stats.chunksCreated}`);
    console.log(`Errors:               ${result.stats.errors}`);
    console.log('============================================================\n');
  } else if (command === 'status') {
    const status = getKnowledgeStatus(KNOWLEDGE_DATA_DIR);
    console.log('============================================================');
    console.log('📚 O\'REILLY KNOWLEDGE BASE STATUS');
    console.log('============================================================');
    console.log(`Indexed:         ${status.indexed ? 'YES' : 'NO'}`);
    console.log(`Total Documents: ${status.totalDocuments}`);
    console.log(`Total Chunks:    ${status.totalChunks}`);
    console.log(`Indexed Terms:   ${status.indexedTerms}`);
    console.log(`Last Indexed:    ${status.lastIndexed || 'Never'}`);
    console.log('============================================================');
  } else if (command === 'search') {
    const query = args.slice(1).join(' ') || 'Kubernetes deployment pattern';
    console.log(`Searching Knowledge Base for: "${query}"...\n`);
    const results = searchKnowledge(query, { topK: 5, minScore: 1.0 }, KNOWLEDGE_DATA_DIR);
    console.log(`Found ${results.length} relevant chunks:\n`);
    results.forEach((r, i) => {
      console.log(`--- [RESULT ${i + 1}] (Score: ${r.score}) ---`);
      console.log(`Book:    ${r.bookTitle}`);
      console.log(`Author:  ${r.author}`);
      console.log(`Section: ${r.section}`);
      console.log(`Source:  ${r.source}`);
      console.log(`Snippet: ${r.content.substring(0, 180).replace(/\n/g, ' ')}...\n`);
    });
  } else if (command === 'test') {
    console.log('Running quick search tests...');
    const queries = [
      'AWS CDK constructs L1 L2 L3',
      'Kubernetes lifecycle sidecar container',
      'Cloud FinOps cost optimization reserved instances',
      'What is the capital of France?' // Negative test
    ];

    for (const q of queries) {
      const res = searchKnowledge(q, { topK: 3, minScore: 2.5 }, KNOWLEDGE_DATA_DIR);
      console.log(`Query: "${q}" -> ${res.length} matches (Top Score: ${res[0] ? res[0].score : 'N/A'})`);
    }
  } else {
    console.log(`Unknown command: ${command}`);
    console.log('Usage: node scripts/knowledge_cli.js [ingest|status|search|test]');
  }
}

main().catch(err => {
  console.error('Fatal CLI error:', err);
  process.exit(1);
});
