# Connect a personal assistant to Open Seats

Grok Bot can search the same NYC inventory as the member website, inspect an experience, and hold a chosen quantity. The member receives an Open Seats link with a deadline. Opening it on the computer running Open Seats starts Bilt guest staging checkout for a priced hold or shows the confirmation action for a free seat.

## Run the connector

1. Install the project dependencies with `pnpm install --frozen-lockfile`. In the repository root's private `.env`, set `AGENT_MCP_TOKEN` to a newly generated secret. Use at least 32 random letters, digits, hyphens or underscores. For priced checkout, configure `BILT_CHECKOUT_CLIENT_SECRET` as described in the [project setup](../README.md). Search and holds work with seeded inventory alone.
2. Run `pnpm start` on the computer where you will open the checkout link. The member site uses `http://localhost:45454`. The connector listens on `http://127.0.0.1:45455/mcp`. Set `AGENT_MCP_PORT` to change the connector port.
3. For a cloud assistant, forward **only port 45455** through an HTTPS tunnel that supports streaming HTTP. For example, with an authenticated ngrok installation run `ngrok http 45455 --inspect=false`. Append `/mcp` to the assigned HTTPS URL. Keep the website and full local MCP on port 45454 private.
4. In the Grok Bot desktop app, open **Connect apps → Add a custom connector**, name it **Open Seats**, select **Remote HTTPS**, and paste the HTTPS URL ending in `/mcp`. Add the HTTP header `Authorization` with the value `Bearer <your AGENT_MCP_TOKEN>` in the connector settings and save. This needs a Grok Bot account with connector access. It uses the account's Bot subscription without an xAI developer key. [Grok Bot setup](https://docs.grok.com/grok-bot/computer-and-apps#connect-an-app) · [Supported transports and authentication](https://docs.grok.com/grok-bot/mcp)
5. Ask **“Find pottery classes in New York. Show me the time, price and available seats.”** Once you choose a result, ask **“Hold two seats for that class and send me the checkout link.”** Open the link yourself on the computer running the member app. A localhost link on a phone points to that phone.

The connector accepts authenticated server-to-server MCP requests. Anyone holding its credential can place temporary holds for the single demo member. It registers three tools: `search_open_seats`, `get_listing`, and `hold_seat`. A hold reserves local inventory. The response gives the quantity, price, deadline and member link. Merchant registration and payment require separate steps. Stop the tunnel after the demo. Removing the token from the environment and restarting disables the listener.

## Other integration paths

| Platform | What is available | What Open Seats needs |
| --- | --- | --- |
| Muse | A private Muse connector can wrap APIs and MCP servers. A vendor documents connecting its own Streamable HTTP service this way. [Private connector example](https://parallel.ai/articles/meta-muse-custom-integrations) | Try the tunnel URL in a Muse account with custom connectors and supply the bearer header through its credential store. The public directory requires review and expects a booking connector to complete checkout, so this member-handoff demo does not qualify as a complete booking integration. [Meta’s connector guidelines](https://platform.muse.ai/docs) |
| Instinct | Parahelp documents adding a custom remote MCP server using OAuth. [Parahelp setup](https://parahelp.com/docs/faq/connect-instinct) | Verify custom bearer headers on an enabled Instinct account or obtain Instinct’s partner requirements. If OAuth is required, this connector would need an OAuth implementation. |
| xAI developer API | The Responses API accepts a remote MCP URL, headers and an allowed tool list. The caller needs an xAI API key. [Remote MCP tools](https://docs.grok.com/developers/tools/remote-mcp) | Set `server_url` to the connector URL and use the same authorization header. For discovery, set `allowed_tools` to `["search_open_seats", "get_listing"]`. Add `hold_seat` for an explicitly requested hold. |
| Grok Build | Its local CLI can connect to Streamable HTTP on the same computer. [MCP setup](https://docs.grok.com/build/features/mcp-servers) | For the existing full local toolkit, run `grok mcp add --transport http open-seats http://localhost:45454/mcp`. This needs no HTTPS tunnel. |

Grok Bot’s connector is private to the configured account. There is no documented way to install these tools into the public `@grok` account on X. A separate Open Seats account that handles mentions would require its own X app and authorization.

## Verification

Run `pnpm build` and `node apps/server/scripts/smoke.mjs`. The smoke test starts the real server on temporary ports with a fresh SQLite database, rejects missing and incorrect credentials, checks the connector's tool list, searches for a release and holds two seats through the MCP SDK. It opens the returned member route, checks the order total and inventory in the app, then cancels the hold and checks that stock is restored. The smoke test uses no vendor keys. A live assistant account and a reachable HTTPS endpoint are needed to verify the platform-specific setup.

A separate staging check on December 13, 2026 used a two-seat MCP hold and the member checkout API with a localhost return URL. Bilt issued a hosted staging launch URL and the order reached `checkout_open`. No payment or merchant registration was submitted. The assistant account setup above has not been exercised in Grok Bot, Muse or Instinct.
