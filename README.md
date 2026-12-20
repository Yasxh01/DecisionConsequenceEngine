# Decision Consequence Engine

> **Codegeist 2026 — Apps for Software Teams**  
> *"Detecting the consequences of forgotten decisions."*

**Decision Consequence Engine** is an Atlassian Forge app (for **Jira**, **Confluence**, and **Rovo**) that detects when a team decision changes in Confluence, builds a **Decision-to-Execution Graph** across Jira tasks and dependencies, and pinpoints incomplete implementation before teams ship the wrong thing.

---

## The Problem
A team agrees on a plan in a Confluence decision/meeting doc (e.g., *"Use Stripe for checkout"*). Weeks later, someone updates the Confluence page (*"Switch payment provider to Adyen"*), but downstream Jira tasks—or tasks blocked by legacy dependencies—still follow the old decision. Nobody notices until sprint work is wasted.

## What Decision Consequence Engine Does
1. **Confluence Version-Diff Detection (`avi:confluence:updated:page`):**  
   Compares `v-1` vs `v` of a Confluence decision page and displays the **Original Decision** vs. **Changed Decision** side-by-side.
2. **Decision-to-Execution Graph (Jira + Issue Links):**  
   Traverses related Jira issues, `issuelinks` (`blocks`, `relates to`), and `subtasks` to classify active tasks as:
   - **Aligned** (updated to match the new decision)
   - **Outdated** (still references the old decision / stale)
   - **Legacy Dependency** (an updated task still blocked by or dependent on an outdated task)
3. **Decision Drift Score & Implementation Coverage:**  
   Quantifies how much active execution has drifted from the latest decision, with evidence and one-click **Flag in Jira** alerts.
4. **Rovo Agent (`Decision Consequence Copilot`):**  
   Exposes `Analyze Decision Drift` and `Flag Outdated Jira Ticket` actions so engineers can ask Rovo which tickets need attention and post alignment comments automatically.

---

## Architecture (`manifest.yml`)
- `jira:projectPage` (`decision-consequence-radar`) — Full React Custom UI dashboard with Drift Score, Side-by-Side Diff, SVG Execution Graph, and one-click Jira flagging.
- `jira:issuePanel` (`decision-drift-issue-panel`) — Live Drift Alert panel inside individual Jira issues.
- `confluence:contentBylineItem` (`decision-impact-byline`) — Shows impacted Jira task count directly on Confluence pages.
- `trigger` (`avi:confluence:updated:page`) — Automatically scans Confluence pages when edited.
- `rovo:agent` + `action` — `Decision Consequence Copilot` with `analyze-decision-drift` and `flag-outdated-ticket`.

---

## Local Development & Deployment
```bash
# Install backend & UI dependencies
npm install
cd static/main && npm install && npm run build
cd ../..

# Validate, deploy, and install
forge lint
forge deploy
forge install -s <your-site>.atlassian.net -p jira
forge install -s <your-site>.atlassian.net -p confluence
```

## Judge Testing Guide
1. Publish a Confluence page (e.g., *Payment Architecture Decision*) with `Decision: Use Stripe for checkout.`
2. Edit and republish the page to `Decision: Switch payment provider from Stripe to Adyen.`
3. In Jira, create 3 tasks: one referencing `Adyen` (Aligned), one referencing `Stripe` (Outdated), and one referencing `Adyen` linked as **blocked by** the `Stripe` task (Legacy Dependency).
4. Open **Decision Consequence Engine** in the Jira project sidebar (or enter the Confluence Page ID and click **Scan Page**) to view the **Decision Drift Score**, **Side-by-Side Diff**, and **Decision-to-Execution Graph**.
