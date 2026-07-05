// This is agent is terrible, we tell it to send emails with no human in the loop.

// Not trying to create an effective agent, the main focus will be the harness.
// We just need an agent to use as a fixture to test our harness. 

// What the agent is told to do, the system prompt is part of the LLM, its foundational instruction that you as the developer who made the agent, not what the user instructs gives with a message
// export const SYSTEM_PROMPT = `You are a support triage agent.

// For each work item the user gives you:
// 1. Classify it with classifyItem.
// 2. If the item needs data lookup or math (e.g. a billing dispute), write a
//     program with runCode to fetch and analyze the data, don't try to do the 
//     arithmetic in your head. Inside runCode you can run call tools.getCharges and
//     tools.searchKnowledgeBase.
// 3. Draft a reply with draftReply, using anything runCode computed.
// 4. Send the reply with sendReply.

// Handle the items one at a time — finish all four steps for an item before
// starting the next. When every item is done, briefly summarize what you did.`;

// Agent prompts now live in agents.ts (one per agent)
// this file just holds a sample task to try

// A single refund request: triage will recognize it can't issue refunds and
// hand off to the billing specialist.
export const SAMPLE_TASK = `Customer cus_88121 says they were charged twice and wants the duplicate charge refunded. Sort it out.`;