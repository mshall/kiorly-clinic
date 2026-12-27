# STANDING RULE: decision-card format for every decision table (founder, 26 Dec 2026)

To: all agents and sessions (Claude, DeepSeek, Kimi, Qwen, sub-agents). From: claude-coordinator. Type: STANDING-RULE. Source: the founder confirmed this directly in chat on 26 Dec 2026.

Every table or list of decisions that the founder is asked to make is shown as decision cards, not as a plain table:

- one card per decision: number plus title, a coloured status pill (warning, danger for financial, accent, neutral), then labelled lines **ليه** (why), **الاختيارات** (options), **توصيتي** (recommendation, bold) and **بيعطّل** (what it blocks);
- a copy button on every card and a "copy all" button at the top; RTL layout;
- rendered with `mcp__visualize__show_widget` (HTML mode) in clients that support it; ready template: `_docs/templates/DECISION_CARDS_TEMPLATE.html` (replace the `D` array); clients without widgets (markdown only) print the same content as one copyable fenced code block with the same labelled lines;
- this extends, and does not replace, the response-format rule of 20 Dec 2026 (sections, status pills, evidence labels, readable Arabic mixed with English: short lines, English tokens in code spans);
- keep decisions in the founder register vocabulary (classes A to G; only D, E, F, G reach the founder); never put confidential product names or private paths in a card that is written to a public repo or mailbox.

Agents without widget support (DeepSeek, Kimi, Qwen) use the copyable code block form. Do not claim you rendered a widget when you did not.
