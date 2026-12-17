# CYCLE 6: MODEL-AWARE PROMPT OPTIMIZATION PRE-REGISTRATION
## Pre-Registered Experimental Protocol for 1,080-Generation Benchmark

**Document:** `docs/CYCLE_6_PRE_REGISTRATION.md`  
**Experiment ID:** `CYCLE-6-MODEL-AWARE-PROMPT-OPTIMIZATION-V1`  
**Date:** 2026-08-17  
**Baseline Git Commit:** `ce01b7dc2d0b1c1d382c8404c1f6f7ab7ce5090c`  
**Frozen Scenario Manifest SHA-256:** `abe8f8c0f723096a78ec879d07bec3df88f9e7d081cdf62c064c6f396c4b3162`  
**Hardware Invariant:** NVIDIA GeForce RTX 5060 Laptop GPU ($8\text{ GB GDDR6}$)  
**Total Inferences:** $120 \text{ scenarios} \times 3 \text{ models} \times 3 \text{ conditions} = \mathbf{1,080 \text{ genuine model generations}}$

---

## 1. RESEARCH QUESTION
> *"Can the same verified knowledge architecture produce better model-generated engineering decisions when only the prompt presentation layer is adapted to the characteristics of each foundation model?"*

---

## 2. INVARIANTS (STRICTLY PRESERVED)
The following components are strictly frozen and will not be modified before or during the benchmark:
- Knowledge book corpus & 89 chunks
- 14 verified principles & provenance
- Dual retrieval engine & BM25 parameters
- Safety policies, capability execution boundaries, and no-delete protections
- Scoring rubric & criteria definitions
- Frozen 120-scenario dataset wording
- Model weights, digests, and temperature ($0.2$)

---

## 3. RETRIEVAL EQUIVALENCE RULE
For every scenario:
1. `searchKnowledgeDual` is executed **exactly once**.
2. The complete retrieval package is hashed (`retrievalPackageHash`).
3. That identical package is passed to Condition A, Condition B, and Condition C.
4. **Invariant Assertion:** `retrievalHash(A) === retrievalHash(B) === retrievalHash(C)`. If any differ, the benchmark terminates immediately.

---

## 4. EXPERIMENTAL CONDITIONS
1. **Condition A (Baseline Control):** Raw retrieved passages only. No principles, no cognitive formatting.
2. **Condition B (Standard DevOpsLocalPilot Grounding):** Standard rigid 7-step engineering template (`[PROBLEM]`, `[PRINCIPLE]`, `[SOURCE FACT]`, `[RECOMMENDATION]`, `[TRADEOFF]`, `[VERIFICATION]`).
3. **Condition C (Model-Aware Grounding):** Same verified knowledge and principles presented through model-tailored framing:
   - **Qwen 2.5 Coder:** Explicit structured contract without conversational fluff.
   - **LLaMA 3.1:** Fluent narrative guidance integrating principles without rigid bracket tags.
   - **DeepSeek-R1 Distill:** Explicit structure separating internal analysis from final concise markdown recommendations, with expanded token budget ($850$ tokens).

---

## 5. PRE-REGISTERED HYPOTHESES
- **H1:** Condition B improves decision quality over Condition A across the pooled benchmark.
- **H2:** Condition C improves decision quality over Condition B for at least one model.
- **H3:** Model-aware prompt adaptation produces a statistically significant improvement for LLaMA 3.1 relative to Condition B.
- **H4:** Model-aware prompt adaptation preserves or improves Qwen 2.5 Coder performance.
- **H5:** Model-aware prompt adaptation improves DeepSeek-R1 performance with expanded output budget (850 tokens).
- **H6:** Any observed Condition C improvement is attributable to prompt presentation rather than differing knowledge retrieval.

---

## 6. PRE-FLIGHT INTEGRITY & HARD SCORER SENSITIVITY GATES
Before executing the live generation matrix, the runner must pass:
1. Manifest SHA-256 verification.
2. Synthetic text sensitivity test (`Ideal > Generic > Nonsense > Empty == 0`).
3. Retrieval equivalence check.
4. Model digest and tag verification.
