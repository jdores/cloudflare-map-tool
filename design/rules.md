# Repository Rules

Rules the LLM must follow for all code in this repository.

## License

- All projects use the **MIT License**.
- Include a `LICENSE` file in the project root when initializing a new project.

## Git & GitHub

- **Before the first push**, ask the user for the remote repository URL. Do not assume or guess it. Alternatively, the user can provide the URL as an argument to the `/push` command (e.g., `/push https://github.com/user/repo`). If a remote already exists and the provided URL differs, ask for confirmation before overwriting.
- **Before every push**, audit the entire project directory for passwords, secrets, API keys, tokens, and credentials. This includes:
  - Environment variables with sensitive values (`.env` files, `wrangler.toml` secrets, etc.)
  - Hardcoded strings that look like keys or tokens
  - Any file that should be in `.gitignore` but isn't
- If any secrets are found, **stop and report them** to the user before proceeding. Do not push until the user confirms the issue is resolved.

## .gitignore

- **When adding new dependencies, tools, or file types to the project**, check whether `.gitignore` should be updated and suggest additions to the user. Common patterns to consider:
  - Environment and secrets files (`.env`, `.env.*`, `.dev.vars`)
  - Cloudflare config with secrets (`wrangler.toml`)
  - Key and certificate files (`*.pem`, `*.key`, `credentials.json`)
  - Build artifacts and output directories (`dist/`, `.wrangler/`)
  - OS and editor files (`.DS_Store`, `.vscode/`, `.idea/`)
  - Dependency directories (`node_modules/`)
- Do not modify `.gitignore` without confirming with the user first.

## Wrangler

- **Before running any Wrangler command**, check the installed version (`npx wrangler --version`) and compare it to the latest available version (`npm view wrangler version`).
- If the installed version is behind the latest, update it (`npm install wrangler@latest --save-dev`) before proceeding.

## Observability

- **Workers Observability must always be enabled.** When creating or updating a `wrangler.toml` (or `wrangler.jsonc`), ensure `[observability]` is present and enabled:
  ```toml
  [observability]
  enabled = true
  ```
- If a project already has a Wrangler config without this section, add it.

## Deployment-Specific Values

- **`wrangler.toml` must never contain real account-specific values when pushed to a remote repository.** Before any push, replace deployment-specific values (account_id, custom domain, KV/R2/D1 namespace IDs) with generic placeholders.
- The mapping between real values and placeholders is stored in **`.env.deploy`** at the project root (gitignored via the `.env.*` pattern). Format: `REAL_VALUE=PLACEHOLDER`, one per line.
- Before pushing: read `.env.deploy` and replace each real value with its placeholder in `wrangler.toml`. After pushing: reverse the replacements so the local copy stays deployable.
- The `/push` command handles this automatically. If `.env.deploy` is missing, the push must stop with a warning.

## Push Policy

- **Never push code to a remote repository unless the user explicitly runs the `/push` command.** No exceptions — do not push as part of any other workflow, even if it seems convenient.
