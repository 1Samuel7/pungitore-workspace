---
description: Answer what to work on, across every project
allowed-tools: Bash, Task(pungitore-core:workspace-manager), Read
effort: low
---

1. Run the fact script:

   ```bash
   "${CLAUDE_PLUGIN_ROOT}/scripts/projects.sh"
   ```

2. Call the Task tool with the agent `pungitore-core:workspace-manager`, and
   give it three things:

   - the facts, exactly as the script printed them — do not summarise them;
   - the path of the to-do tool: `"${CLAUDE_PLUGIN_ROOT}/scripts/todo.sh"`;
   - the path of the seed script: `"${CLAUDE_PLUGIN_ROOT}/scripts/project-seed.sh"`.

3. Report the agent's answer as it comes. Add no preamble, no summary of the
   state, and no second opinion of your own: the answer is the agent's, and a
   second reading of the same facts would only say it differently.
