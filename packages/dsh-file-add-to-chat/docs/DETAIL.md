# File to conversation

Adds **Add to conversation** to the right-click menu of the `dsh-better-sidebar` file tree. Choosing it inserts the file (or folder) into the current session's composer as an `@` reference, exactly like the tree's own `@` hover button.

## What it does

- Right-click a file or folder row in the sidebar file tree; the menu gains an extra entry **添加到对话 / Add to conversation**.
- The inserted text follows the host's `@` mention grammar: workspace-relative when the entry sits inside the session workspace, absolute otherwise; paths with spaces are quoted; folders keep a trailing slash.
- Insertion uses the same reference path the sidebar itself uses: a structured `@` chip when the host offers one, otherwise the equivalent mention text. A file reference carries the path only; the model reads the file with its own tools.
- Folders are supported (`dirs: true`); nothing is changed for other file actions.

## Notes

- Requires `dsh-better-sidebar` (its `registerFileAction` extension point). It enhances that plugin's custom file tree, not the native `dsh-client-ui-sidebar-files` tree.
- Menu-only (no extra hover button) to avoid duplicating the tree's existing `@` button.
