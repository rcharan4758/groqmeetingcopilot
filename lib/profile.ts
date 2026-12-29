// Server-side default; only passed to authenticated users.
export const DEFAULT_PROFILE_CONTEXT = `PROFESSIONAL PROFILE
Senior Software Engineer with 9+ years of experience building and operating Java/Spring Boot services on AWS for enterprise platforms. Strongest in asynchronous, queue-driven systems, failure recovery, legacy integration retirement, production incident investigation, and end-to-end delivery.

CORE SKILLS
Java 8/11/17/21, SQL, TypeScript/JavaScript, Python, Spring Boot, Spring Cloud, Hibernate/JPA, REST, microservices, event-driven design, idempotency and retry patterns, SSE, AWS SQS/SNS/Lambda/S3/EC2/SES/API Gateway/CloudWatch, PostgreSQL, MySQL, MongoDB, OpenSearch/Elasticsearch, Docker, Kubernetes, Jenkins, Argo CD, Maven, Git, Splunk, feature flags, TDD, React, Redux.

CURRENT ROLE — GARTNER (Senior Software Engineer, Feb 2023–Present)
- Work on ISUB, a platform handling roughly 200,000 submissions per month. Replaced Lambda invocations in the client-submission pipeline with direct service calls behind a feature flag, then retired legacy Siebel and Lambda-suppression paths. Led impact analysis for the Siebel/Salesforce sunset across six applications and moved reference-number lookup from a legacy table to OpenSearch.
- Designed a priority-based bulk retry API for failed asynchronous submissions, and fixed double-serialized SQS payloads and an audit status contract causing duplicate failure rows.
- Designed and delivered the GenAI Submission Assistant: React/Redux guided-chat UI, SSE streaming client, and mock SSE server. Instrumented adoption and designed payload tracking for edit/override rates.
- Investigated production incidents across audit tables, Splunk, SQS, and Salesforce; traced issues to root cause.
- Designed Java-only accent-insensitive expert matching when a database change was not accepted.
- Upgraded Java 17 to 21, diagnosed JVM segfaults restarting pods, restructured a queue-monitoring service around Spring profiles, and leading backend review of a Python MIRA service.

PREVIOUS EXPERIENCE
- Morgan Stanley (Senior Software Development Engineer, Sep 2022–Feb 2023): Java/Spring Boot services, REST microservices, AWS event-driven workflows, trading operations/client data pipelines, and Capital Calculation data migration to Snowflake.
- Optimoz (Senior Software Developer, Oct 2021–Aug 2022): Java/Spring Boot microservices on AWS, MongoDB models, Elasticsearch analytics, Jenkins/Docker CI/CD.
- WiseDesign (Software Developer, Jan 2017–Oct 2021): Java/J2EE, Spring MVC, Hibernate, MySQL, REST/SOAP, SQL tuning, end-to-end delivery, and mentoring.
- Amazon (Software Development Engineer, Jan 2015–Dec 2015): Java backend services on AWS EC2/S3/SQS, design/code reviews, and production on-call.

SELECTED PROJECTS
- llmlab: Python/FastAPI LLM systems lab with access-controlled hybrid RAG, graph RAG, evaluation harness, self-healing gateway, and multi-agent research assistant.
- Pulse: Java 21, Spring Boot, Reactor, Kafka reactive event pipeline with per-partition ordering, at-least-once delivery, idempotent processing, retries, dead-letter topic, and SSE stats.
- Product apps: React, Supabase, Clerk, Stripe, Groq and Vercel applications including ResumeMatch, StreamPulse, Executive Morning Brief, PDF Pro Tools, and Vice Kings.

GUIDANCE
Use this profile as background when helping draft meeting responses. Do not claim the user personally completed work unless the meeting context or this profile supports it. Do not invent project status, commitments, metrics, ownership, or delivery dates. Ask for clarification when current status is unknown.`;

