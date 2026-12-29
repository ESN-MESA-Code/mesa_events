// The calculator's question in the guide. Its answer comes from the rules in
// force, so it stays right when Finance changes a rate.
import { findRule, ruleText, suggestAmount, type Rule } from "@/lib/reimbursement";
import type { Ask } from "./types";

const PAID = 1450;

/** "A helper paid €14.50 for a ticket at a standard event": the calculator's first example. */
export function ticketQuestion(rules: Rule[]): Ask {
  const rule = findRule(rules, "standard", "ticket");
  const answer = rule ? suggestAmount({ rule, role: "helper", amountCents: PAID }).suggestedCents / 100 : 0;
  const why = rule ? `The rule: ${ruleText(rule, "helper")}.` : "MESA doesn't pay back tickets at a standard event.";
  return {
    kind: "number",
    question: `You helped at a standard event and paid €${(PAID / 100).toFixed(2)} for your ticket. How much do you get back?`,
    unit: "€",
    answer,
    right: `Right. ${why}`,
    hint: "Set the calculator to a helper's ticket at a standard event.",
  };
}
