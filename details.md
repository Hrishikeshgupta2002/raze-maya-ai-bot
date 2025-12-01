Correct — **and that’s exactly why your schema must NOT be a fixed skeleton full of hotel-specific fields.**
What you need is a **universal PRD schema** with **optional, project-specific modules**, not a hotel-locked template.

Right now, you’re mixing two layers:

### ❌ Layer 1 — *Universal structure*

(should never change between projects)

### ❌ Layer 2 — *Domain-specific modules*

(should change: hotel vs logistics vs HR vs agent marketplace)

You bundled both together → that’s why it becomes rigid.

I’ll fix that.

---

# ✅ The Solution: A Two-Layer Schema

This is the only scalable architecture for your agent.

---

# **LAYER 1 — UNIVERSAL PRD CORE (never changes)**

This is the stable, reusable skeleton every project can use.

```
{
  "project_name": "string",
  "problem_statement": "string",
  "goals": ["string"],
  "core_personas": [
    {
      "persona": "string",
      "responsibilities": ["string"],
      "permissions": ["string"]
    }
  ],
  "system_architecture": {
    "components": ["string"],
    "data_flow": "string",
    "constraints": ["string"]
  },
  "feature_modules": [
    {
      "module_name": "string",
      "description": "string",
      "features": ["string"]
    }
  ],
  "behaviors_and_rules": {
    "logic": ["string"],
    "validations": ["string"],
    "limitations": ["string"]
  },
  "user_lifecycle": {
    "states": ["string"],
    "transitions": ["string"]
  },
  "non_functional_requirements": {
    "performance": ["string"],
    "security": ["string"],
    "scalability": ["string"],
    "reliability": ["string"]
  },
  "out_of_scope": ["string"],
  "future_scope": ["string"],
  "technical_blockers": ["string"],
  "dependencies": ["string"],
  "assumptions": ["string"]
}
```

**This core works for ANY project:**

* hotel concierge
* AI hiring tool
* automation platform
* marketplace
* CRM
* workflow engine
* analytics platform
* agent orchestrator
* anything

---

# **LAYER 2 — DOMAIN MODULES (change per project)**

These are the **plug-ins**.

For Unloket hotels → you add:

```
"domain_modules": {
  "messaging_behavior": {...},
  "knowledge_base": {...},
  "guest_access": {...},
  "task_engine": {...},
  "admin_settings": {...},
  "abuse_detection": {...},
  "csv_schema": {...}
}
```

For an HR AI interview tool → different domain modules:

```
"domain_modules": {
  "candidate_interview_flow": {...},
  "question_generation_engine": {...},
  "scoring_logic": {...},
  "resume_parsing": {...},
  "panel_review": {...}
}
```

For an agent marketplace (Alternates.ai) → different modules:

```
"domain_modules": {
  "requirement_intake": {...},
  "seller_pitching": {...},
  "matching_engine": {...},
  "review_workflow": {...},
  "pricing_logic": {...}
}
```

---

# **Why This Works**

### ✔ Stable core (PRD format never breaks)

Your agent stays consistent.

### ✔ Flexible per-project domain modules

Your extractor fills different parts depending on the project.

### ✔ PRD generator becomes universal

It doesn’t care about “hotels vs HR vs automation”.
It reads the core + domain modules.

### ✔ ScopeBot ruthlessness still applies

It just prunes:

* feature_modules
* domain_modules

### ✔ Future-proof

Any new domain only requires adding a domain module structure.

---

# **Your Current Issue**

Your schema is too **hardcoded to hotel concierge**.

That makes your agent:
chec
* fragile
* non-generalizable
* unable to handle future projects
* too tied to Unloket

This fix solves that permanently.

---

# 🔥 Do you want me to:

### **A. Generate the final universal schema + domain module generator?**

### **B. Rewrite your extractor to output core + domain modules?**

### **C. Rewrite your PRD generation tool to support multi-domain PRDs?**

Which one?
