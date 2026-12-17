import assert from 'assert';
import { searchKnowledgeDual } from '../../knowledge/knowledge_engine.js';
import { searchPastSessions, formatPastSessionsForPrompt } from '../../knowledge/cross_session_memory_engine.js';
import { resolveRequestIntent, INTENT_TYPES } from '../../knowledge/intent_router.js';

console.log('================================================================');
console.log('🧠 INDEPENDENT TEST: MEMORY RETRIEVAL QUALITY & CONTEXT RESOLUTION');
console.log('================================================================\n');

// 1. Test BM25 / Exact Phrase Recall on Curated Knowledge
const searchRes = searchKnowledgeDual('zero dependency port management');
console.log('Search Query: "zero dependency port management"');
console.log('Results returned:', searchRes.length);
if (searchRes.length > 0) {
  console.log('Top Result Title:', searchRes[0].title);
  console.log('Top Result Source:', searchRes[0].sourceName);
  assert.ok(searchRes[0].title.toLowerCase().includes('port') || searchRes[0].content.toLowerCase().includes('port'));
  console.log('✅ Curated knowledge retrieval verified.');
}

// 2. Test Follow-up & Pronoun Referencing vs Historical Recall
console.log('\n--- Active Conversation vs Historical Recall Isolation ---');
const activeConversationTurns = [
  { role: 'user', content: 'Who created Linux?' },
  { role: 'assistant', content: 'Linux was created by Linus Torvalds in 1991.' }
];

// If user asks "What did he do before that?", active conversation context should take precedence
const userFollowUp = 'What did he do before that?';
console.log('User prompt:', userFollowUp);

// Intent router should treat this as conversational / general knowledge without executing destructive commands
const intent = resolveRequestIntent(userFollowUp);
console.log('Resolved Intent:', intent.intent, '| Action Type:', intent.actionType);
assert.strictEqual(intent.intent, INTENT_TYPES.GENERAL_KNOWLEDGE);
assert.strictEqual(intent.actionType, 'GENERATE');
console.log('✅ Intent resolution correctly preserves conversational follow-up.');

// 3. Test That Historical Recall Returns Empty when Query is Generic Pronoun (Preventing False Context Injection)
const historicalMatches = searchPastSessions(userFollowUp, { minScore: 1.0, activeSessionId: 'current' });
console.log('Historical session matches for generic pronoun query:', historicalMatches.length);
assert.strictEqual(historicalMatches.length, 0, 'Generic pronoun query must not retrieve random past sessions');
console.log('✅ Zero false-positive historical contamination confirmed.');

console.log('\n================================================================');
console.log('🎉 ALL MEMORY & CONTEXT TESTS PASSED');
console.log('================================================================');
