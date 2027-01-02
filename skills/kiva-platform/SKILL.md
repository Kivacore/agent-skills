---
name: kiva-platform
description: Architecture and building-blocks reference for the KIVACORE platform — what the platform is made of (apps, data sources, fields, enumerations, custom queries, automations) and how the pieces fit together. Use when you need conceptual context about how KIVA works, what its building blocks and capabilities are, or to decide which dedicated skill to use for a task. This is the conceptual map and router; hands-on how-to lives in the dedicated design / CLI / API skills it points to (data sources, automations, agents, AI tools, templates, webforms, ACL, querying, the CLI, and the REST API).
---

# KIVACORE Platform

KIVA is an AI-native Backend Platform as a Service (BPaaS) for building B2B web/mobile apps, client portals, internal tools, AI agents, chatbots, and integrations — without building backend infrastructure from scratch. This skill is the **architecture map**: the building blocks, how they fit, and which dedicated skill owns each how-to.

## Core Building Blocks

The platform is composed of building blocks that compose into apps:

- **Apps** — Top-level containers that group data sources, automations, agents, and custom queries into a deployable unit.
- **Data Sources** — Structured collections of records with typed schemas. Four types: simple, advanced, external (connected DBs/APIs), and system (pre-built). Every data source — internal or external — is exposed through one unified CRUD endpoint.
- **Fields** — 45+ field types defining each data source's schema: text, numbers, dates, selections, relations, files, formulas, nested data, and more.
- **Enumerations** — Reusable option sets for selection fields (color, icon, ordering).
- **Custom Queries** — SQL-based analytics templates with variable interpolation, runtime filters, and multi-database targeting.
- **Automations** — Event-driven workflows: triggers (record changes, schedule, webhook, email, webform, button) → action-node chains (email, notifications, record ops, approvals, HTTP, AI, scripts).
- **Approval & Input Requests** — An automation step that asks people to approve something or fill in fields, waits for the first answer, and continues with it.

Detailed building-block specifications: [references/core-building-blocks.md](references/core-building-blocks.md).

## Which skill for which task

This skill holds the *concepts*. For doing the work, use the dedicated skill:

| To… | Use skill |
|---|---|
| Design a data source (schema, fields, relations, enums, access) | **kiva-data-source-design** |
| Create an app, or share a finished app with other accounts (its data sources, automations, roles, agents, default records) | **kiva-create-app** |
| Build an automation (triggers + action-node graph) | **kiva-automation-design** |
| Ask people for an approval or for data in a process, or show and answer those requests in an app | **kiva-automation-design** (`references/approval-and-input-requests.md`) |
| Build a custom AI agent + its sub-resources | **kiva-agent-design** |
| Author AI tools the system base agent ("Kiva Agent") calls | **kiva-app-ai-tools** |
| Design an email template | **kiva-email-template-design** |
| Design an HTML/PDF print/report template | **kiva-print-pdf-template-design** |
| Build a public webform that collects submissions into records | **kiva-webform-design** |
| Design a data source's record create/edit/view form (grid, sections, conditional rules) | **kiva-dynamic-form-design** |
| Configure tenant ACL (roles, hierarchy units, role rules) | **kiva-acl-design** |
| Work with docbooks, docs and doc comments (`kiva docspace`) | **kiva-docbooks-api** |
| Discover & call third-party integrations/connectors (`kiva connect`) | **kiva-integrations-and-connectors** |
| Read or act on the user's own mail, calendar, files and chats (Microsoft 365, Google Workspace) | **kiva-microsoft-google-workspace** |
| Query/CRUD data, write filters/formulas, build query payloads | **kiva-api-dev** |
| Write DSQL (logical SQL) queries, or natural-language `dsql ask` | **kiva-dsql-query-design** |
| Drive everything from the terminal (auth, ds, studio, automation, agent, …) | **kiva-cli-app** |
| Build a React app on KIVA (collections, grids, forms) | **kiva-app-dev-react**, **kiva-data-grid-page-design**, **kiva-record-detail-form-design** |

**kiva-data-grid-page-design** and **kiva-record-detail-form-design** are not part of this repo. They come from `kivacore/design-skills`: install them with `npx skills add kivacore/design-skills`, if the user agrees. Without them, use **kiva-app-dev-react**.

## Capability areas (concepts)

### Querying & Data Operations

Unified query engine: column selection, 50+ filter operators, aggregations, formulas, pivots, child queries, full-text search; full CRUD with bulk ops, comments, and attachments; plus a read-only logical SQL endpoint (DSQL) over `appSlug.dataSourceSlug` tables. Concept overview: [references/querying-and-data-operations.md](references/querying-and-data-operations.md).
→ Query payloads & formulas: **kiva-api-dev**. DSQL (logical SQL, `dsql ask`): **kiva-dsql-query-design**. Terminal querying: **kiva-cli-app**.

### AI Capabilities

AI agent builder with tool binding, knowledge bases, MCP servers, 18+ model providers, agent chaining, task scheduling, persistent memory, chat integrations, and evaluation metrics. Concept overview: [references/ai-capabilities.md](references/ai-capabilities.md).
→ Build agents: **kiva-agent-design**. Author the tools Kiva Agent calls: **kiva-app-ai-tools**.

### Automation & Workflows

Event-driven automation engine: trigger types and action-node types, conditional flows, action chains, approval and input requests that wait for a person's answer, archiving. Concept overview: [references/automation-and-workflows.md](references/automation-and-workflows.md).
→ Build automations: **kiva-automation-design**.

### Authentication & Multi-Tenancy

OAuth2 flows (PKCE, Client Credentials, Device Code), scope-based permissions, tenant isolation, role-based and record-level ACL, React auth helpers, and the client portal. Concept overview: [references/auth-and-multi-tenancy.md](references/auth-and-multi-tenancy.md).
→ Configure ACL: **kiva-acl-design**. OAuth in app code: **kiva-api-dev**.

### Integrations & Events

Connector framework for HTTP and SQL providers, webhook/event management, connector discovery, collaborative document editing, in-app messaging, notifications, and email. Concept overview: [references/integrations-and-events.md](references/integrations-and-events.md).
→ Discover & use connectors (`kiva connect`): **kiva-integrations-and-connectors**. The user's own Microsoft 365 and Google Workspace accounts (mail, calendar, files, chats): **kiva-microsoft-google-workspace**. Webhook/messaging CLI: **kiva-cli-app**.

### Platform Services

App templates, data import/export, reporting & analytics, deployment & versioning, localization & navigation, audit logging, and billing. Concept overview: [references/platform-services.md](references/platform-services.md).
→ Public data-collection webforms are their own skill: **kiva-webform-design**.

### Developer Tools

Auto-generated OpenAPI specs, MCP server, a full-featured CLI, REST API client libraries, a React auth provider, and auto-generated collection hooks. Concept overview: [references/developer-tools.md](references/developer-tools.md).
→ Full CLI command index: **kiva-cli-app** (`kiva <cmd> --help` for flags). REST client + query payloads + formulas: **kiva-api-dev**.
