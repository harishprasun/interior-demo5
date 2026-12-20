# content/

Published edits from the admin dashboard live here, one file per customer:

* `content/<tenant_id>.json` — text, links, section visibility, theme, menu and media references.
* `content/<tenant_id>/media/` — images and videos the customer uploaded.

These files are written by the admin dashboard's **Publish** button through the GitHub API.
You normally never edit them by hand. Deleting a customer's JSON file resets their site to the defaults.
