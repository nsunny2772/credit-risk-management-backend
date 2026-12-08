# Agentic Credit Risk Workbench

## 1. Project Overview

Build a multi-tenant, B2B, AI-powered Credit Risk Assessment and Loan Eligibility platform for banks, NBFCs, and other financial lending institutions.

The platform enables financial institutions to upload their internal lending policies, create loan applications, submit borrower financial documents, and perform AI-powered credit risk assessments based on their organization-specific policies.

The primary objective is to reduce manual credit risk assessment time while improving consistency, explainability, and auditability.

The application focuses on pre-loan eligibility assessment and credit risk evaluation.

## 2. Target Customers

- Banks
- Non-Banking Financial Companies (NBFCs)
- Financial lending institutions
- Business loan providers
- Credit underwriting teams

Each customer is treated as an independent tenant with its own policies, users, loan applications, documents, and assessment reports.

## 3. Core Business Workflows

The application consists of two primary workflows:

### Workflow 1: Organization Policy Onboarding

1. A financial institution registers its organization on the platform.
2. The organization uploads its internal policy documents.
3. The platform extracts and processes the document content.
4. Relevant document chunks are converted into vector embeddings.
5. Documents, metadata, and embeddings are stored in the organization's isolated knowledge base.
6. AI extracts structured eligibility criteria, risk assessment rules, and scoring guidelines where available.
7. Extracted rules are verified and approved by authorized organization users before activation.
8. The approved policies become available for future loan assessments.

Supported policy documents may include:

- Loan eligibility policies
- Credit underwriting guidelines
- Credit risk assessment policies
- Income requirements
- Debt-to-income requirements
- Credit scoring methodologies
- Loan product-specific policies
- Regulatory and compliance guidelines
- Risk classification policies
- Rejection and exception criteria

Policies must support versioning so that every assessment can be traced back to the policy version used during evaluation.

### Workflow 2: Loan Application Assessment

1. An authorized organization user creates a new loan application.
2. The user enters basic borrower information and requested loan details.
3. The user uploads supporting financial documents.
4. The system processes and extracts structured financial information from the uploaded documents.
5. The extracted information is validated and normalized.
6. Multiple specialized AI agents analyze different aspects of the borrower's financial profile.
7. Agents retrieve relevant organization-specific policies using Agentic RAG.
8. The system evaluates financial metrics against applicable eligibility criteria.
9. Individual assessment findings are aggregated.
10. The system calculates a credit risk score using an approved scoring methodology.
11. A detailed loan eligibility assessment report is generated.
12. The credit analyst reviews the assessment and makes the final lending decision.

## 4. Supported Borrower Documents

The platform should support documents such as:

- Bank statements
- Previous loan history
- Existing loan details
- Loan repayment schedules
- Credit bureau reports
- Income statements
- Balance sheets
- Profit and loss statements
- Income tax returns
- GST returns
- Business financial statements
- Other organization-specific supporting documents

Document requirements may vary depending on the organization, loan product, and borrower type.

## 5. Document Processing Pipeline

The document processing pipeline is responsible for:

- File upload and validation
- Document classification
- Text extraction
- OCR for scanned documents
- Table extraction
- Structured financial data extraction
- Data normalization
- Duplicate detection
- Missing information identification
- Extraction confidence evaluation
- Source-level evidence tracking

Original documents must be preserved.

Extracted financial information must retain references to the original document, page number, and relevant source content wherever possible.

Missing or uncertain information must be explicitly identified rather than fabricated.

## 6. Multi-Agent Architecture

The proposed architecture uses four specialized AI agents that can execute in parallel after the required financial information has been extracted.

### Agent 1: Cash Flow Analysis Agent

Responsibilities:

- Analyze bank statements.
- Identify income and expense patterns.
- Evaluate cash-flow stability.
- Identify recurring income.
- Detect unusual transactions.
- Identify declining revenue.
- Assess financial liquidity.
- Retrieve applicable cash-flow policies.

