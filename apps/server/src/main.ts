import { NodeRuntime } from "@effect/platform-node"
import { Layer } from "effect"
import { Services } from "./Services.ts"
import { BackgroundLive } from "./core/Background.ts"
import { ServerLive } from "./http/HttpLive.ts"
import { AgentConnectorLive } from "./mcp/AgentConnector.ts"

if (process.argv.includes("--serve-web")) process.env.WEB_ORIGIN ??= `http://localhost:${process.env.PORT || 45454}`

const app = Layer.mergeAll(ServerLive, BackgroundLive, AgentConnectorLive).pipe(Layer.provide(Services))
NodeRuntime.runMain(Layer.launch(app))
