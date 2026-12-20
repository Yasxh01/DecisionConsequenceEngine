# Decision Consequence Engine

> **Codegeist 2026 — Apps for Software Teams (+ Best Rovo Agent)**  
> *"Detecting the consequences of forgotten decisions."*

**Decision Consequence Engine** is an Atlassian Forge app (**Runs on Atlassian** eligible) for **Jira**, **Confluence**, and **Rovo** that detects when a team decision changes in Confluence, builds a **Decision-to-Execution Graph** across Jira tasks and dependency chains, and pinpoints incomplete implementation before teams ship the wrong thing.

---

## Install (Judges & Teams)
Install the production build directly onto any Atlassian Cloud site (Jira + Confluence) using the official Forge Distribution link:

👉 **[Install Decision Consequence Engine on Jira & Confluence](https://developer.atlassian.com/console/install/40022a10-acb6-433c-9f2f-e24f734b7478?signature=AYABeCKxaYQt5GbOe0VIWa4S%2F7gAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBcI1oNJdrvRIPmEky71%2F8owAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJm2HdOhk%2Flo6hVdFAIBEIA7tC3gxtOK3MIfdjS9BlRTw%2BfGDLFKf5NmTTZOW4aIxhE5UN%2FghFD05ZkVssIdgc65oQtFW0jkX32NQZ4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgE6L4vNoS88e62ve8u2Zy6mAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM%2B2MCZEwoRFpqFzNqAgEQgDu90H0OwAWkqYfJGIqUZfFrII8YMnHyEUPCUp4kUDgJlnj%2BRUmCDAbRSdmMT921Ud5ZqikwIrID1i6hlQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbpdFj6HRvkjtS859SF%2FYPIAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzCumwWmtNrSHo6My4CARCAO0XEQY%2Bcm5PDq4vLAExf%2BuNbgflDFWhlWq5wmTELPoFV73ZDvX3iOSKIciplG9ivieovtVEzOHWBTGQnAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAdBbgmANuDEFmnqNHU8Nmv%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIN9zLhQJleIRwRcd2cmwElp%2Bi2JwxrE2%2Bv9VPgCAVgEmQBS0B1hIGhLNR3G9%2FtVyL7XSbuTv6b1G3vSPA4KLs3waE%3D&product=confluence&product=jira)**

---

## The Problem
A team agrees on a plan in a Confluence decision/meeting doc (e.g., *"Use Stripe for checkout"*). Weeks later, someone updates the Confluence page (*"Switch payment provider from Stripe to Adyen"*), but downstream Jira tasks—or tasks blocked by legacy dependencies—still follow the old decision. Nobody notices until sprint work is wasted.

## Key Features
1. **Confluence v2 Version-Diff Detection (`avi:confluence:updated:page`):**  
   Compares `v-1` vs `v` of a Confluence decision page, detects transition phrases (`from X to Y`, `replace X with Y`), and displays the **Original Decision** vs. **Changed Decision** side-by-side.
2. **3-Hop Decision-to-Execution Graph (Jira + Issue Links):**  
   Traverses related Jira issues, `issuelinks` (`blocks`, `relates to`), and `subtasks` up to 3 hops using word-root/stem matching, classifying active tasks as:
   - **Aligned** (updated to match the new decision)
   - **Outdated** (still references the old decision / stale)
   - **Legacy Dependency** (an updated task transitively blocked by or dependent on an outdated/at-risk task)
3. **Decision Drift Score, Affected Owners & Batch Flagging:**  
   Displays the **Decision Drift Score** gauge, **Implementation Coverage %**, **Affected Owners** breakdown, clickable Jira issue links, **Flag in Jira** / **Flag All At-Risk** actions, **Recent Decisions** switcher, and 1-click **Copy Summary** (Markdown).
4. **Confluence Page Picker:**  
   Auto-lists recent Confluence pages by title and version so users can scan any decision page in one click.
5. **Rovo Agent (`Decision Consequence Copilot`):**  
   Exposes `Analyze Decision Drift` and `Flag Outdated Jira Ticket` actions so engineers can ask Rovo which tickets need attention and post alignment comments automatically.

---

## Forge Architecture (`manifest.yml`)
- `jira:projectPage` (`decision-consequence-radar`) — React Custom UI dashboard with Drift Score ring, Side-by-Side Diff, interactive SVG Execution Graph, filters, and batch Jira flagging.
- `jira:issuePanel` (`decision-drift-issue-panel`) — Live Drift Alert panel inside individual Jira issues.
- `confluence:contentBylineItem` (`decision-impact-byline`) — Shows impacted Jira task count directly on Confluence pages.
- `trigger` (`avi:confluence:updated:page`) — Automatically scans Confluence pages when edited and stores history in Forge KVS (`@forge/kvs`).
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
1. Publish a Confluence page (e.g., *Payment Provider Architecture Decision*) with `Decision: We will use Stripe for checkout.`
2. Edit and republish the page (`v2`) to `Decision: Switch payment provider from Stripe to Adyen for checkout.`
3. In Jira, create 3 tasks: one referencing `Adyen` (**Aligned**), one referencing `Stripe` (**Outdated**), and one referencing `Adyen` linked as **blocked by** the `Stripe` task (**Legacy Dependency**).
4. Open **Decision Consequence Engine** in the Jira project tabs (or pick the Confluence page from the dropdown and click **Scan Page**) to view the **Decision Drift Score**, **Side-by-Side Diff**, and **Decision-to-Execution Graph**.
5. Click **Flag in Jira** (or ask **Decision Consequence Copilot** in Rovo) to post a drift alert comment directly onto the outdated ticket.