### Agent 2: Credit History Analysis Agent

Responsibilities:

- Analyze previous loan history.
- Evaluate historical repayment behavior.
- Identify missed or delayed repayments.
- Analyze available credit bureau information.
- Identify previous defaults and delinquencies.
- Retrieve applicable credit history policies.

### Agent 3: Debt and Repayment Capacity Agent

Responsibilities:

- Analyze existing loan obligations.
- Identify outstanding liabilities.
- Evaluate monthly debt obligations.
- Assess debt-to-income ratio.
- Assess repayment capacity.
- Evaluate the impact of the proposed loan.
- Retrieve applicable debt and repayment policies.

### Agent 4: Policy Compliance Agent

Responsibilities:

- Retrieve applicable organization-specific policies.
- Identify loan product eligibility requirements.
- Evaluate qualitative policy requirements.
- Identify policy violations and exceptions.
- Identify missing mandatory documents.
- Provide source-linked policy evidence.
- Identify conflicting or ambiguous policy requirements.

Agents must return structured findings rather than unstructured text alone.

Agents must not independently approve or reject loan applications.

## 7. Agentic RAG

Implement Agentic Retrieval-Augmented Generation to retrieve relevant organization-specific policies during loan assessments.

The retrieval workflow should support:

- Semantic search
- Metadata filtering
- Tenant-specific retrieval
- Loan product-specific filtering
- Policy version filtering
- Query rewriting
- Reranking
- Retrieved evidence relevance evaluation
- Conditional additional retrieval
- Source citations

Agents should determine whether the retrieved information is sufficient and perform additional retrieval when necessary, within predefined execution limits.

RAG provides policy knowledge and supporting evidence. It must not silently invent eligibility rules or override approved policies.

## 8. Financial Calculation and Policy Evaluation

Financial calculations must be performed using deterministic backend functions rather than relying entirely on LLM-generated calculations.

Examples include:

- Debt-to-income ratio
- Monthly average income
- Monthly average expenses
- Outstanding debt
- Existing EMI obligations
- Proposed EMI obligations
- Revenue growth or decline
- Debt service coverage ratio
- Cash-flow ratios

The platform should support configurable, organization-specific policy rules.

AI may extract candidate rules from uploaded policy documents, but executable rules must be validated and approved before activation.

The system must not hardcode a single lending policy across all customers.

## 9. Credit Risk Scoring

The platform must generate an explainable credit risk assessment score based on verified financial metrics, applicable policies, and an approved scoring methodology.

The scoring system should support:

- Individual assessment category scores
- Configurable scoring weights
- Configurable eligibility thresholds
- Mandatory eligibility conditions
- Policy violations
- Risk classifications
- Missing information handling
- Score calculation explanations
- Scoring methodology versioning

A high aggregate score must not override mandatory eligibility conditions.

The final scoring methodology is a configurable design decision that must be finalized based on customer requirements. Do not assume arbitrary scoring weights or thresholds.

## 10. Assessment Report

The generated assessment report should contain:

- Borrower information
- Requested loan information
- Overall credit risk score
- Individual assessment category scores
- Loan eligibility recommendation
- Financial summary
- Positive financial indicators
- Identified risk factors
- Policy compliance results
- Policy violations
- Missing or inconsistent information
- Supporting document evidence
- Applicable policy citations
- Recommended follow-up actions
- Assessment confidence and limitations

Every material finding should be traceable to financial documents, calculated metrics, or applicable policy clauses.

## 11. Human-in-the-Loop

The platform acts as a decision-support system for credit analysts.

Authorized analysts must be able to:

- Review extracted financial information.
- Verify assessment findings.
- Inspect supporting evidence.
- Correct inaccurate extracted information.
- Request additional documents.
- Trigger reassessment.
- Review policy exceptions.
- Approve or reject the loan application according to their organization's authorization workflow.

The AI system must not independently make the final lending decision.

## 12. Multi-Tenant Architecture

