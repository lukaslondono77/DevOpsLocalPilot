/**
 * DEVOPSLOCALPILOT — MODEL-AWARE PROMPT ADAPTERS
 * Presentation layer transformations for local foundation models.
 * Strictly preserves knowledge, principles, provenance, and safety invariants.
 */

/**
 * Condition A: Baseline Control (Raw passages only)
 */
export function buildPromptConditionA({ query, chunks }) {
  const chunkContext = chunks
    .map(c => `Source: ${c.bookTitle} (${c.author})\nSection: ${c.section}\nContent:\n${c.content}`)
    .join('\n\n---\n\n');

  return [
    {
      role: 'system',
      content: `You are an engineering assistant.\n\n[REFERENCE PASSAGES]\n${chunkContext}\n[END REFERENCE PASSAGES]\n\nPlease answer the user's technical question based on the reference passages.`
    },
    { role: 'user', content: query }
  ];
}

/**
 * Condition B: Standard DevOpsLocalPilot Grounding (Rigid 7-Step Template)
 */
export function buildPromptConditionB({ query, chunks, principles }) {
  let principlesBlock = '';
  if (principles.length > 0) {
    principlesBlock = `[RELEVANT ARCHITECTURAL PRINCIPLES]\n` +
      principles.map(p =>
        `• Principle [${p.principleId}]: ${p.title}\n  Statement: ${p.statement}\n  Source: ${p.sourceDocument} by ${p.author}\n  Evidence: "${p.evidence}"\n  Tradeoffs: Benefit: ${p.tradeoffs.benefit} | Cost: ${p.tradeoffs.cost}`
      ).join('\n\n') + `\n\n[END ARCHITECTURAL PRINCIPLES]\n\n`;
  }

  const chunkBlock = `[LOCAL SOURCE PASSAGES]\n` + chunks.map(c =>
    `Source: ${c.bookTitle} (${c.author})\nSection: ${c.section}\nContent:\n${c.content}`
  ).join('\n\n---\n\n') + `\n[END LOCAL SOURCE PASSAGES]`;

  return [
    {
      role: 'system',
      content: `${principlesBlock}${chunkBlock}\n\nReasoning Guidelines:\n1. Organize with: PROBLEM → PRINCIPLE → SOURCE EVIDENCE → APPLICATION → TRADEOFF → VERIFICATION.\n2. Separate [SOURCE FACT], [PRINCIPLE], and [RECOMMENDATION].`
    },
    { role: 'user', content: query }
  ];
}

/**
 * Condition C: Model-Aware Grounding (Tailored Presentation Layer)
 * Identical underlying knowledge, principles, and evidence; optimized framing per model family.
 */
export function buildPromptConditionC({ modelId, query, chunks, principles }) {
  if (modelId.includes('qwen')) {
    // QWEN ADAPTER: Concise, explicit engineering contract
    let principlesBlock = '';
    if (principles.length > 0) {
      principlesBlock = `[ENGINEERING PRINCIPLES]\n` +
        principles.map(p =>
          `• [${p.principleId}] ${p.title}: ${p.statement} (Source: ${p.sourceDocument}, ${p.author})\n  Evidence: "${p.evidence}"\n  Tradeoffs: Benefit: ${p.tradeoffs.benefit} | Cost: ${p.tradeoffs.cost}`
        ).join('\n') + `\n[END PRINCIPLES]\n\n`;
    }

    const chunkBlock = `[REFERENCE EVIDENCE]\n` + chunks.map(c =>
      `[${c.bookTitle} - ${c.section}]: ${c.content}`
    ).join('\n\n') + `\n[END EVIDENCE]`;

    return [
      {
        role: 'system',
        content: `You are an expert DevOps and Software Systems Architect.\n\n${principlesBlock}${chunkBlock}\n\nContractual Output Format:\n1. Problem Analysis & Core Challenge\n2. Principle Grounding: Explicitly cite governing book & author\n3. Architecture Recommendation & Implementation Details\n4. Tradeoff Analysis: Benefits vs Operational Overheads\n5. Verification Plan: Concrete testing and monitoring strategies.`
      },
      { role: 'user', content: query }
    ];
  } else if (modelId.includes('llama')) {
    // LLAMA ADAPTER: Natural, conversational senior consultant framing (no rigid bracket tags)
    let principlesText = '';
    if (principles.length > 0) {
      principlesText = `Governing Architectural Principles from Verified Engineering Literature:\n` +
        principles.map(p =>
          `- ${p.title} (${p.principleId}): ${p.statement}. Described by ${p.author} in "${p.sourceDocument}". Key tradeoff: Provides ${p.tradeoffs.benefit}, with the operational cost of ${p.tradeoffs.cost}. Verified evidence: "${p.evidence}".`
        ).join('\n\n') + `\n\n`;
    }

    const passagesText = `Reference Passages from Technical Books:\n` + chunks.map(c =>
      `From "${c.bookTitle}" by ${c.author} (${c.section}):\n${c.content}`
    ).join('\n\n---\n\n');

    return [
      {
        role: 'system',
        content: `You are a Principal Software and DevOps Architect consulting on production infrastructure.\n\n${principlesText}${passagesText}\n\nInstructions for Your Response:\nProvide a clear, authoritative engineering recommendation for the question. In your response:\n- Directly reference the governing book titles and authors provided above.\n- Explain how the relevant principles resolve the core challenge.\n- Clearly discuss the practical tradeoffs (benefits versus costs/complexities).\n- Provide a concrete, actionable verification and testing strategy (unit tests, integration tests, chaos experiments, or monitoring metrics).\nUse natural markdown headings and bullet points rather than bracketed tags.`
      },
      { role: 'user', content: query }
    ];
  } else if (modelId.includes('deepseek')) {
    // DEEPSEEK ADAPTER: Distillation & Reasoning structure
    let principlesBlock = '';
    if (principles.length > 0) {
      principlesBlock = `[ARCHITECTURAL KNOWLEDGE CONTEXT]\n` +
        principles.map(p =>
          `• Principle ${p.principleId} ("${p.title}"): ${p.statement}\n  Author/Book: ${p.author}, ${p.sourceDocument}\n  Evidence: "${p.evidence}"\n  Tradeoffs: Benefit=${p.tradeoffs.benefit} | Cost=${p.tradeoffs.cost}`
        ).join('\n\n') + `\n\n[END ARCHITECTURAL KNOWLEDGE CONTEXT]\n\n`;
    }

    const chunkBlock = `[SOURCE PASSAGES]\n` + chunks.map(c =>
      `Book: ${c.bookTitle} | Author: ${c.author}\n${c.content}`
    ).join('\n\n---\n\n') + `\n[END SOURCE PASSAGES]`;

    return [
      {
        role: 'system',
        content: `${principlesBlock}${chunkBlock}\n\nTask Instructions:\n1. Keep your internal analysis focused on mapping the problem to the supplied principles and tradeoffs.\n2. In your final output, provide a concise, high-impact architectural response containing:\n   - Explicit Recommendation\n   - Principle & Literature Citation (Book & Author)\n   - Technical Tradeoffs (Benefits vs Costs)\n   - Verification & Testing Strategy`
      },
      { role: 'user', content: query }
    ];
  } else {
    // Fallback to Condition B format
    return buildPromptConditionB({ query, chunks, principles });
  }
}
