import { generateText } from "ai";
import type { ModelMessage } from "ai";
import {model} from "./model";


// Compact once the recent turns window grows past MAX_CONTEXT_TOKENS
// peeling the oldest turns into the summary until it's back under kEEP_CONTEXT_TOKENS.
// Token budget, not turn count is what actually drives context bloat, and it holds up even when the model batches many tool calls into one turn.
// Token on average are 4 characters (depends on the encoder of the model)
export const MAX_CONTEXT_TOKENS = 500;
export const KEEP_CONTEXT_TOKENS = 200;

// Wouldn't do this in production, ideally would use the same tokenizor that the models use.
// tiktoken is a great one for python, couldnt find a good one so im estimating.
export function estimateTokens(messages: ModelMessage[]): number {
    const chars = messages.reduce(
        (n, m) =>
            n + (typeof m.content === "string" ? m.content.length : JSON.stringify(m.content).length),
        0,
    );
    return Math.ceil(chars / 4)
}

// Three diffrent things
// - History: everything that happened, the durable event log
// - State: a running SUMMARY of older turns (compacted working memory)
// - Context: what a model actually sees THIS turn, assembled on demand.

// buildContext hydrates the context: the system prompt, the pinned task, the summary of old work, and the only most recent turns verbatim.
export function buildContext(systemPrompt: string,task: string, summary: string, turns: ModelMessage[][]): ModelMessage[] {
    const context: ModelMessage[] = [
        { role: "system", content: systemPrompt }, // the CURRENT agents prompt
        { role: "user", content: task}, // the goal is pinned, never summarized away
    ];

    if(summary) {
        context.push({ role: "system", content: `Summary of earlier work so far:\n${summary}` }); // bad practice using 2 system msgs
        // context[0].content += `Summary of earlier work so far:\n${summary}`;
    }
    for (const turn of turns) context.push(...turn); // recent turns, verbatim
    return context;
}


// Compress old turns into running summary.
// This is an LLM call, so in the runtime it's wrapped in a DBOS step, the summary is checkpointed and a crash won't resummarize.
export async function summarize(oldTurns: ModelMessage[][], priorSummary: string): Promise<string> {
    const transcript = oldTurns.flat().map((m) => `${m.role}: ${typeof m.content === "string" ? m.content : JSON.stringify(m.content)}`).join("\n").slice(0,6000)

    const {text} = await generateText({
        model, messages: [
            {
                role: "system",
                content:
     "You compress an agent's work log into a short running summary. Preserve concrete facts: item ids, categories, draft ids, amounts, and what was already sent. Be terse.",
      },
      {
        role: "user",
        content: `Prior summary:\n${priorSummary || "(none)"}\n\nFold in this newer work:\n${transcript}\n\nReturn the updated summary.`,
      },
    ],
  });
  return text;
}