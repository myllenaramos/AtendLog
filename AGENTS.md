<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- The calendar UI is the static `public/atendlog.html` embedded in an iframe by `/painel`; it never touches storage itself — the parent page loads/saves `app_state` and talks to it via `atendlog:ready/init/save` postMessage. Why: keeps the original app intact while data and auth live in the backend.
- Access is enforced in the database (roles in `user_roles`, RLS on `app_state`, `busy_slots()` for transporters); the iframe's mode classes only hide UI. Why: hidden buttons are not security.
- Public sign-up is disabled in auth settings; accounts are created by admins via the service-role API, and the signup trigger only promotes the very first account to admin. Why: transporter logins are issued, not self-service (a trigger that rejects inserts also broke admin-created users).
- Keep password recovery on the public reset-password page; enable its form only for a validated recovery session and sign out after saving. Why: recovery links must change a password, not silently open the calendar.
