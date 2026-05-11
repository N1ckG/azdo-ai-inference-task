import * as tl from "azure-pipelines-task-lib/task";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as YAML from "yaml";
import { resolvePrompt } from "./prompt";
import { chatCompletion, ChatMessage, OpenAITool } from "./openai";
import { MCPServerConfig, MCPServerConnection, connectMCPServer, callMCPTool, closeMCPClients, ToolServerMap } from "./mcp";
import { convertMCPToolsToOpenAI } from "./tools";

async function run(): Promise<void> {
    const mcpConnections: MCPServerConnection[] = [];

    try {
        // --- Read inputs ---
        const promptInput = tl.getInput("prompt", false);
        const promptFile = tl.getPathInput("promptFile", false, false);
        const templateVariables = tl.getInput("templateVariables", false);
        const model = tl.getInput("model", true)!;
        const connectedServiceName = tl.getInput("connectedServiceName", false);
        const systemPrompt = tl.getInput("systemPrompt", false) || "You are a helpful assistant.";
        const maxTokensStr = tl.getInput("maxTokens", false);
        const temperatureStr = tl.getInput("temperature", false);
        const topPStr = tl.getInput("topP", false);
        const apiVersion = tl.getInput("apiVersion", false) || "2024-06-01";
        const mcpServersInput = tl.getInput("mcpServers", false);
        const maxToolRoundsStr = tl.getInput("maxToolRounds", false) || "10";
        const maxToolRounds = parseInt(maxToolRoundsStr, 10);

        // --- Resolve auth ---
        let endpoint: string;
        let apiKey: string;

        if (connectedServiceName) {
            endpoint = tl.getEndpointUrl(connectedServiceName, false)!;
            apiKey = tl.getEndpointAuthorizationParameter(connectedServiceName, "apitoken", false)
                  || tl.getEndpointAuthorizationParameter(connectedServiceName, "password", false)
                  || "";
            if (!endpoint || !apiKey) {
                throw new Error("Service connection must provide an endpoint URL and an API key (apitoken or password).");
            }
        } else {
            endpoint = tl.getInput("endpoint", false) || "";
            apiKey = tl.getInput("apiKey", false) || "";
            if (!endpoint || !apiKey) {
                throw new Error("Either 'connectedServiceName' or both 'endpoint' and 'apiKey' must be provided.");
            }
        }

        // --- Resolve prompt ---
        const userPrompt = resolvePrompt(promptInput, promptFile, templateVariables);

        // --- Parse optional numeric params ---
        const maxTokens = maxTokensStr ? parseInt(maxTokensStr, 10) : undefined;
        const temperature = temperatureStr ? parseFloat(temperatureStr) : undefined;
        const topP = topPStr ? parseFloat(topPStr) : undefined;

        // --- Connect to MCP servers and discover tools ---
        let tools: OpenAITool[] = [];
        let toolMap = new Map<string, ToolServerMap>();

        if (mcpServersInput) {
            const serverConfigs = YAML.parse(mcpServersInput) as MCPServerConfig[];
            if (!Array.isArray(serverConfigs)) {
                throw new Error("mcpServers input must be a YAML array of server configurations.");
            }

            for (const config of serverConfigs) {
                try {
                    console.log(`Connecting to MCP server '${config.name}'...`);
                    const conn = await connectMCPServer(config);
                    mcpConnections.push(conn);
                    console.log(`  Connected. Discovered ${conn.tools.length} tools: ${conn.tools.map((t) => t.name).join(", ")}`);
                } catch (err: unknown) {
                    const msg = err instanceof Error ? err.message : String(err);
                    tl.warning(`Failed to connect to MCP server '${config.name}': ${msg}. Continuing with remaining servers.`);
                }
            }

            const converted = convertMCPToolsToOpenAI(mcpConnections);
            tools = converted.tools;
            toolMap = converted.toolMap;

            console.log(`Total tools available: ${tools.length}`);
        }

        // --- Build messages ---
        const messages: ChatMessage[] = [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
        ];

        // --- Agent loop ---
        let finalResponse = "";
        let toolCallCount = 0;

        for (let round = 0; round < maxToolRounds; round++) {
            console.log(`Calling Azure OpenAI deployment '${model}' (round ${round + 1})...`);

            const result = await chatCompletion({
                endpoint,
                apiKey,
                model,
                messages,
                apiVersion,
                maxTokens,
                temperature,
                topP,
                tools: tools.length > 0 ? tools : undefined,
            });

            if (result.toolCalls && result.toolCalls.length > 0) {
                // Append assistant message with tool_calls
                messages.push({
                    role: "assistant",
                    content: result.content,
                    tool_calls: result.toolCalls,
                });

                for (const toolCall of result.toolCalls) {
                    const fnName = toolCall.function.name;
                    let fnArgs: Record<string, unknown>;
                    try {
                        fnArgs = JSON.parse(toolCall.function.arguments);
                    } catch {
                        fnArgs = {};
                    }

                    console.log(`  Calling tool '${fnName}'...`);
                    console.log(`    Arguments: ${toolCall.function.arguments}`);
                    toolCallCount++;

                    let toolResult: string;
                    try {
                        toolResult = await callMCPTool(toolMap, fnName, fnArgs);
                    } catch (err: unknown) {
                        const msg = err instanceof Error ? err.message : String(err);
                        toolResult = `Error: ${msg}`;
                        tl.warning(`Tool call '${fnName}' failed: ${msg}`);
                    }

                    const truncated = toolResult.length > 1000
                        ? toolResult.substring(0, 1000) + `... (${toolResult.length} chars total)`
                        : toolResult;
                    console.log(`    Response: ${truncated}`);

                    messages.push({
                        role: "tool",
                        content: toolResult,
                        tool_call_id: toolCall.id,
                        name: fnName,
                    });
                }
                // Continue loop for next round
            } else {
                // No tool calls — we have the final response
                finalResponse = result.content ?? "";
                break;
            }

            // If this was the last round, use whatever content we got
            if (round === maxToolRounds - 1) {
                tl.warning(`Reached maximum tool rounds (${maxToolRounds}). Using last response.`);
                finalResponse = result.content ?? "";
            }
        }

        // --- Set outputs ---
        tl.setVariable("response", finalResponse, false, true);
        tl.setVariable("toolCallCount", String(toolCallCount), false, true);

        const tmpDir = tl.getVariable("Agent.TempDirectory") || os.tmpdir();
        const responseFilePath = path.join(tmpDir, `ai-agent-inference-response-${Date.now()}.txt`);
        fs.writeFileSync(responseFilePath, finalResponse, "utf-8");
        tl.setVariable("responseFile", responseFilePath, false, true);

        console.log("AI Agent Inference completed successfully.");
        console.log(`Response length: ${finalResponse.length} characters, Tool calls: ${toolCallCount}`);
        tl.setResult(tl.TaskResult.Succeeded, "AI Agent Inference completed.");
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        tl.setResult(tl.TaskResult.Failed, message);
    } finally {
        await closeMCPClients(mcpConnections);
        // Force exit to ensure any lingering MCP child processes don't keep the task alive.
        // npx can spawn grandchild processes that survive SIGTERM and keep the event loop open.
        if (mcpConnections.length > 0) {
            setTimeout(() => {
                console.log("Force-exiting to clean up lingering MCP processes.");
                process.exit(0);
            }, 2000);
        }
    }
}

run();
