---
description: Push code to the remote repository
---

Before pushing, follow these steps in order:

1. **Configure remote:**
   - If a repository URL was provided as an argument (`$1`):
     - Check if a remote `origin` already exists.
     - If it does and it differs from the provided URL, show the current remote URL and the new URL, then **ask the user for confirmation** before overwriting it.
     - If no remote exists, set `origin` to the provided URL.
   - If no argument was provided:
     - If no remote has been configured yet, ask the user for the repository URL and set it up.
2. **Sanitize `wrangler.toml` using `.env.deploy`:**
   - Read `.env.deploy` from the project root. This file contains `REAL_VALUE=PLACEHOLDER` mappings (one per line, comments start with `#`).
   - For each mapping, replace every occurrence of the real value with its placeholder in `wrangler.toml`.
   - If `.env.deploy` does not exist, warn the user and stop — do not push without sanitizing.
3. **Verify README.md documents all placeholders:**
   - Read the sanitized `wrangler.toml` and collect every placeholder value (strings matching `<your-...>` or generic stand-ins like `maps.example.com`).
   - Read `README.md` and check that it includes instructions for the user to configure each placeholder (e.g., how to obtain their account ID, how to create KV/R2/D1 namespaces and update the IDs, how to set their custom domain).
   - If any placeholder is missing from the README instructions, add or update the relevant section in `README.md` before proceeding.
4. **Secrets audit:** Scan the entire project directory for passwords, secrets, API keys, tokens, and credentials. Report any findings and stop — do not push until the user confirms the issue is resolved.
5. **Commit and push:** Stage all changes (including the sanitized `wrangler.toml` and any README updates), commit, and push the current branch to the remote.
6. **Restore `wrangler.toml` from `.env.deploy`:**
   - After the push completes, reverse the mappings: replace each placeholder with its real value in `wrangler.toml`.
   - Do **not** commit or push this restore — it is only for local use.
