Help the user implement the next open item in `docs/todo.md`.
You MUST follow these steps exactly:
0. Check if `docs/todo.md` exists:
- Use LS tool to check if file exists
- If not, create it with Write tool using template:
###
Completed
### Open
- [ ]
...
1. Present the user with the open todo items in `docs/todo.md`
- Use the Bash tool with `r` to search on which line `### Open` islocated
- Read the contents of the `docs/todo.md` md file starting from that line in full
- Present all open TODOs to the user as a numbered list with one-line summaries
- STOP and ask: "Which TODO would you like to work on? (Enter number)"
- Wait for user selection
• Show the selected TODO verbatim as it appears in `docs/todo.md`
- STOP and ask: "Would you like to refine this TODO before implementation? (yes/no)"
- If no, skip to step 3
2. Refine the TODO (only if user said yes):
a. Clarify the WHAT (functional/behavioral requirements):
- Ask questions to understand what needs to be achieved
- Continue until the description is clear and complete
- Focus on behavior, not implementation
- Once complete, present the clarified WHAT in the format for `docs/todo.md`. md
- STOP and ask: "Is this description accurate? (yes/no)"
- If no, continue clarifying
b. Investigate the HOW (codebase analysis):
- STOP and ask: "Does this implementation plan look correct? (yes/no)"
c. Present refined TODO:
- Show the clarified WHAT + investigated HOW
- This should be detailed enough for autonomous implementation
- STOP and ask for confirmation before updating docs/todo.md
- After user confirms:
* Use Edit tool to replace the old TODO with the refined
version
* Maintain the same checkbox format: '- [ ]
* Only proceed to step 3 after successful update
3. Implement the TODO item:
(or equivalent type check/lint/format command)
* Use Edit tool to add commit link to the TODO: '- [x] [description] (commit: abc123)*

- Use the file paths and line numbers from the refined TODO to make changes

- After each file change, run:

* 'npm run check'

* Fix any issues before proceeding

- Once implementation is complete:

* Commit all changes with a descriptive message

* Push to remote repository

* Get the commit hash from the output

- Update docs/todo.md efficiently:



* Use Edit tool again to cut the updated TODO from ### Open section

* Use Edit tool to paste it at the end of ### Completed section

* Do NOT read/rewrite the entire file