Every financial institution must have isolated access to its own:

- Users
- Policy documents
- Policy rules
- Vector embeddings
- Loan applications
- Borrower documents
- Financial information
- Assessment reports
- Audit logs

Tenant isolation must be enforced at the API, database, object storage, vector retrieval, and AI tool execution layers.

An AI agent belonging to one organization must never access another organization's information.

## 13. Proposed Technology Stack

### Frontend

- React.js
- TypeScript

### Backend

- Node.js
- TypeScript
- REST APIs

### AI and Agent Orchestration

- Python
- LangChain
- LangGraph
- LLM APIs
- Agentic RAG

### Tool Integration

- Model Context Protocol (MCP)
- Controlled, tenant-scoped financial data tools

### Database

- Neon PostgreSQL
- pgvector

### Document Storage

- S3-compatible object storage

### Background Processing

- Redis
- BullMQ

### Infrastructure

- Docker
- AWS
- CI/CD pipelines

## 14. High-Level Architecture

```text
Financial Institution
        |
        v
React Dashboard
        |
        v
Node.js Backend
        |
        +-- Authentication and Tenant Management
        |
        +-- Policy Management
        |
        +-- Loan Application Management
        |
        +-- Document Processing
        |
        +-- Financial Calculation Engine
        |
        v
LangGraph Agent Orchestration
        |
        +-- Cash Flow Analysis Agent
        +-- Credit History Analysis Agent
        +-- Debt and Repayment Capacity Agent
        +-- Policy Compliance Agent
        |
        +-- Agentic RAG
        +-- MCP Financial Data Tools
        |
        v
Assessment Aggregation
        |
        v
Configurable Credit Risk Scoring
        |
        v
Assessment Report
        |
        v
Human Analyst Review
        |
        v
Final Lending Decision
```

## 15. Non-Functional Requirements

- Strong tenant isolation
- Role-based access control
- Encryption at rest and in transit
- Sensitive financial data protection
- Explainable AI outputs
- Complete audit trails
- Policy and assessment versioning
- Reliable asynchronous document processing
- Idempotent assessment execution
- Agent execution timeouts and retry limits
- Protection against document-based prompt injection
- LLM cost and latency monitoring
- Data retention and deletion controls
- AI evaluation and observability
- Fairness and regulatory compliance validation

## 16. Core Architectural Principles

- Use AI for document understanding, contextual reasoning, evidence retrieval, and financial investigation.
- Use deterministic software for financial calculations and approved rule execution.
- Use Agentic RAG for organization-specific policy retrieval.
- Use LangGraph for multi-agent workflow orchestration.
- Use MCP where standardized and controlled tool access is beneficial.
- Use approved scoring methodologies for credit risk scoring.
- Preserve source-linked evidence for material findings.
- Never fabricate missing financial information.
- Never expose information across tenants.
- Keep final lending decisions under authorized human control.

## 17. Expected Business Outcomes

- Reduce manual credit risk assessment time.
- Automate repetitive financial document analysis.
- Improve consistency across loan assessments.
- Reduce manual policy lookup.
- Improve credit risk explainability.
- Improve analyst productivity.
- Maintain traceable and auditable assessment decisions.
- Support multiple financial institutions through a configurable platform.

## 18. Implementation Instructions

Treat this document as the primary business context for the application.

Before implementing any feature:

1. Understand the relevant business requirements.
2. Identify dependencies and architectural implications.
3. Separate deterministic responsibilities from AI responsibilities.
4. Identify security, privacy, and tenant isolation requirements.
5. Avoid unnecessary architectural complexity.
6. Do not invent lending policies, scoring formulas, or business rules.
7. Request clarification when important business requirements remain undefined.
8. Implement features incrementally with appropriate testing and validation.

Prioritize production-ready architecture, maintainability, explainability, security, and reliability over unnecessary AI usage.

Confirmed on 8 December 2026: use pgvector for policy RAG. The earlier Neo4j experiment is not selected.
