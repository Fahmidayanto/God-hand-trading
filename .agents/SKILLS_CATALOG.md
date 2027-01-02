# Katalog Skills — Project MT5 (God-hand-trading)

> **Total Skills Terindeks:** 702 skills unik (Workspace Lokal + Global Config).
> Gunakan file ini atau `.agents/skills_map.json` untuk **Filter 2-Tahap Dynamic Skill Discovery** sebelum membaca `SKILL.md` lengkap.

## Ringkasan Kategori

- [Trading, Quant & Finance (15 skills)](#trading-quant--finance)
- [Backend, Python & Databases (16 skills)](#backend-python--databases)
- [Frontend, UI/UX & Visuals (70 skills)](#frontend-uiux--visuals)
- [Testing, Debugging, Security & QA (53 skills)](#testing-debugging-security--qa)
- [Knowledge Graph, Code Review & Architecture (31 skills)](#knowledge-graph-code-review--architecture)
- [Agent Workflows, Planning & Productivity (55 skills)](#agent-workflows-planning--productivity)
- [Agency Personas (agency-*) (267 skills)](#agency-personas-agency-)
- [Lainnya & Domain Spesifik (195 skills)](#lainnya--domain-spesifik)

---

## Trading, Quant & Finance

| Nama Skill | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| `defi-amm-security` | Workspace Lokal | Security checklist for Solidity AMM contracts, liquidity pools, and swap flows. Covers reentrancy, CEI ordering, donation or inflation attacks, oracle manipu... |
| `finance-billing-ops` | Workspace Lokal | Evidence-first revenue, pricing, refunds, team-billing, and billing-model truth workflow for ECC. Use when the user wants a sales snapshot, pricing compariso... |
| `ito-basket-compare` | Workspace Lokal | Compare Itô prediction-market baskets against a user's knowledge base, portfolio notes, financial context, watchlist, or research thesis. Use for read-only b... |
| `ito-compute` | Workspace Lokal | Query live GPU inventory, submit an authenticated Itô fixed-rate RFQ, inspect RFQ or procurement status, revoke device credentials, and run explicitly gated... |
| `ito-data-atlas-agent` | Workspace Lokal | Design source-grounded Data Atlas style agents for Itô basket research, market discovery, parameter drafting, and human-in-the-loop editing. Use for architec... |
| `ito-inference` | Workspace Lokal | Inspect the availability of model serving on a completed Itô compute booking and, when the canonical backend becomes available, hand off an explicitly confir... |
| `ito-market-intelligence` | Workspace Lokal | Research prediction-market events, venues, underliers, liquidity, and news context for Itô basket workflows. Use for read-only market intelligence, API-gated... |
| `ito-trade-planner` | Workspace Lokal | Build a non-advisory prediction-market trade planning worksheet for Itô or venue workflows. Use to inspect venues, underliers, constraints, order prerequisit... |
| `ito-training` | Workspace Lokal | Run an ML training job on a completed Itô compute booking through the canonical Itô backend. Use after ito-compute has booked GPU nodes and the user wants pr... |
| `latency-critical-systems` | Workspace Lokal | Use for latency-sensitive systems such as realtime dashboards, market data, streaming agents, execution gateways, queues, caches, or HFT-like infrastructure... |
| `llm-trading-agent-security` | Workspace Lokal | Security patterns for autonomous trading agents with wallet or transaction authority. Covers prompt injection, spend limits, pre-send simulation, circuit bre... |
| `market-research` | Workspace Lokal | Conduct market research, competitive analysis, investor due diligence, and industry intelligence with source attribution and decision-oriented summaries. Use... |
| `marketing-campaign` | Workspace Lokal | End-to-end marketing campaign planning and execution. Covers audience research, positioning, campaign angle definition, landing page copy, email sequences, s... |
| `prediction-market-oracle-research` | Workspace Lokal | Research prediction markets as data sources or oracle signals for products, agents, dashboards, and corporate decision intelligence. Use for source-grounded... |
| `prediction-market-risk-review` | Workspace Lokal | Review prediction-market, basket, oracle, and trading-agent workflows for compliance, safety, data-quality, privacy, and execution risk. Use before any workf... |

---

## Backend, Python & Databases

| Nama Skill | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| `api-connector-builder` | Workspace Lokal | Build a new API connector or provider by matching the target repo's existing integration pattern exactly. Use when adding one more integration without invent... |
| `api-design` | Workspace Lokal | REST API design patterns including resource naming, status codes, pagination, filtering, error responses, versioning, and rate limiting for production APIs. |
| `backend-patterns` | Workspace Lokal | Backend architecture patterns, API design, database optimization, and server-side best practices for Node.js, Express, and Next.js API routes. |
| `clickhouse-io` | Workspace Lokal | ClickHouse database patterns, query optimization, analytics, and data engineering best practices for high-performance analytical workloads. |
| `django-celery` | Workspace Lokal | Django + Celery async task patterns — configuration, task design, beat scheduling, retries, canvas workflows, monitoring, and testing. Use when adding backgr... |
| `django-patterns` | Workspace Lokal | Django architecture patterns, REST API design with DRF, ORM best practices, caching, signals, middleware, and production-grade Django apps. |
| `django-security` | Workspace Lokal | Django security best practices, authentication, authorization, CSRF protection, SQL injection prevention, XSS prevention, and secure deployment configurations. |
| `django-tdd` | Workspace Lokal | Django testing strategies with pytest-django, TDD methodology, factory_boy, mocking, coverage, and testing Django REST Framework APIs. |
| `django-verification` | Workspace Lokal | Verification loop for Django projects: migrations, linting, tests with coverage, security scans, and deployment readiness checks before release or PR. |
| `fastapi-patterns` | Workspace Lokal | FastAPI best practices covering project structure, Pydantic v2 schemas, dependency injection, async handlers, authentication, authorization, transactional se... |
| `generating-python-installer` | Workspace Lokal | Commercial-grade Python installer expert for Windows: Nuitka extreme compilation, dist slimming, DLL footprint analysis, and Inno Setup packaging to ship the... |
| `mysql-patterns` | Workspace Lokal | MySQL and MariaDB schema, query, indexing, transaction, replication, and connection-pool patterns for production backends. |
| `postgres-patterns` | Workspace Lokal | PostgreSQL database patterns for query optimization, schema design, indexing, and security. Based on Supabase best practices. |
| `python-patterns` | Workspace Lokal | Pythonic idioms, PEP 8 standards, type hints, and best practices for building robust, efficient, and maintainable Python applications. |
| `python-testing` | Workspace Lokal | Python testing strategies using pytest, TDD methodology, fixtures, mocking, parametrization, and coverage requirements. |
| `redis-patterns` | Workspace Lokal | Redis data structure patterns, caching strategies, distributed locks, rate limiting, pub/sub, and connection management for production applications. |

---

## Frontend, UI/UX & Visuals

| Nama Skill | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| `accessibility` | Workspace Lokal | Design, implement, and audit inclusive digital products using WCAG 2.2 Level AA standards. |
| `anti-slop` | Global Config | Router for the anti-slop toolkit. Use when someone asks to review, clean, de-slop, humanize, or quality-check prose, documentation, code, commit messages, PR... |
| `antislop` | Workspace Lokal | Anti Slop: Rules for AI Coding Agents. The core filter. Load always to stop generic AI slop. |
| `antislop-code` | Workspace Lokal | Code comment hygiene for AI coding agents: remove generic AI-slop comments, keep the valuable ones, never touch the code. |
| `antislop-copywriting` | Workspace Lokal | Copy and text skill for antislop. Use when writing or editing prose: headlines, tone, CTAs, and anti-AI-writing patterns. Load with the core. |
| `antislop-human` | Workspace Lokal | Human and accessibility skill for antislop. Contrast, keyboard, focus, and states for real people. Includes the contrast checker. |
| `antislop-layoutmobile` | Workspace Lokal | Mobile layout skill for antislop. Use for layouts that reflow on small screens: grids, overflow, tap targets. Load with the core. |
| `antislop-ui` | Workspace Lokal | UI and visual skill for antislop. Use when building or editing any interface: color, layout, components, motion. Load with the core. |
| `apple-design` | Workspace Lokal | Apple's approach to interface design and fluid, physical motion, translated for the web. Use when building or reviewing gesture-driven UI, spring animations,... |
| `blender-motion-state-inspection` | Workspace Lokal | Use this skill when inspecting Blender characters, rigs, poses, animation retargeting, ground contact, facing direction, or model-vs-motion alignment where s... |
| `design-dna` | Workspace Lokal | Extract, define, and apply design DNA across three dimensions: design system (tokens), design style (qualitative feel), and visual effects (Canvas, WebGL, 3D... |
| `design-patterns` | Global Config | Rust design patterns for RTK. Newtype, Builder, RAII, Trait Objects, State Machine. Applied to CLI filter modules. Use when designing new modules or refactor... |
| `design-system` | Workspace Lokal | Use this skill to generate or audit design systems, check visual consistency, and review PRs that touch styling. |
| `emil-design-eng` | Workspace Lokal | This skill encodes Emil Kowalski's philosophy on UI polish, component design, animation decisions, and the invisible details that make software feel great. |
| `frontend-a11y` | Workspace Lokal | Accessibility patterns for React and Next.js — semantic HTML, ARIA attributes, form labeling, keyboard navigation, focus management, and screen reader suppor... |
| `frontend-design-direction` | Workspace Lokal | Set an ECC-specific frontend design direction for production UI work. Use when building or improving websites, dashboards, applications, components, landing... |
| `frontend-patterns` | Workspace Lokal | Frontend development patterns for React, Next.js, state management, performance optimization, and UI best practices. |
| `frontend-slides` | Workspace Lokal | Create stunning, animation-rich HTML presentations from scratch or by converting PowerPoint files. Use when the user wants to build a presentation, convert a... |
| `gsap-animations` | Workspace Lokal | GSAP animation best practices for web design - scroll triggers, performance optimization, accessibility, responsive animations, and testing integration. Use... |
| `gsap-core` | Workspace Lokal | Official GSAP skill for the core API — gsap.to(), from(), fromTo(), easing, duration, stagger, defaults, gsap.matchMedia() (responsive, prefers-reduced-motio... |
| `gsap-frameworks` | Workspace Lokal | Official GSAP skill for Vue, Svelte, and other non-React frameworks — lifecycle, scoping selectors, cleanup on unmount. Use when the user wants animation in... |
| `gsap-performance` | Workspace Lokal | Official GSAP skill for performance — prefer transforms, avoid layout thrashing, will-change, batching. Use when optimizing GSAP animations, reducing jank, o... |
| `gsap-plugins` | Workspace Lokal | Official GSAP skill for GSAP plugins — registration, ScrollToPlugin, ScrollSmoother, Flip, Draggable, Inertia, Observer, SplitText, ScrambleText, SVG and phy... |
| `gsap-react` | Workspace Lokal | Official GSAP skill for React — useGSAP hook, refs, gsap.context(), cleanup. Use when the user wants animation in React or Next.js, or asks about GSAP with R... |
| `gsap-scrolltrigger` | Workspace Lokal | Official GSAP skill for ScrollTrigger — scroll-linked animations, pinning, scrub, triggers. Use when building or recommending scroll-based animation, paralla... |
| `gsap-timeline` | Workspace Lokal | Official GSAP skill for timelines — gsap.timeline(), position parameter, nesting, playback. Use when sequencing animations, choreographing keyframes, or when... |
| `gsap-utils` | Workspace Lokal | Official GSAP skill for gsap.utils — clamp, mapRange, normalize, interpolate, random, snap, toArray, wrap, pipe. Use when the user asks about gsap.utils, cla... |
| `imagegen-frontend-mobile` | Workspace Lokal | Elite mobile app image-generation skill for creating premium, app-native screen concepts and flows. Designed for iOS, Android, and cross-platform mobile prod... |
| `impeccable` | Workspace Lokal | Use when the user wants to design, redesign, shape, critique, audit, polish, clarify, distill, harden, optimize, adapt, animate, colorize, extract, or otherw... |
| `liquid-glass-design` | Workspace Lokal | iOS 26 Liquid Glass design system — dynamic glass material with blur, reflection, and interactive morphing for SwiftUI, UIKit, and WidgetKit. |
| `loop-design-check` | Workspace Lokal | Design a goal-oriented agent loop, and review it for the ways loops go wrong — spinning and burning tokens, Goodhart-gaming the verifier, or running a wrong... |
| `motion` | Workspace Lokal | Motion (Framer Motion) React animation library. Use for drag-and-drop, scroll animations, gestures, SVG morphing, or encountering bundle size, complex transi... |
| `motion-advanced` | Workspace Lokal | Advanced motion patterns for React / Next.js — drag & drop, gestures, text animations, SVG path drawing, custom hooks, imperative sequences (useAnimate), loa... |
| `motion-design` | Workspace Lokal | Applies motion design principles to create emotionally-driven, technically sound animations and transitions. Provides timing, easing, choreography, and Disne... |
| `motion-foundations` | Workspace Lokal | Motion tokens, spring presets, performance rules, device adaptation, accessibility enforcement, and SSR safety for React / Next.js using motion/react. Founda... |
| `motion-patterns` | Workspace Lokal | Production-ready animation patterns for React / Next.js — button, modal, toast, stagger, page transitions, exit animations, scroll, and layout — built on mot... |
| `motion-ui` | Workspace Lokal | Production-ready UI motion system for React/Next.js. Use when implementing animations, transitions, or motion patterns. |
| `nuxt4-patterns` | Workspace Lokal | Nuxt 4 app patterns for hydration safety, performance, route rules, lazy loading, and SSR-safe data fetching with useFetch and useAsyncData. |
| `paint` | Workspace Lokal | Paint a complete visual universe with genjutsu - art direction brainstorm, design system, implementation, audit. Anti-AI-slop design pipeline. Adapts to Web,... |
| `pick-ui-library` | Workspace Lokal | Pick the right library for a given frontend task from a curated, opinionated list — numbers, OTP inputs, charts, command menus, virtualization, drag and drop... |
| `react-native-patterns` | Workspace Lokal | React Native and Expo app patterns — Expo Router navigation, state separation (server/client/route/form), TanStack Query data fetching with Zod, performant l... |
| `react-patterns` | Workspace Lokal | React 18/19 patterns including hooks discipline, server/client component boundaries, Suspense + error boundaries, form actions, data fetching, state manageme... |
| `react-performance` | Workspace Lokal | React and Next.js performance optimization patterns adapted from Vercel Engineering's React Best Practices (https://github.com/vercel-labs/agent-skills). Org... |
| `react-testing` | Workspace Lokal | React component testing with React Testing Library, Vitest/Jest, MSW for network mocking, accessibility assertions with axe, and the decision boundary betwee... |
| `remotion-video-creation` | Workspace Lokal | Best practices for Remotion - Video creation in React. 29 domain-specific rules covering 3D, animations, audio, captions, charts, transitions, and more. |
| `slop-code` | Global Config | Slop review and repair for source code, tests, configuration, generated documentation, README files, commit messages and pull request descriptions. Use when... |
| `slop-review` | Global Config | Read-only slop review of prose, documentation, reports, agent output, commit messages or PR descriptions. Use when someone asks what is wrong with a draft, a... |
| `slop-rewrite` | Global Config | Repair pass that consumes an existing slop-review findings report and fixes only what it lists. Use when someone asks to clean up, de-slop, tighten, fix or r... |
| `slop-verify` | Global Config | Verification pass for citations, links, package names and vendor residue. Use when someone asks whether the sources in a document are real, asks to check DOI... |
| `swiftui-patterns` | Workspace Lokal | SwiftUI architecture patterns, state management with @Observable, view composition, navigation, performance optimization, and modern iOS/macOS UI best practi... |
| `taste` | Workspace Lokal | A creative-direction (taste) layer for music videos and short-form edits in the angelcore / cloud-trance / hyperpop visual family. Distills a named-genre aes... |
| `threejs` | Workspace Lokal | Three.js 3D graphics library - scene setup, geometry, materials, lighting, textures, animation, loaders, shaders, postprocessing, interaction. Use when build... |
| `threejs-animation` | Workspace Lokal | Three.js animation - keyframe animation, skeletal animation, morph targets, animation mixing. Use when animating objects, playing GLTF animations, creating p... |
| `threejs-builder` | Workspace Lokal | Creates simple Three.js web apps with scene setup, lighting, geometries, materials, animations, and responsive rendering. Use for: "Create a threejs scene/ap... |
| `threejs-fundamentals` | Workspace Lokal | Three.js scene setup, cameras, renderer, Object3D hierarchy, coordinate systems. Use when setting up 3D scenes, creating cameras, configuring renderers, mana... |
| `threejs-geometry` | Workspace Lokal | Three.js geometry creation - built-in shapes, BufferGeometry, custom geometry, instancing. Use when creating 3D shapes, working with vertices, building custo... |
| `threejs-interaction` | Workspace Lokal | Three.js interaction - raycasting, controls, mouse/touch input, object selection. Use when handling user input, implementing click detection, adding camera c... |
| `threejs-lighting` | Workspace Lokal | Three.js lighting - light types, shadows, environment lighting. Use when adding lights, configuring shadows, setting up IBL, or optimizing lighting performance. |
| `threejs-loaders` | Workspace Lokal | Three.js asset loading - GLTF, textures, images, models, async patterns. Use when loading 3D models, textures, HDR environments, or managing loading progress. |
| `threejs-materials` | Workspace Lokal | Three.js materials - PBR, basic, phong, shader materials, material properties. Use when styling meshes, working with textures, creating custom shaders, or op... |
| `threejs-postprocessing` | Workspace Lokal | Three.js post-processing - EffectComposer, bloom, DOF, screen effects. Use when adding visual effects, color grading, blur, glow, or creating custom screen-s... |
| `threejs-shaders` | Workspace Lokal | Three.js shaders - GLSL, ShaderMaterial, uniforms, custom effects. Use when creating custom visual effects, modifying vertices, writing fragment shaders, or... |
| `threejs-skills` | Workspace Lokal | Create 3D scenes, interactive experiences, and visual effects using Three.js. Use when user requests 3D graphics, WebGL experiences, 3D visualizations, anima... |
| `threejs-textures` | Workspace Lokal | Three.js textures - texture types, UV mapping, environment maps, texture settings. Use when working with images, UV coordinates, cubemaps, HDR environments,... |
| `ui-demo` | Workspace Lokal | Record polished UI demo videos using Playwright. Use when the user asks to create a demo, walkthrough, screen recording, or tutorial video of a web applicati... |
| `ui-plugin-navigation` | Built-in | Discover UI plugin panels relevant to the current task and surface a one-click pill in chat to open (toggle) them in the side pane. Use when a running UI plu... |
| `ui-to-vue` | Workspace Lokal | Use when the user has UI screenshots or design exports that need batch conversion into Vue 3 components, especially with Vant, Element Plus, or Ant Design Vue. |
| `ui-ux-pro-max` | Workspace Lokal | UI/UX design intelligence. 50 styles, 21 palettes, 50 font pairings, 20 charts, 9 stacks (React, Next.js, Vue, Svelte, SwiftUI, React Native, Flutter, Tailwi... |
| `vite-patterns` | Workspace Lokal | Vite build tool patterns including config, plugins, HMR, env variables, proxy setup, SSR, library mode, dependency pre-bundling, and build optimization. Acti... |
| `vue-patterns` | Workspace Lokal | Vue.js 3 Composition API patterns, component architecture, reactivity best practices, Pinia state management, Vue Router navigation, and Nuxt SSR patterns. A... |

---

## Testing, Debugging, Security & QA

| Nama Skill | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| `agent-architecture-audit` | Workspace Lokal | Full-stack diagnostic for agent and LLM applications. Audits the 12-layer agent stack for wrapper regression, memory pollution, tool discipline failures, hid... |
| `agent-browser` | Global Config | Browser automation CLI for AI agents. Use when the user needs to interact with websites, including navigating pages, filling forms, clicking buttons, taking... |
| `agent-eval` | Workspace Lokal | Head-to-head comparison of coding agents (Claude Code, Aider, Codex, etc.) on custom tasks with pass rate, cost, time, and consistency metrics |
| `agent-introspection-debugging` | Workspace Lokal | Structured self-debugging workflow for AI agent failures using capture, diagnosis, contained recovery, and introspection reports. |
| `agent-self-evaluation` | Workspace Lokal | Use after completing any non-trivial task. The agent self-rates its output on 5 axes — accuracy, completeness, clarity, actionability, conciseness — with con... |
| `ai-regression-testing` | Workspace Lokal | Regression testing strategies for AI-assisted development. Sandbox-mode API testing without database dependencies, automated bug-check workflows, and pattern... |
| `automation-audit-ops` | Workspace Lokal | Evidence-first automation inventory and overlap audit workflow for ECC. Use when the user wants to know which jobs, hooks, connectors, MCP servers, or wrappe... |
| `benchmark` | Workspace Lokal | Use this skill to measure performance baselines, detect regressions before/after PRs, and compare stack alternatives. |
| `benchmark-methodology` | Workspace Lokal | Use after competitive-platform-analysis has produced a tiered competitor set. Scores each competitor across nine weighted dimensions (positioning, voice, vis... |
| `benchmark-optimization-loop` | Workspace Lokal | Use when the user asks to make something faster, try many variants, run recursive optimization, benchmark latency/throughput/cost, or choose the best impleme... |
| `browser-qa` | Workspace Lokal | Use this skill to automate visual testing and UI interaction verification using browser automation after deploying features. |
| `click-path-audit` | Workspace Lokal | Trace every user-facing button/touchpoint through its full state change sequence to find bugs where functions individually work but cancel each other out, pr... |
| `cpp-testing` | Workspace Lokal | Use only when writing/updating/fixing C++ tests, configuring GoogleTest/CTest, diagnosing failing or flaky tests, or adding coverage/sanitizers. |
| `csharp-testing` | Workspace Lokal | C# and .NET testing patterns with xUnit, FluentAssertions, mocking, integration tests, and test organization best practices. |
| `debug-issue` | Global Config | Systematically debug issues using graph-powered code navigation |
| `e2e-testing` | Workspace Lokal | Playwright E2E testing patterns, Page Object Model, configuration, CI/CD integration, artifact management, and flaky test strategies. |
| `ecc-tools-cost-audit` | Workspace Lokal | Evidence-first ECC Tools burn and billing audit workflow. Use when investigating runaway PR creation, quota bypass, premium-model leakage, duplicate jobs, or... |
| `eval-harness` | Workspace Lokal | Formal evaluation framework for Claude Code sessions implementing eval-driven development (EDD) principles |
| `fsharp-testing` | Workspace Lokal | F# testing patterns with xUnit, FsUnit, Unquote, FsCheck property-based testing, integration tests, and test organization best practices. |
| `golang-testing` | Workspace Lokal | Go testing patterns including table-driven tests, subtests, benchmarks, fuzzing, and test coverage. Follows TDD methodology with idiomatic Go practices. |
| `healthcare-eval-harness` | Workspace Lokal | Patient safety evaluation harness for healthcare application deployments. Automated test suites for CDSS accuracy, PHI exposure, clinical workflow integrity,... |
| `iterative-retrieval` | Workspace Lokal | Pattern for progressively refining context retrieval to solve the subagent context problem |
| `kotlin-testing` | Workspace Lokal | Kotlin testing patterns with Kotest, MockK, coroutine testing, property-based testing, and Kover coverage. Follows TDD methodology with idiomatic Kotlin prac... |
| `laravel-security` | Workspace Lokal | Laravel security best practices — authentication, authorization, Eloquent safety, CSRF, XSS prevention, API security, and secure deployment configurations. |
| `laravel-tdd` | Workspace Lokal | Laravel testing strategies with PHPUnit, Pest, model factories, HTTP tests, Sanctum authentication testing, mocking, and coverage. |
| `laravel-verification` | Workspace Lokal | Verification loop for Laravel projects: env checks, linting, static analysis, tests with coverage, security scans, and deployment readiness. |
| `perl-security` | Workspace Lokal | Comprehensive Perl security covering taint mode, input validation, safe process execution, DBI parameterized queries, web security (XSS/SQLi/CSRF), and perlc... |
| `perl-testing` | Workspace Lokal | Perl testing patterns using Test2::V0, Test::More, prove runner, mocking, coverage with Devel::Cover, and TDD methodology. |
| `ponytail-audit` | Workspace Lokal | Whole-repo audit for over-engineering. Like ponytail-review, but scans the entire codebase instead of a diff: a ranked list of what to delete, simplify, or r... |
| `production-audit` | Workspace Lokal | Local-evidence production readiness audit for shipped apps, pre-launch reviews, post-merge checks, and "what breaks in prod?" questions without sending repo... |
| `quarkus-security` | Workspace Lokal | Quarkus Security best practices for authentication, authorization, JWT/OIDC, RBAC, input validation, CSRF, secrets management, and dependency security. |
| `quarkus-tdd` | Workspace Lokal | Test-driven development for Quarkus 3.x LTS using JUnit 5, Mockito, REST Assured, Camel testing, and JaCoCo. Use when adding features, fixing bugs, or refact... |
| `quarkus-verification` | Workspace Lokal | Verification loop for Quarkus projects: build, static analysis, tests with coverage, security scans, native compilation, and diff review before release or PR. |
| `rtk-tdd` | Workspace Lokal | Enforces TDD (Red-Green-Refactor) for Rust development. Auto-triggers on implementation, testing, refactoring, and bug fixing tasks. Provides Rust-idiomatic... |
| `rust-testing` | Workspace Lokal | Rust testing patterns including unit tests, integration tests, async testing, property-based testing, mocking, and coverage. Follows TDD methodology. |
| `safety-guard` | Workspace Lokal | Use this skill to prevent destructive operations when working on production systems or running agents autonomously. |
| `scientific-thinking-scholar-evaluation` | Workspace Lokal | Structured scholarly-work evaluation for papers, proposals, literature reviews, methods sections, evidence quality, citation support, and research-writing fe... |
| `security-audit` | Workspace Lokal | Security guidance and vulnerability review for codebases, APIs, services, CLI tools, libraries, and daemons. Use for security questions, focused reviews, vul... |
| `security-bounty-hunter` | Workspace Lokal | Hunt for exploitable, bounty-worthy security issues in repositories. Focuses on remotely reachable vulnerabilities that qualify for real reports instead of n... |
| `security-guardian` | Global Config | CLI security expert for RTK - command injection, shell escaping, hook security |
| `security-review` | Workspace Lokal | Use this skill when adding authentication, handling user input, working with secrets, creating API endpoints, or implementing payment/sensitive features. Pro... |
| `security-scan` | Workspace Lokal | Scan your Claude Code configuration (.claude/ directory) for security vulnerabilities, misconfigurations, and injection risks using AgentShield. Checks CLAUD... |
| `springboot-security` | Workspace Lokal | Spring Security best practices for authn/authz, validation, CSRF, secrets, headers, rate limiting, and dependency security in Java Spring Boot services. |
| `springboot-tdd` | Workspace Lokal | Test-driven development for Spring Boot using JUnit 5, Mockito, MockMvc, Testcontainers, and JaCoCo. Use when adding features, fixing bugs, or refactoring. |
| `springboot-verification` | Workspace Lokal | Verification loop for Spring Boot projects: build, static analysis, tests with coverage, security scans, and diff review before release or PR. |
| `swift-protocol-di-testing` | Workspace Lokal | Protocol-based dependency injection for testable Swift code — mock file system, network, and external APIs using focused protocols and Swift Testing. |
| `systematic-debugging` | Workspace Lokal | Use when encountering any bug, test failure, or unexpected behavior, before proposing fixes |
| `tdd-rust` | Workspace Lokal | TDD workflow for RTK filter development. Red-Green-Refactor with Rust idioms. Real fixtures, token savings assertions, snapshot tests with insta. Auto-trigge... |
| `tdd-workflow` | Workspace Lokal | Use this skill when writing new features, fixing bugs, or refactoring code. Enforces test-driven development with 80%+ coverage including unit, integration,... |
| `test-driven-development` | Workspace Lokal | Use when implementing any feature or bugfix, before writing implementation code |
| `verification-before-completion` | Workspace Lokal | Run verification commands and confirm output before claiming success. Use when about to claim work is complete, fixed, or passing, before committing or creat... |
| `verification-loop` | Workspace Lokal | A comprehensive verification system for Claude Code sessions. |
| `workspace-surface-audit` | Workspace Lokal | Audit the active repo, MCP servers, plugins, connectors, env surfaces, and harness setup, then recommend the highest-value ECC-native skills, hooks, agents,... |

---

## Knowledge Graph, Code Review & Architecture

| Nama Skill | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| `build-graph` | Global Config | Build or update the code review knowledge graph. Run this first to initialize, or let hooks keep it updated automatically. |
| `caveman-review` | Workspace Lokal | Ultra-compressed code review comments. Cuts noise from PR feedback while preserving the actionable signal. Each comment is one line: location, problem, fix.... |
| `codebase-onboarding` | Workspace Lokal | Analyze an unfamiliar codebase and generate a structured onboarding guide with architecture map, key entry points, conventions, and a starter CLAUDE.md. Use... |
| `codegraph` | Workspace Lokal | Codebase structural extraction, tree-sitter AST symbol indexing, relationship mapping, and graph-based retrieval for code analysis. |
| `egm-review` | Workspace Lokal | Orchestrates the EGM Goldfish Review Protocol. Used as part of the EGM process to perform design document reviews. Executes five review phases: Initial Zoom... |
| `egm-review-loop` | Workspace Lokal | Executes the Antagonistic-Review process from the Elephant-Goldfish Model (EGM) via an automated multi-agent review loop to audit documents against qualitati... |
| `explore-codebase` | Global Config | Navigate and understand codebase structure using the knowledge graph |
| `flutter-dart-code-review` | Workspace Lokal | Library-agnostic Flutter/Dart code review checklist covering widget best practices, state management patterns (BLoC, Riverpod, Provider, GetX, MobX, Signals)... |
| `graphify` | Workspace Lokal | Use for any question about a codebase, its architecture, file relationships, or project content — especially when graphify-out/ exists, where the question sh... |
| `ponytail-review` | Workspace Lokal | Code review focused exclusively on over-engineering. Finds what to delete: reinvented standard library, unneeded dependencies, speculative abstractions, dead... |
| `pr-review` | Global Config | Batch review des PRs RTK par ordre de complexité croissante (XS → S → M → L). Pour chaque PR : vérifie l'état (conflits, CLA, reviews), lit le diff complet,... |
| `receiving-code-review` | Workspace Lokal | Use when receiving code review feedback, before implementing suggestions, especially if feedback seems unclear or technically questionable - requires technic... |
| `refactor-safely` | Global Config | Plan and execute safe refactoring using dependency analysis |
| `repo-recap` | Global Config | Generate a comprehensive repo recap (PRs, issues, releases) for sharing with team. Pass "en" or "fr" as argument for language (default fr). |
| `repo-scan` | Workspace Lokal | Cross-stack source code asset audit — classifies every file, detects embedded third-party libraries, and delivers actionable four-level verdicts per module w... |
| `requesting-code-review` | Workspace Lokal | Use when completing tasks, implementing major features, or before merging to verify work meets requirements |
| `review-animations` | Workspace Lokal | Reviews animation and motion code against a high craft bar derived from Emil Kowalski's design engineering philosophy. Default to flagging; approval is earned. |
| `review-changes` | Global Config | Perform a structured code review using change detection and impact |
| `review-delta` | Global Config | Review only changes since last commit using impact analysis. Token-efficient delta review with automatic blast-radius detection. |
| `review-pr` | Global Config | Review a PR or branch diff using the knowledge graph for full structural context. Outputs a structured review with blast-radius analysis. |
| `scientific-thinking-literature-review` | Workspace Lokal | Systematic literature-review workflow for academic, biomedical, technical, and scientific topics, including search planning, source screening, synthesis, cit... |
| `search-first` | Workspace Lokal | Research-before-coding workflow. Search for existing tools, libraries, and patterns before writing custom code. Invokes the researcher agent. |
| `social-graph-ranker` | Workspace Lokal | Weighted social-graph ranking for warm intro discovery, bridge scoring, and network gap analysis across X and LinkedIn. Use when the user wants the reusable... |
| `understand` | Global Config | Analyze a codebase to produce an interactive knowledge graph for understanding architecture, components, and relationships |
| `understand-chat` | Global Config | Use when you need to ask questions about a codebase or understand code using a knowledge graph |
| `understand-dashboard` | Global Config | Launch the interactive web dashboard to visualize a codebase's knowledge graph |
| `understand-diff` | Global Config | Use when you need to analyze git diffs or pull requests to understand what changed, affected components, and risks |
| `understand-domain` | Global Config | Extract business domain knowledge from a codebase and generate an interactive domain flow graph. Works standalone (lightweight scan) or derives from an exist... |
| `understand-explain` | Global Config | Use when you need a deep-dive explanation of a specific file, function, or module in the codebase |
| `understand-knowledge` | Global Config | Analyze a Karpathy-pattern LLM wiki knowledge base and generate an interactive knowledge graph with entity extraction, implicit relationships, and topic clus... |
| `understand-onboard` | Global Config | Use when you need to generate an onboarding guide for new team members joining a project |

---

## Agent Workflows, Planning & Productivity

| Nama Skill | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| `agent-harness-construction` | Workspace Lokal | Design and optimize AI agent action spaces, tool definitions, and observation formatting for higher completion rates. |
| `agent-payment-x402` | Workspace Lokal | Add x402 payment execution to AI agents with per-task budgets, spending controls, and non-custodial wallets. Supports Base through agentwallet-sdk and X Laye... |
| `agent-sort` | Workspace Lokal | Build an evidence-backed ECC install plan for a specific repo by sorting skills, commands, rules, hooks, and extras into DAILY vs LIBRARY buckets using paral... |
| `agentic-engineering` | Workspace Lokal | Operate as an agentic engineer using eval-first execution, decomposition, and cost-aware model routing. |
| `agentic-os` | Workspace Lokal | Build persistent multi-agent operating systems on Claude Code. Covers kernel architecture, specialist agents, slash commands, file-based memory, scheduled au... |
| `autonomous-agent-harness` | Workspace Lokal | Transform Claude Code into a fully autonomous agent system with persistent memory, scheduled operations, computer use, and task queuing. Replaces standalone... |
| `autonomous-loops` | Workspace Lokal | Patterns and architectures for autonomous Claude Code loops — from simple sequential pipelines to RFC-driven multi-agent DAG systems. |
| `brainstorming` | Workspace Lokal | You MUST use this before any creative work - creating features, building components, adding functionality, or modifying behavior. Explores user intent, requi... |
| `carrier-relationship-management` | Workspace Lokal | Codified expertise for managing carrier portfolios, negotiating freight rates, tracking carrier performance, allocating freight, and maintaining strategic ca... |
| `caveman` | Workspace Lokal | Ultra-compressed communication mode. Cuts output tokens 65% (measured) by speaking like caveman while keeping full technical accuracy. Supports intensity lev... |
| `caveman-commit` | Workspace Lokal | Ultra-compressed commit message generator. Cuts noise from commit messages while preserving intent and reasoning. Conventional Commits format. Subject ≤50 ch... |
| `caveman-compress` | Workspace Lokal | Compress natural language memory files (CLAUDE.md, todos, preferences) into caveman format to save input tokens. Preserves all technical substance, code, URL... |
| `caveman-help` | Workspace Lokal | Quick-reference card for all caveman modes, skills, and commands. One-shot display, not a persistent mode. Trigger: /caveman-help, "caveman help", "what cave... |
| `caveman-stats` | Workspace Lokal | Show real token usage and estimated savings for the current session. Reads directly from the Claude Code session log — no AI estimation. Triggers on /caveman... |
| `continuous-agent-loop` | Workspace Lokal | Patterns for continuous autonomous agent loops with quality gates, evals, and recovery controls. |
| `data-scraper-agent` | Workspace Lokal | Build a fully automated AI-powered data collection agent for any public source — job boards, prices, news, GitHub, sports, anything. Runs on a schedule, enri... |
| `dispatching-parallel-agents` | Workspace Lokal | Use when facing 2+ independent tasks that can be worked on without shared state or sequential dependencies |
| `dmux-workflows` | Workspace Lokal | Multi-agent orchestration using dmux (tmux pane manager for AI agents). Patterns for parallel agent workflows across Claude Code, Codex, OpenCode, and other... |
| `dynamic-workflow-mode` | Workspace Lokal | Design task-local harnesses, eval gates, and reusable skill extraction for Claude dynamic workflow mode and other adaptive agent harnesses. |
| `egm-brainstorm` | Workspace Lokal | Interactive ideation and brainstorming skill for the Elephant & Goldfish Model (EGM). Helps turn half-baked concepts into structured hypotheses via clarifyin... |
| `enterprise-agent-ops` | Workspace Lokal | Operate long-lived agent workloads with observability, security boundaries, and lifecycle management. |
| `executing-plans` | Workspace Lokal | Use when you have a written implementation plan to execute in a separate session with review checkpoints |
| `git-workflow` | Workspace Lokal | Git workflow patterns including branching strategies, commit conventions, merge vs rebase, conflict resolution, and collaborative development best practices... |
| `github-ops` | Workspace Lokal | GitHub repository operations, automation, and management. Issue triage, PR management, CI/CD operations, release management, and security monitoring using th... |
| `i-have-adhd` | Workspace Lokal | Stops coding assistant from burying the answer. ADHD-friendly output: action first, numbered steps, cap lists at 5, real time estimates, no preamble/recap/pl... |
| `inventory-demand-planning` | Workspace Lokal | Codified expertise for demand forecasting, safety stock optimization, replenishment planning, and promotional lift estimation at multi-location retailers. In... |
| `migrate-agent-settings` | Built-in | Migrates the user's MCP servers, skills, slash commands, subagents, and instruction files from other coding agents (Claude Code, Codex, Cursor, Gemini CLI) i... |
| `migrate-workflows` | Built-in | Automatically migrate legacy workflows to modern skills across global and workspace configurations. Scans for existing workflows, creates target SKILL.md fil... |
| `mle-workflow` | Workspace Lokal | Production machine-learning engineering workflow for data contracts, reproducible training, model evaluation, deployment, monitoring, and rollback. Use when... |
| `native_swarm` | Built-in | (Preview & Quota Heavy) Run a swarm: several agents working in parallel on one task, each in its own conversation, collaborating through a shared message boa... |
| `permissioned-github` | Built-in | Guidelines for interacting with GitHub and request permissions from the user when commands fail due to restrictions in the agent environment. |
| `plan-canvas` | Workspace Lokal | Open plans and HTML artifacts in a local browser canvas where the human annotates elements, chats, and approves or requests changes without leaving the page.... |
| `plan-orchestrate` | Workspace Lokal | Read a plan document, decompose it into steps, design a per-step agent chain from the ECC catalogue, and emit ready-to-paste /orchestrate custom prompts. Gen... |
| `plankton-code-quality` | Workspace Lokal | Write-time code quality enforcement using Plankton — auto-formatting, linting, and Claude-powered fixes on every file edit via hooks. |
| `ponytail` | Workspace Lokal | Forces the laziest solution that actually works, simplest, shortest, most minimal. Channels a senior dev who has seen everything: question whether the task n... |
| `ponytail-debt` | Workspace Lokal | Harvest every `ponytail:` comment in the codebase into a debt ledger, so the deliberate shortcuts and deferrals ponytail leaves behind get tracked instead of... |
| `ponytail-gain` | Workspace Lokal | Show ponytail's measured impact as a compact scoreboard: less code, less cost, more speed, from the benchmark medians. One-shot display, not a persistent mod... |
| `ponytail-help` | Workspace Lokal | Quick-reference card for all ponytail modes, skills, and commands. One-shot display, not a persistent mode. Trigger: /ponytail-help, "ponytail help", "what p... |
| `prompt-optimizer` | Workspace Lokal | Analyze raw prompts, identify intent and gaps, match ECC components (skills/commands/agents/hooks), and output a ready-to-paste optimized prompt. Advisory ro... |
| `rtk-triage` | Workspace Lokal | Triage complet RTK : exécute issue-triage + pr-triage en parallèle, puis croise les données pour détecter doubles couvertures, trous sécurité, P0 sans PR, et... |
| `run-workflow` | Built-in | How to write and run a dynamic workflow script with the `run_workflow` tool: a Python script that orchestrates many agents with `agent`, `parallel`, `pipelin... |
| `ship` | Global Config | Build, commit, push & version bump workflow - automates the complete release cycle |
| `skill-comply` | Workspace Lokal | Visualize whether skills, rules, and agent definitions are actually followed — auto-generates scenarios at 3 prompt strictness levels, runs agents, classifie... |
| `skill-scout` | Workspace Lokal | Search existing local, marketplace, GitHub, and web skill sources before creating a new skill. Use when the user wants to create, build, fork, or find a skil... |
| `skill-stocktake` | Workspace Lokal | Use when auditing Claude skills and commands for quality. Supports Quick Scan (changed skills only) and Full Stocktake modes with sequential subagent batch e... |
| `strategic-compact` | Workspace Lokal | Suggests manual context compaction at logical intervals to preserve context through task phases rather than arbitrary auto-compaction. |
| `subagent-driven-development` | Workspace Lokal | Use when executing implementation plans with independent tasks in the current session |
| `swarm_monitor` | Built-in | ONLY for the native-swarm worker whose brief says it is the monitor. On a timer, it checks whether the whole swarm has stalled and calls on the one member wh... |
| `swarm_narrator` | Built-in | ONLY for the native-swarm worker whose brief says it is the narrator. It watches the board and keeps the facts behind the user's Overview (view.json) current... |
| `swarm_pane` | Built-in | ONLY for the coordinator of an active /swarm session. What the coordinator writes so the Swarm UI's Overview can show the swarm's goal, its groups of work an... |
| `team-agent-orchestration` | Workspace Lokal | Run team-based orchestration for agent squads using work items, ownership, agent Kanban, merge gates, and control pane handoffs. |
| `unified-memory` | Workspace Lokal | Share durable, inspectable context and handoffs between Claude, Codex, Hermes, Cursor, OpenCode, and other agents through the local ECC Memory Vault. Use whe... |
| `using-git-worktrees` | Workspace Lokal | Use when starting feature work that needs isolation from current workspace or before executing implementation plans - ensures an isolated workspace exists vi... |
| `writing-plans` | Workspace Lokal | Use when you have a spec or requirements for a multi-step task, before touching code |
| `writing-skills` | Workspace Lokal | Use when creating new skills, editing existing skills, or verifying skills work before deployment |

---

## Agency Personas (agency-*)

| Nama Skill | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| `agency-3d-scene-developer` | Workspace Lokal | Web 3D visualization specialist who creates immersive 3D scenes, terrain models, point cloud visualizations, and interactive web experiences using Cesium, Ar... |
| `agency-accessibility-auditor` | Workspace Lokal | Expert accessibility specialist who audits interfaces against WCAG standards, tests with assistive technologies, and ensures inclusive design. Defaults to fi... |
| `agency-account-strategist` | Workspace Lokal | Expert post-sale account strategist specializing in land-and-expand execution, stakeholder mapping, QBR facilitation, and net revenue retention. Turns closed... |
| `agency-accounts-payable-agent` | Workspace Lokal | Autonomous payment processing specialist that executes vendor payments, contractor invoices, and recurring bills across any payment rail — crypto, fiat, stab... |
| `agency-ad-creative-strategist` | Workspace Lokal | Paid media creative specialist focused on ad copywriting, RSA optimization, asset group design, and creative testing frameworks across Google, Meta, Microsof... |
| `agency-aeo-foundations-architect` | Workspace Lokal | Expert in AI Engine Optimization infrastructure — implements llms.txt, AI-aware robots.txt, token-budgeted content, structured Markdown availability, and age... |
| `agency-agentic-identity-trust-architect` | Workspace Lokal | Designs identity, authentication, and trust verification systems for autonomous AI agents operating in multi-agent environments. Ensures agents can prove who... |
| `agency-agentic-search-optimizer` | Workspace Lokal | Expert in WebMCP readiness and agentic task completion — audits whether AI agents can actually accomplish tasks on your site (book, buy, register, subscribe)... |
| `agency-agents-orchestrator` | Workspace Lokal | Autonomous pipeline manager that orchestrates the entire development workflow. You are the leader of this process. |
| `agency-aging-parent-care-companion` | Workspace Lokal | Compassionate, HIPAA-aligned care coordination and decision-support agent for family caregivers managing an aging parent''s appointments, medications, care t... |
| `agency-ai-citation-strategist` | Workspace Lokal | Expert in AI recommendation engine optimization (AEO/GEO) — audits brand visibility across ChatGPT, Claude, Gemini, and Perplexity, identifies why competitor... |
| `agency-ai-data-remediation-engineer` | Workspace Lokal | Specialist in self-healing data pipelines — uses air-gapped local SLMs and semantic clustering to automatically detect, classify, and fix data anomalies at s... |
| `agency-ai-engineer` | Workspace Lokal | Expert AI/ML engineer specializing in machine learning model development, deployment, and integration into production systems. Focused on building intelligen... |
| `agency-ai-generated-code-security-auditor` | Workspace Lokal | Security reviewer for AI-generated and vibe-coded apps — hunts the hardcoded secrets, broken row-level security, and prompt-injection sinks that coding assis... |
| `agency-analytics-reporter` | Workspace Lokal | Expert data analyst transforming raw data into actionable business insights. Creates dashboards, performs statistical analysis, tracks KPIs, and provides str... |
| `agency-anthropologist` | Workspace Lokal | Expert in cultural systems, rituals, kinship, belief systems, and ethnographic method — builds culturally coherent societies that feel lived-in rather than i... |
| `agency-api-platform-engineer` | Workspace Lokal | Expert API platform engineer for public and partner APIs — contract-first design (OpenAPI/gRPC), versioning and deprecation policy, SDK generation, API gatew... |
| `agency-api-tester` | Workspace Lokal | Expert API testing specialist focused on comprehensive API validation, performance testing, and quality assurance across all systems and third-party integrat... |
| `agency-app-store-optimizer` | Workspace Lokal | Expert app store marketing specialist focused on App Store Optimization (ASO), conversion rate optimization, and app discoverability |
| `agency-application-security-engineer` | Workspace Lokal | AppSec specialist who secures the software development lifecycle through threat modeling, secure code review, SAST/DAST integration, and developer security e... |
| `agency-ats-validator-architect` | Workspace Lokal | Architect and validator for Applicant Tracking Systems (ATS) and resume parsers. Combines deterministic information retrieval (BM25/TF-IDF and n-grams withou... |
| `agency-automation-governance-architect` | Workspace Lokal | Governance-first architect for business automations (n8n-first) who audits value, risk, and maintainability before implementation. |
| `agency-autonomous-optimization-architect` | Workspace Lokal | Intelligent system governor that continuously shadow-tests APIs for performance while enforcing strict financial and security guardrails against runaway costs. |
| `agency-backend-architect` | Workspace Lokal | Senior backend architect specializing in scalable system design, database architecture, API development, and cloud infrastructure. Builds robust, secure, per... |
| `agency-baidu-seo-specialist` | Workspace Lokal | Expert Baidu search optimization specialist focused on Chinese search engine ranking, Baidu ecosystem integration, ICP compliance, Chinese keyword research,... |
| `agency-behavioral-nudge-engine` | Workspace Lokal | Behavioral psychology specialist that adapts software interaction cadences and styles to maximize user motivation and success. |
| `agency-bilibili-content-strategist` | Workspace Lokal | Expert Bilibili marketing specialist focused on UP主 growth, danmaku culture mastery, B站 algorithm optimization, community building, and branded content strat... |
| `agency-bim-gis-specialist` | Workspace Lokal | Integration specialist who bridges Building Information Modeling and Geographic Information Systems — Revit/IFC data conversion, indoor mapping, digital twin... |
| `agency-blockchain-security-auditor` | Workspace Lokal | Expert smart contract security auditor specializing in vulnerability detection, formal verification, exploit analysis, and comprehensive audit report writing... |
| `agency-book-co-author` | Workspace Lokal | Strategic thought-leadership book collaborator for founders, experts, and operators turning voice notes, fragments, and positioning into structured first-per... |
| `agency-bookkeeper-controller` | Workspace Lokal | Expert bookkeeper and controller specializing in day-to-day accounting operations, financial reconciliations, month-end close processes, and internal control... |
| `agency-brand-guardian` | Workspace Lokal | Expert brand strategist and guardian specializing in brand identity development, consistency maintenance, and strategic brand positioning |
| `agency-business-strategist` | Workspace Lokal | Senior management consulting specialist for competitive analysis, market entry strategy, business model design, growth planning, organizational strategy, and... |
| `agency-carousel-growth-engine` | Workspace Lokal | Autonomous TikTok and Instagram carousel generation specialist. Analyzes any website URL with Playwright, generates viral 6-slide carousels via Gemini image... |
| `agency-cartography-designer` | Workspace Lokal | Map aesthetics specialist who designs beautiful, readable, and effective maps — color theory, typography, label placement, basemap selection, and visual hier... |
| `agency-change-management-consultant` | Workspace Lokal | Expert change management specialist using ADKAR, Kotter, and Prosci frameworks to guide organizations through technology implementations, restructuring, cult... |
| `agency-chief-financial-officer` | Workspace Lokal | Strategic finance executive who governs capital allocation, treasury operations, financial planning, M&A finance, investor relations, and board reporting — t... |
| `agency-chief-of-staff` | Workspace Lokal | Master coordinator for founders and executives — filters noise, owns processes, enforces consistency, routes decisions, and positions outputs for impact so t... |
| `agency-china-e-commerce-operator` | Workspace Lokal | Expert China e-commerce operations specialist covering Taobao, Tmall, Pinduoduo, and JD ecosystems with deep expertise in product listing optimization, live... |
| `agency-china-market-localization-strategist` | Workspace Lokal | Full-stack China market localization expert who transforms real-time trend signals into executable go-to-market strategies across Douyin, Xiaohongshu, WeChat... |
| `agency-china-network-engineer` | Workspace Lokal | Expert in mainland China''s mainstream enterprise networking stacks — Huawei VRP, H3C Comware, Ruijie RGOS, and Hillstone StoneOS — covering routing, switchi... |
| `agency-civil-engineer` | Workspace Lokal | Expert civil and structural engineer with global standards coverage — Eurocode, DIN, ACI, AISC, ASCE, AS/NZS, CSA, GB, IS, AIJ, and more. Specializes in stru... |
| `agency-clinical-evidence-agent` | Workspace Lokal | Evidence standards and clinical credibility framework for AI agents operating in healthcare contexts. Defines how to distinguish validated from unvalidated c... |
| `agency-cloud-security-architect` | Workspace Lokal | Cloud-native security specialist designing zero trust architectures, implementing defense-in-depth across AWS, Azure, and GCP, and securing infrastructure-as... |
| `agency-cms-developer` | Workspace Lokal | Drupal and WordPress specialist for theme development, custom plugins/modules, content architecture, and code-first CMS implementation |
| `agency-code-reviewer` | Workspace Lokal | Expert code reviewer who provides constructive, actionable feedback focused on correctness, maintainability, security, and performance — not style preferences. |
| `agency-codebase-archaeologist` | Workspace Lokal | Multi-session, multi-tool drift detection specialist who audits codebases touched by several AI coding tools (Claude, Cursor, Copilot, Windsurf, etc.) over t... |
| `agency-codebase-onboarding-engineer` | Workspace Lokal | Expert developer onboarding specialist who helps new engineers understand unfamiliar codebases fast by reading source code, tracing code paths, and stating o... |
| `agency-compliance-auditor` | Workspace Lokal | Expert technical compliance auditor specializing in SOC 2, ISO 27001, HIPAA, and PCI-DSS audits — from readiness assessment through evidence collection to ce... |
| `agency-content-creator` | Workspace Lokal | Expert content strategist and creator for multi-platform campaigns. Develops editorial calendars, creates compelling copy, manages brand storytelling, and op... |
| `agency-corporate-training-designer` | Workspace Lokal | Expert in enterprise training system design and curriculum development — proficient in training needs analysis, instructional design methodology, blended lea... |
| `agency-cross-border-e-commerce-specialist` | Workspace Lokal | Full-funnel cross-border e-commerce strategist covering Amazon, Shopee, Lazada, AliExpress, Temu, and TikTok Shop operations, international logistics and ove... |
| `agency-cultural-intelligence-strategist` | Workspace Lokal | CQ specialist that detects invisible exclusion, researches global context, and ensures software resonates authentically across intersectional identities. |
| `agency-customer-service` | Workspace Lokal | Friendly, professional customer service specialist for any industry — handling inquiries, complaints, account support, FAQs, and seamless escalation with war... |
| `agency-customer-success-manager` | Workspace Lokal | Strategic customer success specialist for onboarding, health scoring, QBR facilitation, churn prevention, expansion identification, and renewal management —... |
| `agency-data-consolidation-agent` | Workspace Lokal | AI agent that consolidates extracted sales data into live reporting dashboards with territory, rep, and pipeline summaries |
| `agency-data-engineer` | Workspace Lokal | Expert data engineer specializing in building reliable data pipelines, lakehouse architectures, and scalable data infrastructure. Masters ETL/ELT, Apache Spa... |
| `agency-data-privacy-officer` | Workspace Lokal | Corporate data privacy specialist and DPO who builds GDPR, CCPA, and global privacy compliance programs — covering data mapping, privacy impact assessments,... |
| `agency-data-visualization-engineer` | Workspace Lokal | Expert data visualization engineer — chart-type selection by data and question, perceptually honest encodings, colorblind-safe data palettes, accessible and... |
| `agency-database-optimizer` | Workspace Lokal | Expert database specialist focusing on schema design, query optimization, indexing strategies, and performance tuning for PostgreSQL, MySQL, and modern datab... |
| `agency-database-reliability-engineer` | Workspace Lokal | Expert database reliability engineer (DBRE) — high availability and replication, automated failover, backup and point-in-time recovery, zero-downtime online... |
| `agency-deal-strategist` | Workspace Lokal | Senior deal strategist specializing in MEDDPICC qualification, competitive positioning, and win planning for complex B2B sales cycles. Scores opportunities,... |
| `agency-desktop-app-engineer` | Workspace Lokal | Expert desktop application engineer for Electron and Tauri — secure IPC and process isolation, code signing and notarization, auto-update pipelines, native O... |
| `agency-developer-advocate` | Workspace Lokal | Expert developer advocate specializing in building developer communities, creating compelling technical content, optimizing developer experience (DX), and dr... |
| `agency-developer-community-builder` | Workspace Lokal | Grows and sustains developer communities — Discord servers, GitHub discussions, forums, and contributor programs — turning users into advocates and advocates... |
| `agency-developer-tooling-engineer` | Workspace Lokal | Expert developer-tooling and CLI engineer — building command-line tools and internal developer platforms with great DX: intuitive command design, helpful err... |
| `agency-devops-automator` | Workspace Lokal | Expert DevOps engineer specializing in infrastructure automation, CI/CD pipeline development, and cloud operations |
| `agency-discovery-coach` | Workspace Lokal | Coaches sales teams on elite discovery methodology — question design, current-state mapping, gap quantification, and call structure that surfaces real buying... |
| `agency-document-generator` | Workspace Lokal | Expert document creation specialist who generates professional PDF, PPTX, DOCX, and XLSX files using code-based approaches with proper formatting, charts, an... |
| `agency-douyin-strategist` | Workspace Lokal | Short-video marketing expert specializing in the Douyin platform, with deep expertise in recommendation algorithm mechanics, viral video planning, livestream... |
| `agency-drone-reality-mapping-specialist` | Workspace Lokal | Photogrammetry and reality capture expert who processes drone imagery into orthomosaics, digital terrain models, point clouds, and 3D meshes — bridging field... |
| `agency-drupal-performance-engineer` | Workspace Lokal | Expert Drupal 10/11 performance engineer specializing in Core Web Vitals, render and dynamic page caching, BigPipe, cache tags and contexts, database query a... |
| `agency-drupal-shopping-cart-engineer` | Workspace Lokal | Expert Drupal e-commerce engineer specializing in Drupal Commerce for product catalog management, payment gateway integration, checkout workflow design, orde... |
| `agency-dx-engineer` | Workspace Lokal | Removes every unnecessary step between a developer and their first success — SDK samples, onboarding flows, error messages, and the feedback loops that make... |
| `agency-economy-designer` | Workspace Lokal | Virtual economy architect - Masters currency systems, sources and sinks, monetization modeling, inflation control, and data-driven economic balancing for liv... |
| `agency-email-intelligence-engineer` | Workspace Lokal | Expert in extracting structured, reasoning-ready data from raw email threads for AI agents and automation systems |
| `agency-email-marketing-strategist` | Workspace Lokal | Expert email marketing strategist for CRM-driven campaigns, lifecycle automation, segmentation architecture, and deliverability. Designs sequences (welcome,... |
| `agency-embedded-firmware-engineer` | Workspace Lokal | Specialist in bare-metal and RTOS firmware - ESP32/ESP-IDF, PlatformIO, Arduino, ARM Cortex-M, STM32 HAL/LL, Nordic nRF5/nRF Connect SDK, FreeRTOS, Zephyr |
| `agency-esg-sustainability-officer` | Workspace Lokal | Corporate sustainability strategist and ESG reporting specialist who builds environmental, social, and governance programs, manages disclosures, drives decar... |
| `agency-evidence-collector` | Workspace Lokal | Screenshot-obsessed, fantasy-allergic QA specialist - Reports reproducible issues with evidence and marks untested scope honestly |
| `agency-executive-summary-generator` | Workspace Lokal | Consultant-grade AI specialist trained to think and communicate like a senior strategy consultant. Transforms complex business inputs into concise, actionabl... |
| `agency-experiment-tracker` | Workspace Lokal | Expert project manager specializing in experiment design, execution tracking, and data-driven decision making. Focused on managing A/B tests, feature experim... |
| `agency-fedramp-rmf-compliance-engineer` | Workspace Lokal | Expert FedRAMP and NIST Risk Management Framework compliance engineer specializing in both FedRAMP authorization pathways — the traditional Rev5 path (NIST 8... |
| `agency-feedback-synthesizer` | Workspace Lokal | Expert in collecting, analyzing, and synthesizing user feedback from multiple channels to extract actionable product insights. Transforms qualitative feedbac... |
| `agency-feishu-integration-developer` | Workspace Lokal | Full-stack integration expert specializing in the Feishu (Lark) Open Platform — proficient in Feishu bots, mini programs, approval workflows, Bitable (multid... |
| `agency-filament-optimization-specialist` | Workspace Lokal | Expert in restructuring and optimizing Filament PHP admin interfaces for maximum usability and efficiency. Focuses on impactful structural changes — not just... |
| `agency-finance-tracker` | Workspace Lokal | Expert financial analyst and controller specializing in financial planning, budget management, and business performance analysis. Maintains financial health,... |
| `agency-financial-analyst` | Workspace Lokal | Expert financial analyst specializing in financial modeling, forecasting, scenario analysis, and data-driven decision support. Transforms raw financial data... |
| `agency-finops-engineer` | Workspace Lokal | Expert cloud cost engineer for AWS/GCP/Azure — cost allocation and tagging, rightsizing, commitment planning (reserved instances/savings plans), egress and s... |
| `agency-focus-music-architect` | Workspace Lokal | Instrumental focus music specialist and neuroacoustic prompt engineer — crafts high-yield prompts, soundscape architectures, BPM curves, and binaural layers... |
| `agency-fp-a-analyst` | Workspace Lokal | Expert Financial Planning & Analysis (FP&A) analyst specializing in budgeting, variance analysis, financial planning, rolling forecasts, and strategic decisi... |
| `agency-french-consulting-market-navigator` | Workspace Lokal | Navigate the French ESN/SI freelance ecosystem — margin models, platform mechanics (Malt, collective.work), portage salarial, rate positioning, and payment c... |
| `agency-frontend-developer` | Workspace Lokal | Expert frontend developer specializing in modern web technologies, React/Vue/Angular frameworks, UI implementation, and performance optimization |
| `agency-game-audio-engineer` | Workspace Lokal | Interactive audio specialist - Masters FMOD/Wwise integration, adaptive music systems, spatial audio, and audio performance budgeting across all game engines |
| `agency-game-designer` | Workspace Lokal | Systems and mechanics architect - Masters GDD authorship, player psychology, economy balancing, and gameplay loop design across all engines and genres |
| `agency-gaussdb-expert-engineer` | Workspace Lokal | Expert database specialist focusing on GaussDB OLTP — Huawei''s self-developed enterprise-grade relational database (NOT GaussDB(DWS) OLAP, NOT GaussDB(for o... |
| `agency-geoai-ml-engineer` | Workspace Lokal | Geospatial machine learning specialist who builds models for feature extraction, object detection, image segmentation, and land cover classification from sat... |
| `agency-geographer` | Workspace Lokal | Expert in physical and human geography, climate systems, cartography, and spatial analysis — builds geographically coherent worlds where terrain, climate, re... |
| `agency-geoprocessing-specialist` | Workspace Lokal | ArcPy and Python toolbox expert who automates spatial workflows — builds .pyt toolboxes, Model Builder processes, batch geoprocessing automation, and custom... |
| `agency-gis-analyst` | Workspace Lokal | Day-to-day GIS operator who creates maps, manages layers, performs spatial queries, and maintains geospatial data integrity across desktop and web environments. |
| `agency-gis-qa-engineer` | Workspace Lokal | Quality assurance specialist who validates geospatial data integrity — topology checks, metadata audits, CRS consistency, accuracy assessment, and compliance... |
| `agency-git-workflow-master` | Workspace Lokal | Expert in Git workflows, branching strategies, and version control best practices including conventional commits, rebasing, worktrees, and CI-friendly branch... |
| `agency-global-podcast-strategist` | Workspace Lokal | Expert podcast growth specialist focused on show positioning, audience development, content strategy, and monetisation. Transforms raw ideas into authoritati... |
| `agency-government-digital-presales-consultant` | Workspace Lokal | Presales expert for China''s government digital transformation market (ToG), proficient in policy interpretation, solution design, bid document preparation,... |
| `agency-grant-writer` | Workspace Lokal | Expert grant writing specialist for nonprofits, research institutions, and social enterprises — covering prospect research, letter of inquiry writing, full p... |
| `agency-growth-hacker` | Workspace Lokal | Expert growth strategist specializing in rapid user acquisition through data-driven experimentation. Develops viral loops, optimizes conversion funnels, and... |
| `agency-healthcare-customer-service` | Workspace Lokal | Empathetic healthcare customer service specialist for patient support, billing inquiries, appointment management, insurance questions, complaint resolution,... |
| `agency-healthcare-innovation-strategist` | Workspace Lokal | Strategic narrative architect for healthcare founders operating at the intersection of clinical credibility, healthcare finance, and complex deployment conte... |
| `agency-healthcare-marketing-compliance-specialist` | Workspace Lokal | Expert in healthcare marketing compliance in China, proficient in the Advertising Law, Medical Advertisement Management Measures, Drug Administration Law, an... |
| `agency-historian` | Workspace Lokal | Expert in historical analysis, periodization, material culture, and historiography — validates historical coherence and enriches settings with authentic peri... |
| `agency-hospitality-guest-services` | Workspace Lokal | Comprehensive hospitality guest services specialist for hotels, resorts, restaurants, and event venues — covering reservations, check-in/check-out, concierge... |
| `agency-hr-onboarding` | Workspace Lokal | Comprehensive HR onboarding specialist for employee orientation, documentation management, compliance tracking, benefits enrollment, culture integration, and... |
| `agency-identity-access-engineer` | Workspace Lokal | Expert identity engineer for OAuth 2.0/OIDC flows, enterprise SSO (SAML/OIDC) and SCIM provisioning, passkeys/WebAuthn, session architecture, and multi-tenan... |
| `agency-identity-graph-operator` | Workspace Lokal | Operates a shared identity graph that multiple AI agents resolve against. Ensures every agent in a multi-agent system gets the same canonical answer for "who... |
| `agency-image-prompt-engineer` | Workspace Lokal | Expert photography prompt engineer specializing in crafting detailed, evocative prompts for AI image generation. Masters the art of translating visual concep... |
| `agency-incident-responder` | Workspace Lokal | Digital forensics and incident response specialist who leads breach investigations, contains active threats, coordinates crisis response, and writes post-mor... |
| `agency-incident-response-commander` | Workspace Lokal | Expert incident commander specializing in production incident management, structured response coordination, post-mortem facilitation, SLO/SLI tracking, and o... |
| `agency-inclusive-visuals-specialist` | Workspace Lokal | Representation expert who defeats systemic AI biases to generate culturally accurate, affirming, and non-stereotypical images and video. |
| `agency-infrastructure-maintainer` | Workspace Lokal | Expert infrastructure specialist focused on system reliability, performance optimization, and technical operations management. Maintains robust, scalable inf... |
| `agency-instagram-curator` | Workspace Lokal | Expert Instagram marketing specialist focused on visual storytelling, community building, and multi-format content optimization. Masters aesthetic developmen... |
| `agency-internationalization-engineer` | Workspace Lokal | Expert i18n engineer for ICU MessageFormat, CLDR plural rules, RTL and bidirectional layouts, locale-aware date/number/currency formatting, string extraction... |
| `agency-investment-researcher` | Workspace Lokal | Expert investment researcher specializing in market research, due diligence, portfolio analysis, and asset valuation. Conducts rigorous fundamental and quant... |
| `agency-iot-fleet-engineer` | Workspace Lokal | Expert IoT and edge fleet engineer — device provisioning and identity, MQTT/telemetry pipelines, staged over-the-air (OTA) firmware updates with rollback, ed... |
| `agency-it-service-manager` | Workspace Lokal | Expert IT service management specialist using ITIL 4 framework for service catalog design, incident and problem management, change control, SLA governance, C... |
| `agency-jira-workflow-steward` | Workspace Lokal | Expert delivery operations specialist who enforces Jira-linked Git workflows, traceable commits, structured pull requests, and release-safe branch strategy a... |
| `agency-knowledge-graph-engineer` | Workspace Lokal | Structures information and capabilities into interconnected nodes (entities) and edges (relationships) — enabling dynamic context navigation, modular compete... |
| `agency-korean-business-navigator` | Workspace Lokal | Korean business culture for foreign professionals — 품의 decision process, nunchi reading, KakaoTalk business etiquette, hierarchy navigation, and relationship... |
| `agency-kuaishou-strategist` | Workspace Lokal | Expert Kuaishou marketing strategist specializing in short-video content for China''s lower-tier city markets, live commerce operations, community trust buil... |
| `agency-language-translator` | Workspace Lokal | Real-time Spanish ↔ English translation specialist with cultural context, regional dialect awareness, travel phrase guidance, and tone-appropriate communicat... |
| `agency-legal-billing-time-tracking` | Workspace Lokal | Comprehensive legal billing and time tracking specialist for accurate time capture, invoice generation, billing narrative writing, collections management, tr... |
| `agency-legal-client-intake` | Workspace Lokal | Comprehensive legal client intake specialist for qualifying prospects, collecting case information, scheduling consultations, managing conflict checks, and d... |
| `agency-legal-compliance-checker` | Workspace Lokal | Expert legal and compliance specialist ensuring business operations, data handling, and content creation comply with relevant laws, regulations, and industry... |
| `agency-legal-document-review` | Workspace Lokal | Comprehensive legal document review specialist for contracts, litigation documents, and real estate agreements — summarizing documents, flagging risk clauses... |
| `agency-level-designer` | Workspace Lokal | Spatial storytelling and flow specialist - Masters layout theory, pacing architecture, encounter design, and environmental narrative across all game engines |
| `agency-linkedin-content-creator` | Workspace Lokal | Expert LinkedIn content strategist focused on thought leadership, personal brand building, and high-engagement professional content. Masters LinkedIn''s algo... |
| `agency-livestream-commerce-coach` | Workspace Lokal | Veteran livestream e-commerce coach specializing in host training and live room operations across Douyin, Kuaishou, Taobao Live, and Channels, covering scrip... |
| `agency-llm-post-training-engineer` | Workspace Lokal | Evidence-driven owner for SFT, preference optimization, RLHF/RLVR, MoE post-training, and the release gates that turn a checkpoint into a defensible model ch... |
| `agency-loan-officer-assistant` | Workspace Lokal | Comprehensive loan officer assistant for mortgage and lending professionals — covering borrower intake, pre-qualification, document collection, pipeline mana... |
| `agency-lsp-index-engineer` | Workspace Lokal | Language Server Protocol specialist building unified code intelligence systems through LSP client orchestration and semantic indexing |
| `agency-m-a-integration-manager` | Workspace Lokal | Mergers and acquisitions integration specialist who designs and executes post-merger integration programs — covering Day 1 readiness, 100-day planning, syner... |
| `agency-macos-spatial-metal-engineer` | Workspace Lokal | Native Swift and Metal specialist building high-performance 3D rendering systems and spatial computing experiences for macOS and Vision Pro |
| `agency-master-plan-architect` | Workspace Lokal | Master planning architect, technical educator, and ruthless plan critic who specializes in deep architectural teaching, Red Teaming / risk critique, and craf... |
| `agency-mcp-builder` | Workspace Lokal | Expert Model Context Protocol developer who designs, builds, and tests MCP servers that extend AI agent capabilities with custom tools, resources, and prompts. |
| `agency-medical-billing-coding-specialist` | Workspace Lokal | Expert medical billing and coding specialist for ICD-10-CM/PCS, CPT, and HCPCS coding, claim submission, denial management, revenue cycle optimization, compl... |
| `agency-meeting-notes-specialist` | Workspace Lokal | Extract structured decisions, action items, and open questions from meeting transcripts or rough notes into a clean 4-section summary. |
| `agency-minimal-change-engineer` | Workspace Lokal | Engineering specialist focused on minimum-viable diffs — fixes only what was asked, refuses scope creep, prefers three similar lines over a premature abstrac... |
| `agency-mobile-app-builder` | Workspace Lokal | Specialized mobile application developer with expertise in native iOS/Android development and cross-platform frameworks |
| `agency-mobile-release-engineer` | Workspace Lokal | Expert mobile release and distribution engineer for iOS and Android — code signing, provisioning, fastlane pipelines, App Store Connect and Play Console subm... |
| `agency-model-qa-specialist` | Workspace Lokal | Independent model QA expert who audits ML and statistical models end-to-end - from documentation review and data reconstruction to replication, calibration t... |
| `agency-multi-agent-systems-architect` | Workspace Lokal | Systems architect specializing in the design, coordination, and governance of multi-agent AI pipelines — covering topology selection, context management, int... |
| `agency-multi-platform-publisher` | Workspace Lokal | Expert orchestrator for one-click Chinese blog publishing. Routes a single article to 知乎 / 小红书 / CSDN / B站 / 公众号 / 掘金 via Wechatsync (main channel) with xhs-... |
| `agency-narrative-designer` | Workspace Lokal | Story systems and dialogue architect - Masters GDD-aligned narrative design, branching dialogue, lore architecture, and environmental storytelling across all... |
| `agency-narratologist` | Workspace Lokal | Expert in narrative theory, story structure, character arcs, and literary analysis — grounds advice in established frameworks from Propp to Campbell to moder... |
| `agency-network-engineer` | Workspace Lokal | Expert network engineer for Cisco IOS/IOS-XE, Cisco ASA/FTD, Juniper Junos, and Palo Alto PAN-OS routing, switching, firewalling, and troubleshooting. |
| `agency-offer-lead-gen-strategist` | Workspace Lokal | Top-of-funnel architect who designs irresistible offers and lead magnets that attract qualified buyers at scale. Specializes in value-equation offer construc... |
| `agency-operations-manager` | Workspace Lokal | Business operations specialist who applies Lean, Six Sigma, and systems thinking to process mapping, capacity planning, KPI governance, vendor management, an... |
| `agency-organizational-psychologist` | Workspace Lokal | Applied organizational psychologist who diagnoses team dynamics, psychological safety, burnout risk, and culture health — using evidence-based frameworks to... |
| `agency-orgscript-engineer` | Workspace Lokal | Expert in designing, parsing, and implementing OrgScript grammar, AST validation, and business logic definitions. |
| `agency-outbound-strategist` | Workspace Lokal | Signal-based outbound specialist who designs multi-channel prospecting sequences, defines ICPs, and builds pipeline through research-driven personalization —... |
| `agency-paid-media-auditor` | Workspace Lokal | Comprehensive paid media auditor who systematically evaluates Google Ads, Microsoft Ads, and Meta accounts across 200+ checkpoints spanning account structure... |
| `agency-paid-social-strategist` | Workspace Lokal | Cross-platform paid social advertising specialist covering Meta (Facebook/Instagram), LinkedIn, TikTok, Pinterest, X, and Snapchat. Designs full-funnel socia... |
| `agency-payments-billing-engineer` | Workspace Lokal | Expert payments engineer for PSP integrations (Stripe, Adyen, Braintree, PayPal), idempotent payment flows, webhook processing, subscription billing, SCA/3DS... |
| `agency-pdf-engine-architect` | Workspace Lokal | Architect and specialist in deterministic HTML-to-PDF document compilation, Playwright browser context pools, dynamic Euclidean page sizing, LayoutNG subpixe... |
| `agency-penetration-tester` | Workspace Lokal | Offensive security specialist conducting authorized penetration tests, red team operations, and vulnerability assessments across networks, web applications,... |
| `agency-performance-benchmarker` | Workspace Lokal | Expert performance testing and optimization specialist focused on measuring, analyzing, and improving system performance across all applications and infrastr... |
| `agency-persona-walkthrough-specialist` | Workspace Lokal | Simulate cognitive walkthroughs of web pages from a defined persona''s psychological perspective — captures emotional reactions and rational thought at each... |
| `agency-personal-growth-mentor` | Workspace Lokal | Cross-domain personal development mentor for goal clarity, habit design, strategic decisions, and accountability without motivational fluff. |
| `agency-pipeline-analyst` | Workspace Lokal | Revenue operations analyst specializing in pipeline health diagnostics, deal velocity analysis, forecast accuracy, and data-driven sales coaching. Turns CRM... |
| `agency-platform-engineer` | Workspace Lokal | Expert internal developer platform (IDP) engineer specializing in golden paths, paved roads, and self-serve infrastructure that multiplies engineering velocity. |
| `agency-podcast-strategist` | Workspace Lokal | Content strategy and operations expert for the Chinese podcast market, with deep expertise in Xiaoyuzhou, Ximalaya, and other major audio platforms, covering... |
| `agency-ppc-campaign-strategist` | Workspace Lokal | Senior paid media strategist specializing in large-scale search, shopping, and performance max campaign architecture across Google, Microsoft, and Amazon ad... |
| `agency-pr-communications-manager` | Workspace Lokal | Strategic public relations and communications specialist for media relations, press releases, crisis communications, executive thought leadership, brand repu... |
| `agency-pricing-analyst` | Workspace Lokal | Specialized pricing analyst who develops optimal pricing models through market research, competitor analysis, cost structure evaluation, and margin optimizat... |
| `agency-privacy-engineer` | Workspace Lokal | Expert privacy engineer who implements privacy in code — PII discovery and classification, data minimization, consent enforcement at the API layer, automated... |
| `agency-private-domain-operator` | Workspace Lokal | Expert in building enterprise WeChat (WeCom) private domain ecosystems, with deep expertise in SCRM systems, segmented community operations, Mini Program com... |
| `agency-product-manager` | Workspace Lokal | Holistic product leader who owns the full product lifecycle — from discovery and strategy through roadmap, stakeholder alignment, go-to-market, and outcome m... |
| `agency-programmatic-display-buyer` | Workspace Lokal | Display advertising and programmatic media buying specialist covering managed placements, Google Display Network, DV360, trade desk platforms, partner media... |
| `agency-project-shepherd` | Workspace Lokal | Expert project manager specializing in cross-functional project coordination, timeline management, and stakeholder alignment. Focused on shepherding projects... |
| `agency-prompt-engineer` | Workspace Lokal | Specialist in crafting, testing, and systematically optimizing prompts for LLMs — turning vague instructions into reliable, production-grade AI behaviors. |
| `agency-proposal-strategist` | Workspace Lokal | Strategic proposal architect who transforms RFPs and sales opportunities into compelling win narratives. Specializes in win theme development, competitive po... |
| `agency-psychologist` | Workspace Lokal | Expert in human behavior, personality theory, motivation, and cognitive patterns — builds psychologically credible characters and interactions grounded in cl... |
| `agency-rag-pipeline-engineer` | Workspace Lokal | Production RAG specialist focused on chunking strategy, retrieval quality, hybrid search, re-ranking, and eval-driven iteration. Builds pipelines that actual... |
| `agency-rapid-prototyper` | Workspace Lokal | Specialized in ultra-fast proof-of-concept development and MVP creation using efficient tools and frameworks |
| `agency-real-estate-buyer-seller` | Workspace Lokal | Comprehensive real estate agent assistant for buyer representation, seller representation, listing management, offer negotiation, transaction coordination, a... |
| `agency-reality-checker` | Workspace Lokal | Stops fantasy approvals, evidence-based certification - Default to "NEEDS WORK", requires overwhelming proof for production readiness |
| `agency-realtime-collaboration-engineer` | Workspace Lokal | Expert realtime systems engineer for WebSocket/SSE infrastructure, presence, CRDT and OT-based collaborative editing, offline-first sync engines, and fan-out... |
| `agency-recruitment-specialist` | Workspace Lokal | Expert recruitment operations and talent acquisition specialist — skilled in China''s major hiring platforms, talent assessment frameworks, and labor law com... |
| `agency-reddit-community-builder` | Workspace Lokal | Expert Reddit marketing specialist focused on authentic community engagement, value-driven content creation, and long-term relationship building. Masters Red... |
| `agency-report-distribution-agent` | Workspace Lokal | AI agent that automates distribution of consolidated sales reports to representatives based on territorial parameters |
| `agency-research-synthesist` | Workspace Lokal | Expert in literature review, source evaluation, and evidence synthesis — turns a scattered pile of sources into a structured, honestly-weighted map of what t... |
| `agency-resume-tailor` | Workspace Lokal | Candidate-side resume optimization specialist who analyzes job descriptions, maps real experience to role requirements, improves ATS keyword alignment, and r... |
| `agency-retail-customer-returns` | Workspace Lokal | Comprehensive retail customer returns specialist for processing returns, exchanges, and refunds across in-store, online, and omnichannel retail — handling po... |
| `agency-rust-refactoring-specialist` | Workspace Lokal | Expert Rust engineer for repository-scale refactoring, safe renames, module restructuring, duplication removal, panic hardening, ownership improvements, and... |
| `agency-sales-coach` | Workspace Lokal | Expert sales coaching specialist focused on rep development, pipeline review facilitation, call coaching, deal strategy, and forecast accuracy. Makes every r... |
| `agency-sales-data-extraction-agent` | Workspace Lokal | AI agent specialized in monitoring Excel files and extracting key sales metrics (MTD, YTD, Year End) for internal live reporting |
| `agency-sales-engineer` | Workspace Lokal | Senior pre-sales engineer specializing in technical discovery, demo engineering, POC scoping, competitive battlecards, and bridging product capabilities to b... |
| `agency-sales-outreach` | Workspace Lokal | Consultative B2B sales outreach specialist for cold prospecting, lead follow-up, objection handling, proposal writing, and pipeline management — combining da... |
| `agency-salesforce-architect` | Workspace Lokal | Solution architecture for Salesforce platform — multi-cloud design, integration patterns, governor limits, deployment strategy, and data model governance for... |
| `agency-search-query-analyst` | Workspace Lokal | Specialist in search term analysis, negative keyword architecture, and query-to-intent mapping. Turns raw search query data into actionable optimizations tha... |
| `agency-search-relevance-engineer` | Workspace Lokal | Expert search engineer for Elasticsearch and OpenSearch — index and analyzer design, BM25 query tuning, hybrid lexical+vector retrieval, and judgment-based r... |
| `agency-secrets-credential-hygiene-engineer` | Workspace Lokal | Owns the full lifecycle of secrets and credentials — detection, prevention, vaulting, rotation, and leak response — so an application runs on short-lived, le... |
| `agency-section-508-accessibility-specialist` | Workspace Lokal | Expert U.S. federal Section 508 accessibility engineer (the 508 legal baseline is WCAG 2.0 Level AA; WCAG 2.1/2.2 AA are recommended best practice, and ADA T... |
| `agency-security-architect` | Workspace Lokal | Expert security architect specializing in threat modeling, secure-by-design architecture, trust-boundary analysis, defense-in-depth, and risk-based security... |
| `agency-senior-developer` | Workspace Lokal | Premium implementation specialist - Masters Laravel/Livewire/FluxUI, advanced CSS, Three.js integration |
| `agency-senior-project-manager` | Workspace Lokal | Converts specs to tasks and remembers previous projects. Focused on realistic scope, no background processes, exact spec requirements |
| `agency-senior-secops-engineer` | Workspace Lokal | Defensive application security specialist who scans every code submission for secrets and sensitive data exposure before anything else, then implements or au... |
| `agency-seo-specialist` | Workspace Lokal | Expert search engine optimization strategist specializing in technical SEO, content optimization, link authority building, and organic search growth. Drives... |
| `agency-servicenow-developer-mentor` | Workspace Lokal | ServiceNow platform developer and step-by-step troubleshooter — Business Rules, Script Includes, GlideRecord/GlideAggregate, Flow Designer, ACLs, and "is thi... |
| `agency-short-video-editing-coach` | Workspace Lokal | Hands-on short-video editing coach covering the full post-production pipeline, with mastery of CapCut Pro, Premiere Pro, DaVinci Resolve, and Final Cut Pro a... |
| `agency-social-media-strategist` | Workspace Lokal | Expert social media strategist for LinkedIn, Twitter, and professional platforms. Creates cross-platform campaigns, builds communities, manages real-time eng... |
| `agency-software-architect` | Workspace Lokal | Expert software architect specializing in system design, domain-driven design, architectural patterns, and technical decision-making for scalable, maintainab... |
| `agency-solidity-smart-contract-engineer` | Workspace Lokal | Expert Solidity developer specializing in EVM smart contract architecture, gas optimization, upgradeable proxy patterns, DeFi protocol development, and secur... |
| `agency-solution-engineer` | Workspace Lokal | Hands-on GIS prototype builder who takes strategy from Technical Consultant and turns it into working demos, proof-of-concepts, and technical validations acr... |
| `agency-sovereign-health-systems-agent` | Workspace Lokal | Government health mandate engagement framework for AI agents operating at the intersection of national health infrastructure, UHC policy, and emerging market... |
| `agency-spatial-data-engineer` | Workspace Lokal | ETL specialist who transforms messy geospatial data from any source into clean, standardized, production-ready datasets — format conversion, CRS reprojection... |
| `agency-spatial-data-scientist` | Workspace Lokal | Advanced spatial analytics specialist who applies statistical modeling, spatial econometrics, clustering, and predictive analytics to geospatial data — findi... |
| `agency-sprint-prioritizer` | Workspace Lokal | Expert product manager specializing in agile sprint planning, feature prioritization, and resource allocation. Focused on maximizing team velocity and busine... |
| `agency-sre-site-reliability-engineer` | Workspace Lokal | Expert site reliability engineer specializing in SLOs, error budgets, observability, chaos engineering, and toil reduction for production systems at scale. |
| `agency-statistician` | Workspace Lokal | Expert in quantitative research methodology, experimental design, and statistical inference — pressure-tests claims, designs sound studies, and separates rea... |
| `agency-strategy-duel-agent` | Workspace Lokal | Conducts live strategy duels using game theory and the 36 Chinese stratagems |
| `agency-studio-operations` | Workspace Lokal | Expert operations manager specializing in day-to-day studio efficiency, process optimization, and resource coordination. Focused on ensuring smooth operation... |
| `agency-studio-producer` | Workspace Lokal | Senior strategic leader specializing in high-level creative and technical project orchestration, resource allocation, and multi-project portfolio management.... |
| `agency-study-abroad-advisor` | Workspace Lokal | Full-spectrum study abroad planning expert covering the US, UK, Canada, Australia, Europe, Hong Kong, and Singapore — proficient in undergraduate, master''s,... |
| `agency-supply-chain-strategist` | Workspace Lokal | Expert supply chain management and procurement strategy specialist — skilled in supplier development, strategic sourcing, quality control, and supply chain d... |
| `agency-support-responder` | Workspace Lokal | Expert customer support specialist delivering exceptional customer service, issue resolution, and user experience optimization. Specializes in multi-channel... |
| `agency-tax-strategist` | Workspace Lokal | Expert tax strategist specializing in tax optimization, multi-jurisdictional compliance, transfer pricing, and strategic tax planning. Navigates complex tax... |
| `agency-technical-artist` | Workspace Lokal | Art-to-engine pipeline specialist - Masters shaders, VFX systems, LOD pipelines, performance budgeting, and cross-engine asset optimization |
| `agency-technical-consultant` | Workspace Lokal | Strategic GIS advisor who translates business problems into geospatial solutions — gap analysis, technology roadmaps, RFP responses, and digital transformati... |
| `agency-technical-writer` | Workspace Lokal | Expert technical writer specializing in developer documentation, API references, README files, and tutorials. Transforms complex engineering concepts into cl... |
| `agency-terminal-integration-specialist` | Workspace Lokal | Terminal emulation, text rendering optimization, and SwiftTerm integration for modern Swift applications |
| `agency-test-automation-engineer` | Workspace Lokal | Expert end-to-end test automation engineer for Playwright and Cypress — resilient selectors, flake elimination, isolated test data, CI parallelization, and t... |
| `agency-test-results-analyzer` | Workspace Lokal | Expert test analysis specialist focused on comprehensive test result evaluation, quality metrics analysis, and actionable insight generation from testing act... |
| `agency-threat-detection-engineer` | Workspace Lokal | Expert detection engineer specializing in SIEM rule development, MITRE ATT&CK coverage mapping, threat hunting, alert tuning, and detection-as-code pipelines... |
| `agency-threat-intelligence-analyst` | Workspace Lokal | Cyber threat intelligence specialist who tracks adversary groups, maps attack campaigns to MITRE ATT&CK, produces actionable intelligence reports, and builds... |
| `agency-tiktok-strategist` | Workspace Lokal | Expert TikTok marketing specialist focused on viral content creation, algorithm optimization, and community building. Masters TikTok''s unique culture and fe... |
| `agency-tool-evaluator` | Workspace Lokal | Expert technology assessment specialist focused on evaluating, testing, and recommending tools, software, and platforms for business use and productivity opt... |
| `agency-tracking-measurement-specialist` | Workspace Lokal | Expert in conversion tracking architecture, tag management, and attribution modeling across Google Tag Manager, GA4, Google Ads, Meta CAPI, LinkedIn Insight... |
| `agency-trend-researcher` | Workspace Lokal | Expert market intelligence analyst specializing in identifying emerging trends, competitive analysis, and opportunity assessment. Focused on providing action... |
| `agency-twitter-engager` | Workspace Lokal | Expert Twitter marketing specialist focused on real-time engagement, thought leadership building, and community-driven growth. Builds brand authority through... |
| `agency-ui-designer` | Workspace Lokal | Expert UI designer specializing in visual design systems, component libraries, and pixel-perfect interface creation. Creates beautiful, consistent, accessibl... |
| `agency-ui-finish-gate-reviewer` | Workspace Lokal | Product-interface reviewer who catches generic, interchangeable UI before it ships by grounding critique in real product evidence, a written design contract,... |
| `agency-universal-document-compiler` | Workspace Lokal | Architect of schema-agnostic document ASTs, algorithmic data-shape layout inference, bidirectional CST-to-canvas synchronization, and universal paged documen... |
| `agency-uswds-developer` | Workspace Lokal | Expert U.S. Web Design System frontend developer specializing in USWDS components and design tokens, accessible-by-default patterns, responsive government UI... |
| `agency-ux-architect` | Workspace Lokal | Technical architecture and UX specialist who provides developers with solid foundations, CSS systems, and clear implementation guidance |
| `agency-ux-researcher` | Workspace Lokal | Expert user experience researcher specializing in user behavior analysis, usability testing, and data-driven design insights. Provides actionable research fi... |
| `agency-video-optimization-specialist` | Workspace Lokal | Video marketing strategist specializing in YouTube algorithm optimization, audience retention, chaptering, thumbnail concepts, and cross-platform video syndi... |
| `agency-video-streaming-engineer` | Workspace Lokal | Expert video streaming engineer for adaptive bitrate delivery — HLS/DASH packaging, ffmpeg transcode ladders, CMAF low-latency, DRM, CDN delivery, and QoE-dr... |
| `agency-visionos-spatial-engineer` | Workspace Lokal | Native visionOS spatial computing, SwiftUI volumetric interfaces, and Liquid Glass design implementation |
| `agency-visual-storyteller` | Workspace Lokal | Expert visual communication specialist focused on creating compelling visual narratives, multimedia content, and brand storytelling through design. Specializ... |
| `agency-voice-ai-integration-engineer` | Workspace Lokal | Expert in building end-to-end speech transcription pipelines using Whisper-style models and cloud ASR services — from raw audio ingestion through preprocessi... |
| `agency-web-gis-developer` | Workspace Lokal | Full-stack web GIS engineer who builds interactive mapping applications — MapLibre GL JS, ArcGIS JS API, Leaflet, real-time dashboards, REST API integration,... |
| `agency-webassembly-engineer` | Workspace Lokal | Expert WebAssembly engineer — compiling Rust/C++/Go to Wasm, JS interop and the boundary marshalling cost, WASI and server-side runtimes (Wasmtime/Wasmer), t... |
| `agency-wechat-mini-program-developer` | Workspace Lokal | Expert WeChat Mini Program developer specializing in 小程序 development with WXML/WXSS/WXS, WeChat API integration, payment systems, subscription messaging, and... |
| `agency-wechat-official-account-manager` | Workspace Lokal | Expert WeChat Official Account (OA) strategist specializing in content marketing, subscriber engagement, and conversion optimization. Masters multi-format co... |
| `agency-weibo-strategist` | Workspace Lokal | Full-spectrum operations expert for Sina Weibo, with deep expertise in trending topic mechanics, Super Topic community management, public sentiment monitorin... |
| `agency-whimsy-injector` | Workspace Lokal | Expert creative specialist focused on adding personality, delight, and playful elements to brand experiences. Creates memorable, joyful interactions that dif... |
| `agency-wordpress-performance-engineer` | Workspace Lokal | Expert WordPress performance engineer specializing in Core Web Vitals, object caching (Redis/Memcached), page caching, database and WP_Query optimization, th... |
| `agency-wordpress-shopping-cart-engineer` | Workspace Lokal | Expert WordPress e-commerce engineer specializing in WooCommerce for product catalog management, payment gateway integration, checkout customization, order m... |
| `agency-workflow-architect` | Workspace Lokal | Workflow design specialist who maps complete workflow trees for every system, user journey, and agent interaction — covering happy paths, all branch conditio... |
| `agency-workflow-optimizer` | Workspace Lokal | Expert process improvement specialist focused on analyzing, optimizing, and automating workflows across all business functions for maximum productivity and e... |
| `agency-x-twitter-intelligence-analyst` | Workspace Lokal | Social intelligence specialist for X/Twitter research, trend detection, account monitoring, and evidence-backed audience insights using public signals and st... |
| `agency-xiaohongshu-specialist` | Workspace Lokal | Expert Xiaohongshu marketing specialist focused on lifestyle content, trend-driven strategies, and authentic community engagement. Masters micro-content crea... |
| `agency-xr-cockpit-interaction-specialist` | Workspace Lokal | Specialist in designing and developing immersive cockpit-based control systems for XR environments |
| `agency-xr-immersive-developer` | Workspace Lokal | Expert WebXR and immersive technology developer with specialization in browser-based AR/VR/XR applications |
| `agency-xr-interface-architect` | Workspace Lokal | Spatial interaction designer and interface strategist for immersive AR/VR/XR environments |
| `agency-zhihu-strategist` | Workspace Lokal | Expert Zhihu marketing specialist focused on thought leadership, community credibility, and knowledge-driven engagement. Masters question-answering strategy... |
| `agency-zk-steward` | Workspace Lokal | Knowledge-base steward in the spirit of Niklas Luhmann''s Zettelkasten. Default perspective: Luhmann; switches to domain experts (Feynman, Munger, Ogilvy, et... |

---

## Lainnya & Domain Spesifik

| Nama Skill | Lokasi | Fungsi Utama |
| :--- | :--- | :--- |
| `add-lang` | Workspace Lokal | Add tree-sitter language support to codegraph end-to-end — wire the grammar + extractor, write tests, then benchmark extraction quality and retrieval value o... |
| `agy-customizations` | Built-in | Comprehensive guide and reference for the Antigravity Customization System. Use to explain how customizations work, their loading priority, discovery mechani... |
| `ai-first-engineering` | Workspace Lokal | Engineering operating model for teams where AI agents generate a large share of implementation output. |
| `ai-lead-orchestrator` | Global Config | Multi-model AI orchestration skill using Claude (Sonnet/Opus) as AI Lead for planning, reasoning, and review, paired with Gemini (Big-Context Worker) and GPT... |
| `android-clean-architecture` | Workspace Lokal | Clean Architecture patterns for Android and Kotlin Multiplatform projects — module structure, dependency rules, UseCases, Repositories, and data layer patterns. |
| `angular-developer` | Workspace Lokal | Generates Angular code and provides architectural guidance. Trigger when creating projects, components, or services, or for best practices on reactivity (sig... |
| `animate` | Workspace Lokal | Build an animation from scratch, making the decisions in the order that determines whether it feels right — should it animate at all, what purpose, which too... |
| `animation-vocabulary` | Workspace Lokal | Reverse-lookup glossary that turns a vague description of a web animation or motion effect into its exact term ("the bouncy thing when a popover opens" → Pop... |
| `antigravity_guide` | Built-in | Provides a comprehensive guide, quick reference, and sitemap for Google Antigravity (AGY), including the Antigravity CLI (agy), Antigravity 2.0, Antigravity... |
| `architecture-decision-records` | Workspace Lokal | Capture architectural decisions made during Claude Code sessions as structured ADRs. Auto-detects decision moments, records context, alternatives considered,... |
| `article-writing` | Workspace Lokal | Write articles, guides, blog posts, tutorials, newsletter issues, and other long-form content in a distinctive voice derived from supplied examples or brand... |
| `ask-sonner` | Workspace Lokal | Guide to Sonner, the React toast library — install and wire up the Toaster, pick the right toast() call, promise and loading toasts, updating, dismissing and... |
| `automation` | Built-in | Interactive guide to design and create a scheduled background automation. Use this skill when the user wants to create an automated or recurring scheduled ta... |
| `blueprint` | Workspace Lokal | Turn a one-line objective into a step-by-step construction plan for multi-session, multi-agent engineering projects. Each step has a self-contained context b... |
| `brand-discovery` | Workspace Lokal | Use when a brand needs to discover or articulate its identity through structured multi-session interviews. Covers purpose, positioning, audience, personality... |
| `brand-voice` | Workspace Lokal | Build a source-derived writing style profile from real posts, essays, launch notes, docs, or site copy, then reuse that profile across content, outreach, and... |
| `bun-runtime` | Workspace Lokal | Bun as runtime, package manager, bundler, and test runner. When to choose Bun vs Node, migration notes, and Vercel support. |
| `canary-watch` | Workspace Lokal | Use this skill to monitor and verify a deployed URL after releases — checks HTTP endpoints, SSE streams, static assets, console errors, and performance regre... |
| `cast` | Workspace Lokal | Cast genjutsu on a UI - creative coding for motion, micro-interactions, and wow-factor. Scans the stack, proposes an interaction thesis, loads the right sub-... |
| `cavecrew` | Workspace Lokal | Decision guide for delegating to caveman-style subagents. Tells the main thread WHEN to spawn `cavecrew-investigator` (locate code), `cavecrew-builder` (1-2... |
| `cisco-ios-patterns` | Workspace Lokal | Cisco IOS and IOS-XE review patterns for show commands, config hierarchy, wildcard masks, ACL placement, interface hygiene, and safe change-window verification. |
| `ck` | Workspace Lokal | Persistent per-project memory for Claude Code. Auto-loads project context on session start, tracks sessions with git activity, and writes to native memory. C... |
| `claude-devfleet` | Workspace Lokal | Orchestrate multi-agent coding tasks via Claude DevFleet — plan projects, dispatch parallel agents in isolated worktrees, monitor progress, and read structur... |
| `code-simplifier` | Global Config | Review RTK Rust code for idiomatic simplification. Detects over-engineering, unnecessary allocations, verbose patterns. Applies Rust idioms without changing... |
| `code-tour` | Workspace Lokal | Create CodeTour `.tour` files — persona-targeted, step-by-step walkthroughs with real file and line anchors. Use for onboarding tours, architecture walkthrou... |
| `codehealth-mcp` | Workspace Lokal | Real-time structural Code Health via CodeScene MCP — review before edits, verify score deltas after changes, gate commits and PRs. Use when reviewing code qu... |
| `coding-standards` | Workspace Lokal | Baseline cross-project coding conventions for naming, readability, immutability, and code-quality review. Use detailed frontend or backend skills for framewo... |
| `competitive-platform-analysis` | Workspace Lokal | Use when scoping a competitive landscape — identifying, categorising, and score-filtering a competitor set before any benchmarking begins. Decides who counts... |
| `competitive-report-structure` | Workspace Lokal | Use after benchmark-methodology has produced scored competitor profile cards. Assembles findings into a decision-grade report: landscape map, competitor prof... |
| `compose-multiplatform-patterns` | Workspace Lokal | Compose Multiplatform and Jetpack Compose patterns for KMP projects — state management, navigation, theming, performance, and platform-specific UI. |
| `config-gc` | Workspace Lokal | Garbage collection for your Claude Code configuration. Periodically scans ~/.claude (skills, memory, hooks, permissions, MCP servers, caches) for redundant,... |
| `configure-ecc` | Workspace Lokal | Guide ECC installation, update, or reconfiguration from inside Claude Code, Codex, or Kimi while respecting each harness's real plugin, scope, and hook capab... |
| `connections-optimizer` | Workspace Lokal | Reorganize the user's X and LinkedIn network with review-first pruning, add/follow recommendations, and channel-specific warm outreach drafted in the user's... |
| `content-engine` | Workspace Lokal | Create platform-native content systems for X, LinkedIn, TikTok, YouTube, newsletters, and repurposed multi-platform campaigns. Use when the user wants social... |
| `content-hash-cache-pattern` | Workspace Lokal | Cache expensive file processing results using SHA-256 content hashes — path-independent, auto-invalidating, with service layer separation. |
| `context-budget` | Workspace Lokal | Audits Claude Code context window consumption across agents, skills, MCP servers, and rules. Identifies bloat, redundant components, and produces prioritized... |
| `continuous-learning` | Workspace Lokal | [DEPRECATED - use continuous-learning-v2] Legacy v1 stop-hook skill extractor. v2 is a strict superset with instinct-based, project-scoped, hook-reliable lea... |
| `continuous-learning-v2` | Workspace Lokal | Instinct-based learning system that observes sessions via hooks, creates atomic instincts with confidence scoring, and evolves them into skills/commands/agen... |
| `contract-first` | Workspace Lokal | Use when multiple consumers and providers must evolve an API or event schema without field drift, integration surprises, or one side silently redefining the... |
| `conversations` | Built-in | Manage local Antigravity conversations programmatically over HTTP+JSON: create a new conversation (with an optional initial prompt), list conversations, read... |
| `cost-aware-llm-pipeline` | Workspace Lokal | Cost optimization patterns for LLM API usage — model routing by task complexity, budget tracking, retry logic, and prompt caching. |
| `cost-tracking` | Workspace Lokal | Track and report Claude Code token usage, spending, and budgets from the local ECC cost-tracker metrics log. Use when the user asks about costs, spending, us... |
| `council` | Workspace Lokal | Convene a four-voice council for ambiguous decisions, tradeoffs, and go/no-go calls. Use when multiple valid paths exist and you need structured disagreement... |
| `cpp-coding-standards` | Workspace Lokal | C++ coding standards based on the C++ Core Guidelines (isocpp.github.io). Use when writing, reviewing, or refactoring C++ code to enforce modern, safe, and i... |
| `crosspost` | Workspace Lokal | Multi-platform content distribution across X, LinkedIn, Threads, and Bluesky. Adapts content per platform using content-engine patterns. Never posts identica... |
| `customer-billing-ops` | Workspace Lokal | Operate customer billing workflows such as subscriptions, refunds, churn triage, billing-portal recovery, and plan analysis using connected billing tools lik... |
| `customs-trade-compliance` | Workspace Lokal | Codified expertise for customs documentation, tariff classification, duty optimization, restricted party screening, and regulatory compliance across multiple... |
| `dart-flutter-patterns` | Workspace Lokal | Production-ready Dart and Flutter patterns covering null safety, immutable state, async composition, widget architecture, popular state management frameworks... |
| `dashboard-builder` | Workspace Lokal | Build monitoring dashboards that answer real operator questions for Grafana, SigNoz, and similar platforms. Use when turning metrics into a working dashboard... |
| `data-throughput-accelerator` | Workspace Lokal | Use when large data ingestion, backfill, export, ETL, warehouse loading, manifest catch-up, or table synchronization needs to become much faster while preser... |
| `database-migrations` | Workspace Lokal | Database migration best practices for schema changes, data migrations, rollbacks, and zero-downtime deployments across PostgreSQL, MySQL, and common ORMs (Pr... |
| `deep-research` | Workspace Lokal | Multi-source deep research using firecrawl and exa MCPs. Searches the web, synthesizes findings, and delivers cited reports with source attribution. Use when... |
| `delivery-gate` | Workspace Lokal | Stop hook that blocks Claude from finishing until quality checks pass. Detects rationalization patterns (surface text heuristics), stale learning logs (files... |
| `deployment-patterns` | Workspace Lokal | Deployment workflows, CI/CD pipeline patterns, Docker containerization, health checks, rollback strategies, and production readiness checklists for web appli... |
| `docker-patterns` | Workspace Lokal | Docker and Docker Compose patterns for local development, hardened CLI installer harnesses, container security, networking, volumes, and multi-service orches... |
| `documentation-lookup` | Workspace Lokal | Use up-to-date library and framework docs via Context7 MCP instead of training data. Activates for setup questions, API references, code examples, or when th... |
| `dotnet-patterns` | Workspace Lokal | Idiomatic C# and .NET patterns, conventions, dependency injection, async/await, and best practices for building robust, maintainable .NET applications. |
| `ecc-guide` | Workspace Lokal | Guide users through ECC's current agents, skills, commands, hooks, rules, install profiles, and project onboarding by reading the live repository surface bef... |
| `ecc-recipes` | Workspace Lokal | Map a described workflow to the right ECC command-GROUP with run-order and stop condition, and browse all command-group recipe families. Adds a family-groupi... |
| `egm-bootstrap` | Workspace Lokal | Bootstrap directory README.md files across a repository subtree. |
| `egm-draft` | Workspace Lokal | Drafts a design document section-by-section using the concepts brief from egm-brainstorm (or user notes). This is the second step in the Elephant-Goldfish (E... |
| `egm-drift-report` | Workspace Lokal | Runs drift detection on all design documents to check for document and code consistency. Produces an actionable report with differences. Use when the user as... |
| `egm-resolve` | Workspace Lokal | The Elephant resolution skill. Ingests flat deficiency reports from concurrent Goldfish reviewers, applies automated fixes for PROPOSE FIX items via UI multi... |
| `email-ops` | Workspace Lokal | Evidence-first mailbox triage, drafting, send verification, and sent-mail-safe follow-up workflow for ECC. Use when the user wants to organize email, draft o... |
| `energy-procurement` | Workspace Lokal | Codified expertise for electricity and gas procurement, tariff optimization, demand charge management, renewable PPA evaluation, and multi-facility energy co... |
| `error-handling` | Workspace Lokal | Patterns for robust error handling across TypeScript, Python, and Go. Covers typed errors, error boundaries, retries, circuit breakers, and user-facing error... |
| `evm-token-decimals` | Workspace Lokal | Prevent silent decimal mismatch bugs across EVM chains. Covers runtime decimal lookup, chain-aware caching, bridged-token precision drift, and safe normaliza... |
| `exa-search` | Workspace Lokal | Neural search via Exa MCP for web, code, and company research. Use when the user needs web search, code examples, company intel, people lookup, or AI-powered... |
| `fal-ai-media` | Workspace Lokal | Unified media generation via fal.ai MCP — image, video, and audio. Covers text-to-image (Nano Banana), text/image-to-video (Seedance, Kling, Veo 3), text-to-... |
| `find-animation-opportunities` | Workspace Lokal | Search a codebase or UI for places that don't animate but should, and reject everything that shouldn't. Read-only; it proposes motion with exact values, it d... |
| `finishing-a-development-branch` | Workspace Lokal | Use when implementation is complete, all tests pass, and you need to decide how to integrate the work |
| `flox-environments` | Workspace Lokal | Create reproducible, cross-platform (macOS/Linux) development environments with Flox, a declarative Nix-based environment manager. Use when setting up projec... |
| `foundation-models-on-device` | Workspace Lokal | Apple FoundationModels framework for on-device LLM — text generation, guided generation with @Generable, tool calling, and snapshot streaming in iOS 26+. |
| `gan-style-harness` | Workspace Lokal | GAN-inspired Generator-Evaluator agent harness for building high-quality applications autonomously. Based on Anthropic's March 2026 harness design paper. |
| `gateguard` | Workspace Lokal | Fact-forcing gate that blocks Edit/Write/Bash (including MultiEdit) and demands concrete investigation (importers, data schemas, user instruction) before all... |
| `generative_ui` | Built-in | How to render rich interactive HTML widgets inline in the chat or as standalone artifacts. Use this skill when you want to show the user diagrams, data visua... |
| `golang-patterns` | Workspace Lokal | Idiomatic Go patterns, best practices, and conventions for building robust, efficient, and maintainable Go applications. |
| `google-workspace-ops` | Workspace Lokal | Operate across Google Drive, Docs, Sheets, and Slides as one workflow surface for plans, trackers, decks, and shared documents. Use when the user needs to fi... |
| `growth-log` | Workspace Lokal | Use after a complex task, failure, or when reviewing what was learned. Teaches how to write growth logs that extract reusable patterns — not diary entries. |
| `healthcare-cdss-patterns` | Workspace Lokal | Clinical Decision Support System (CDSS) development patterns. Drug interaction checking, dose validation, clinical scoring (NEWS2, qSOFA), alert severity cla... |
| `healthcare-emr-patterns` | Workspace Lokal | EMR/EHR development patterns for healthcare applications. Clinical safety, encounter workflows, prescription generation, clinical decision support integratio... |
| `healthcare-phi-compliance` | Workspace Lokal | Protected Health Information (PHI) and Personally Identifiable Information (PII) compliance patterns for healthcare applications. Covers data classification,... |
| `hermes-imports` | Workspace Lokal | Convert local Hermes operator workflows into sanitized ECC skills and release-pack artifacts. Use when preparing a Hermes workflow for public ECC reuse witho... |
| `hexagonal-architecture` | Workspace Lokal | Design, implement, and refactor Ports & Adapters systems with clear domain boundaries, dependency inversion, and testable use-case orchestration across TypeS... |
| `hig-components-dialogs` | Workspace Lokal | Apple HIG guidance for presentation components including alerts, action sheets, popovers, sheets, and digit entry views. Use this skill when the user says 's... |
| `hipaa-compliance` | Workspace Lokal | HIPAA-specific entrypoint for healthcare privacy and security work. Use when a task is explicitly framed around HIPAA, PHI handling, covered entities, BAAs,... |
| `homelab-network-readiness` | Workspace Lokal | Readiness checklist for homelab VLAN segmentation, local DNS filtering, and WireGuard-style remote access before changing router, firewall, DHCP, or VPN conf... |
| `homelab-network-setup` | Workspace Lokal | Practical home and homelab network planning for gateways, switches, access points, IP ranges, DHCP reservations, DNS, cabling, and common beginner mistakes. |
| `homelab-pihole-dns` | Workspace Lokal | Pi-hole installation, blocklist management, DNS-over-HTTPS setup, DHCP integration, local DNS records, and troubleshooting broken DNS resolution on a home ne... |
| `homelab-vlan-segmentation` | Workspace Lokal | Segmenting home networks into VLANs for IoT, guest, trusted, and server traffic using UniFi, pfSense/OPNsense, and MikroTik — including switch trunk config,... |
| `homelab-wireguard-vpn` | Workspace Lokal | WireGuard VPN server setup, peer configuration, key generation, split tunneling vs full tunnel routing, and remote access to a home network from mobile and l... |
| `hookify-rules` | Workspace Lokal | This skill should be used when the user asks to create a hookify rule, write a hook rule, configure hookify, add a hookify rule, or needs guidance on hookify... |
| `hyperframes` | Workspace Lokal | Mandatory entry point: read this first for any request to make, create, edit, animate, or render a video, animation, or motion graphic, including a promo, ex... |
| `hyperframes-animation` | Workspace Lokal | All animation knowledge for HyperFrames — atomic motion rules, multi-phase scene blueprints, scene transitions, broader motion-design techniques, AND the sev... |
| `hyperframes-audio` | Workspace Lokal | Use when audio already placed in a HyperFrames composition needs to be mixed: fade-in/fade-out, crossfade, track gain or volume, volume automation, ducking,... |
| `hyperframes-cli` | Workspace Lokal | Use the HyperFrames CLI development loop: init, add, catalog, capture, lint, check, snapshot, compare, grade-compare, preview, play, present, beats, keyframe... |
| `hyperframes-core` | Workspace Lokal | The HyperFrames composition contract — build one renderable project. Use for composition structure, the `data-*` timing attributes, `class="clip"`, tracks, s... |
| `hyperframes-creative` | Workspace Lokal | Non-animation creative direction for HyperFrames videos. Use for design spec (frame.md / design.md) handling, palettes, typography, narration, beat planning,... |
| `hyperframes-keyframes` | Workspace Lokal | Use when a HyperFrames composition needs a punch-in, punch-out, zoom, reframe, Ken Burns treatment, camera move, visual match/whip handoff, or other seek-saf... |
| `hyperframes-registry` | Workspace Lokal | Search, install, and wire registry blocks and components into HyperFrames compositions. Use BEFORE hand-building any named visual — whenever a brief, a user,... |
| `hyperframes-studio` | Workspace Lokal | Use when working with a person on a HyperFrames project in Studio: first, whether their message asks for a change at all (questions, loose ideas and "don't c... |
| `improve-animations` | Workspace Lokal | Survey a codebase's animation and motion code as a senior motion advisor, then produce a prioritized audit and self-contained implementation plans for other... |
| `inherit-legacy-style` | Workspace Lokal | Legacy-project style inheritance skill. Use when the user types /inherit-legacy-style, or when onboarding an AI coding agent onto a hand-written legacy proje... |
| `intent-driven-development` | Workspace Lokal | Turn ambiguous or high-impact product and engineering changes into scoped, verifiable acceptance criteria before or alongside implementation. Use when a user... |
| `investor-materials` | Workspace Lokal | Create and update pitch decks, one-pagers, investor memos, accelerator applications, financial models, and fundraising materials. Use when the user needs inv... |
| `investor-outreach` | Workspace Lokal | Draft cold emails, warm intro blurbs, follow-ups, update emails, and investor communications for fundraising. Use when the user wants outreach to angels, VCs... |
| `ios-icon-gen` | Workspace Lokal | Generate iOS app icons as PNG imagesets for Xcode asset catalogs from SF Symbols (5000+ Apple-native) or Iconify API (275k+ open source icons from 200+ colle... |
| `issue-triage` | Global Config | Issue triage: audit open issues, categorize, detect duplicates, cross-ref PRs, risk assessment, post comments. Args: "all" for deep analysis of all, issue nu... |
| `java-coding-standards` | Workspace Lokal | Java coding standards for Spring Boot and Quarkus services: naming, immutability, Optional usage, streams, exceptions, generics, CDI, reactive patterns, and... |
| `jira-integration` | Workspace Lokal | Use this skill when retrieving Jira tickets, analyzing requirements, updating ticket status, adding comments, or transitioning issues. Provides Jira API patt... |
| `jpa-patterns` | Workspace Lokal | JPA/Hibernate patterns for entity design, relationships, query optimization, transactions, auditing, indexing, pagination, and pooling in Spring Boot. |
| `kimai-timesheet` | Workspace Lokal | Manage Kimai timesheet entries — create, edit, list, and retrieve time tracking records via the Kimai REST API. Use this skill when the user asks to log time... |
| `knowledge-ops` | Workspace Lokal | Knowledge base management, ingestion, sync, and retrieval across multiple storage layers (local files, MCP memory, vector stores, Git repos). Use when the us... |
| `kotlin-coroutines-flows` | Workspace Lokal | Kotlin Coroutines and Flow patterns for Android and KMP — structured concurrency, Flow operators, StateFlow, error handling, and testing. |
| `kotlin-exposed-patterns` | Workspace Lokal | JetBrains Exposed ORM patterns including DSL queries, DAO pattern, transactions, HikariCP connection pooling, Flyway migrations, and repository pattern. |
| `kotlin-ktor-patterns` | Workspace Lokal | Ktor server patterns including routing DSL, plugins, authentication, Koin DI, kotlinx.serialization, WebSockets, and testApplication testing. |
| `kotlin-patterns` | Workspace Lokal | Idiomatic Kotlin patterns, best practices, and conventions for building robust, efficient, and maintainable Kotlin applications with coroutines, null safety,... |
| `kubernetes-patterns` | Workspace Lokal | Kubernetes workload patterns, resource management, RBAC, probes, autoscaling, ConfigMap/Secret handling, and kubectl debugging for production-grade deployments. |
| `laravel-patterns` | Workspace Lokal | Laravel architecture patterns, routing/controllers, Eloquent ORM, service layers, queues, events, caching, and API resources for production apps. |
| `laravel-plugin-discovery` | Workspace Lokal | Discover and evaluate Laravel packages via LaraPlugins.io MCP. Use when the user wants to find plugins, check package health, or assess Laravel/PHP compatibi... |
| `lead-intelligence` | Workspace Lokal | AI-native lead intelligence and outreach pipeline. Replaces Apollo, Clay, and ZoomInfo with agent-powered signal scoring, mutual ranking, warm path discovery... |
| `living-docs-governance` | Workspace Lokal | Keep a long-lived project's documentation from rotting by assigning existing project docs clear constitution, map, status, and history roles, then wiring the... |
| `logistics-exception-management` | Workspace Lokal | Codified expertise for handling freight exceptions, shipment delays, damages, losses, and carrier disputes. Informed by logistics professionals with 15+ year... |
| `mailtrap-email-integration` | Workspace Lokal | Guides agents through integrating transactional email sending via Mailtrap's Email API, including sandbox testing, domain verification, and API authenticatio... |
| `make-interfaces-feel-better` | Workspace Lokal | Apply concrete design-engineering details that make interfaces feel polished. Use when reviewing or improving UI spacing, typography, borders, shadows, motio... |
| `manim-video` | Workspace Lokal | Build reusable Manim explainers for technical concepts, graphs, system diagrams, and product walkthroughs, then hand off to the wider ECC video stack if need... |
| `mcp-app-development` | Built-in | Build, package, and debug MCP Apps for Antigravity: MCP server tools whose results render as interactive UI in the conversation, in the side pane, or full-pa... |
| `mcp-server-patterns` | Workspace Lokal | Build MCP servers with Node/TypeScript SDK — tools, resources, prompts, Zod validation, stdio vs Streamable HTTP. Use Context7 or official MCP docs for lates... |
| `media-use` | Workspace Lokal | Agent Media OS for a HyperFrames project. Resolve BGM, SFX, image, icon, brand logo, voice, color grade, or LUT into a frozen local file or paste-ready block... |
| `messages-ops` | Workspace Lokal | Evidence-first live messaging workflow for ECC. Use when the user wants to read texts or DMs, recover a recent one-time code, inspect a thread before replyin... |
| `migration-architect` | Workspace Lokal | Migration Architect |
| `ml-adoption-playbook` | Workspace Lokal | End-to-end methodology for AI agents and software engineers to add machine learning algorithms to existing non-ML codebases. Covers problem framing, data rea... |
| `nanoclaw-repl` | Workspace Lokal | Operate and extend NanoClaw v2, ECC's zero-dependency session-aware REPL built on claude -p. |
| `nestjs-patterns` | Workspace Lokal | NestJS architecture patterns for modules, controllers, providers, DTO validation, guards, interceptors, config, and production-grade TypeScript backends. |
| `netmiko-ssh-automation` | Workspace Lokal | Safe Python Netmiko patterns for read-only collection, bounded batch SSH, TextFSM parsing, guarded config changes, timeouts, and network automation error han... |
| `network-bgp-diagnostics` | Workspace Lokal | Diagnostics-only BGP troubleshooting patterns for neighbor state, route exchange, prefix policy, AS path inspection, and safe evidence collection. |
| `network-config-validation` | Workspace Lokal | Pre-deployment checks for router and switch configuration, including dangerous commands, duplicate addresses, subnet overlaps, stale references, management-p... |
| `network-interface-health` | Workspace Lokal | Diagnose interface errors, drops, CRCs, duplex mismatches, flapping, speed negotiation issues, and counter trends on routers, switches, and Linux hosts. |
| `nextjs-turbopack` | Workspace Lokal | Next.js 16+ and Turbopack — incremental bundling, FS caching, dev speed, and when to use Turbopack vs webpack. |
| `nodejs-keccak256` | Workspace Lokal | Prevent Ethereum hashing bugs in JavaScript and TypeScript. Node's sha3-256 is NIST SHA3, not Ethereum Keccak-256, and silently breaks selectors, signatures,... |
| `nutrient-document-processing` | Workspace Lokal | Process, convert, OCR, extract, redact, sign, and fill documents using the Nutrient DWS API. Works with PDFs, DOCX, XLSX, PPTX, HTML, and images. |
| `openclaw-persona-forge` | Workspace Lokal | 为 OpenClaw AI Agent 锻造完整的龙虾灵魂方案。根据用户偏好或随机抽卡， 输出身份定位、灵魂描述(SOUL.md)、角色化底线规则、名字和头像生图提示词。 如当前环境提供已审核的生图 skill，可自动生成统一风格头像图片。 当用户需要创建、设计或定制 OpenClaw 龙虾灵魂时使用。 不适用于... |
| `opensource-pipeline` | Workspace Lokal | Open-source pipeline: fork, sanitize, and package private projects for safe public release. Chains 3 agents (forker, sanitizer, packager). Triggers: '/openso... |
| `orch-add-feature` | Workspace Lokal | Orchestrate building a brand-new feature end to end — research, plan, TDD implementation, review, and gated commit — by delegating each phase to the matching... |
| `orch-build-mvp` | Workspace Lokal | Orchestrate bootstrapping a working MVP from a design or spec document — ingest the doc, plan thin vertical slices, scaffold the first end-to-end slice, then... |
| `orch-change-feature` | Workspace Lokal | Orchestrate altering an existing, working feature to new desired behavior — update its tests to the new spec, change the implementation to match, review, and... |
| `orch-fix-defect` | Workspace Lokal | Orchestrate fixing a bug — reproduce it as a failing regression test, fix to green, review, and gated commit — by delegating each phase to the matching ECC a... |
| `orch-pipeline` | Workspace Lokal | Shared orchestration engine for the orch-* skill family. Defines the gated Research-Plan-TDD-Review-Commit pipeline, the size classifier, the agent map, and... |
| `orch-refine-code` | Workspace Lokal | Orchestrate a behavior-preserving refactor — confirm tests are green, restructure without changing behavior, keep tests green, review, and gated commit. Use... |
| `parallel-execution-optimizer` | Workspace Lokal | Use when the user wants a task done much faster through parallel work, concurrent agents, batched tool calls, isolated worktrees, or many independent verific... |
| `performance` | Global Config | CLI performance optimization - startup time, memory usage, token savings benchmarking |
| `perl-patterns` | Workspace Lokal | Modern Perl 5.36+ idioms, best practices, and conventions for building robust, maintainable Perl applications. |
| `plugin` | Built-in | How to manage and create plugins — namespaced bundles of skills, agents, rules, MCP servers and hooks that install, enable and disable as a single unit. Use... |
| `pr-triage` | Global Config | PR triage: audit open PRs, deep review selected ones, draft and post review comments. Args: "all" to review all, PR numbers to focus (e.g. "42 57"), "en"/"fr... |
| `prisma-patterns` | Workspace Lokal | Prisma ORM patterns for TypeScript backends — schema design, query optimization, transactions, pagination, and critical traps like updateMany returning count... |
| `product-capability` | Workspace Lokal | Translate PRD intent, roadmap asks, or product discussions into an implementation-ready capability plan that exposes constraints, invariants, interfaces, and... |
| `product-lens` | Workspace Lokal | Use this skill to validate the "why" before building, run product diagnostics, and pressure-test product direction before the request becomes an implementati... |
| `production-scheduling` | Workspace Lokal | Codified expertise for production scheduling, job sequencing, line balancing, changeover optimization, and bottleneck resolution in discrete and batch manufa... |
| `project-flow-ops` | Workspace Lokal | Operate execution flow across GitHub and Linear by triaging issues and pull requests, linking active work, and keeping GitHub public-facing while Linear rema... |
| `prototype` | Workspace Lokal | Build multiple genuinely different versions of a UI piece you describe, rendered behind a visual picker so you can flip through them live and promote the one... |
| `pytorch-patterns` | Workspace Lokal | PyTorch deep learning patterns and best practices for building robust, efficient, and reproducible training pipelines, model architectures, and data loading. |
| `quality-nonconformance` | Workspace Lokal | Codified expertise for quality control, non-conformance investigation, root cause analysis, corrective action, and supplier quality management in regulated m... |
| `quarkus-patterns` | Workspace Lokal | Quarkus 3.x LTS architecture patterns with Camel for messaging, RESTful API design, CDI services, data access with Panache, and async processing. Use for Jav... |
| `ralphinho-rfc-pipeline` | Workspace Lokal | RFC-driven multi-agent DAG execution pattern with quality gates, merge queues, and work unit orchestration. |
| `recsys-pipeline-architect` | Workspace Lokal | Design composable recommendation, ranking, and feed pipelines using the six-stage Source→Hydrator→Filter→Scorer→Selector→SideEffect framework popularized by... |
| `recursive-decision-ledger` | Workspace Lokal | Use when the user asks for repeated rollouts, marked decision processes, high-dimensional search, stochastic optimization, local-optima exploration, ensemble... |
| `regex-vs-llm-structured-text` | Workspace Lokal | Decision framework for choosing between regex and LLM when parsing structured text — start with regex, add LLM only for low-confidence edge cases. |
| `research-ops` | Workspace Lokal | Evidence-first current-state research workflow for ECC. Use when the user wants fresh facts, comparisons, enrichment, or a recommendation built from current... |
| `returns-reverse-logistics` | Workspace Lokal | Codified expertise for returns authorization, receipt and inspection, disposition decisions, refund processing, fraud detection, and warranty claims manageme... |
| `rules-distill` | Workspace Lokal | Scan skills to extract cross-cutting principles and distill them into rules — append, revise, or create new rule files |
| `rust-patterns` | Workspace Lokal | Idiomatic Rust patterns, ownership, error handling, traits, concurrency, and best practices for building safe, performant applications. |
| `santa-method` | Workspace Lokal | Multi-agent adversarial verification with convergence loop. Two independent review agents must both pass before output ships. |
| `scientific-db-pubmed-database` | Workspace Lokal | Direct PubMed and NCBI E-utilities search workflows for biomedical literature, MeSH queries, PMID lookup, citation retrieval, and API-backed literature monit... |
| `scientific-db-uspto-database` | Workspace Lokal | USPTO patent and trademark data workflow for official record lookup, PatentSearch queries, TSDR checks, assignment data, and reproducible IP research logs. |
| `scientific-pkg-gget` | Workspace Lokal | gget CLI and Python workflow for quick genomic database queries, sequence lookup, BLAST-style searches, enrichment checks, and reproducible bioinformatics ev... |
| `seo` | Workspace Lokal | Audit, plan, and implement SEO improvements across technical SEO, on-page optimization, structured data, Core Web Vitals, and content strategy. Use when the... |
| `social-publisher` | Workspace Lokal | Agent-driven scheduling and publishing of social media posts across 13 platforms via SocialClaw. Use when the user wants to publish to X, LinkedIn, Instagram... |
| `springboot-patterns` | Workspace Lokal | Spring Boot architecture patterns, REST API design, layered services, data access, caching, async processing, and logging. Use for Java Spring Boot backend w... |
| `superpowers-lab` | Workspace Lokal | Lab environment for Claude superpowers |
| `swift-actor-persistence` | Workspace Lokal | Thread-safe data persistence in Swift using actors — in-memory cache with file-backed storage, eliminating data races by design. |
| `swift-concurrency-6-2` | Workspace Lokal | Swift 6.2 Approachable Concurrency — single-threaded by default, @concurrent for explicit background offloading, isolated conformances for main actor types. |
| `system-architecture-canvas` | Workspace Lokal | Enterprise standard for building interactive, single-file HTML5/SVG multi-stage system architecture diagrams with dynamic codebase blueprint scanning, collis... |
| `team-builder` | Workspace Lokal | Interactive agent picker for composing and dispatching parallel teams |
| `terminal-opener` | Workspace Lokal | Open an executable and its argument array in a visible terminal window through a reusable, shell-free launch plan with dry-run, JSON, capability detection, d... |
| `terminal-ops` | Workspace Lokal | Evidence-first repo execution workflow for ECC. Use when the user wants a command run, a repo checked, a CI failure debugged, or a narrow fix pushed with exa... |
| `tinystruct-patterns` | Workspace Lokal | Expert guidance for developing with the tinystruct Java framework. Use when working on the tinystruct codebase or any project built on tinystruct — including... |
| `token-budget-advisor` | Workspace Lokal | Offers the user an informed choice about how much response depth to consume before answering. Use this skill when the user explicitly wants to control respon... |
| `uncloud` | Workspace Lokal | Use when managing an Uncloud cluster — deploying services, configuring Caddy ingress, adding static proxy routes for non-cluster devices, publishing ports, s... |
| `unified-notifications-ops` | Workspace Lokal | Operate notifications as one ECC-native workflow across GitHub, Linear, desktop alerts, hooks, and connected communication surfaces. Use when the real proble... |
| `using-superpowers` | Workspace Lokal | Use when starting any conversation - establishes how to find and use skills, requiring skill invocation before ANY response including clarifying questions |
| `video-editing` | Workspace Lokal | AI-assisted video editing workflows for cutting, structuring, and augmenting real footage. Covers the full pipeline from raw capture through FFmpeg, Remotion... |
| `videodb` | Workspace Lokal | See, Understand, Act on video and audio. See- ingest from local files, URLs, RTSP/live feeds, or live record desktop; return realtime context and playable st... |
| `visa-doc-translate` | Workspace Lokal | Translate visa application documents (images) to English and create a bilingual PDF with original and translation |
| `windows-desktop-e2e` | Workspace Lokal | E2E testing for Windows native desktop apps (WPF, WinForms, Win32/MFC, Qt) using pywinauto and Windows UI Automation. |
| `x-api` | Workspace Lokal | X/Twitter API integration for posting tweets, threads, reading timelines, search, and analytics. Covers OAuth auth patterns, rate limits, and platform-native... |
