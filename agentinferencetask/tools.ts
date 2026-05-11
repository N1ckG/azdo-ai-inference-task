import { MCPServerConnection, ToolServerMap } from "./mcp";
import { OpenAITool } from "./openai";

export interface ToolConversionResult {
    tools: OpenAITool[];
    toolMap: Map<string, ToolServerMap>;
}

export function convertMCPToolsToOpenAI(connections: MCPServerConnection[]): ToolConversionResult {
    // Detect name collisions across servers
    const nameCount = new Map<string, number>();
    for (const conn of connections) {
        for (const tool of conn.tools) {
            nameCount.set(tool.name, (nameCount.get(tool.name) ?? 0) + 1);
        }
    }

    const tools: OpenAITool[] = [];
    const toolMap = new Map<string, ToolServerMap>();

    for (const conn of connections) {
        for (const tool of conn.tools) {
            const hasCollision = (nameCount.get(tool.name) ?? 0) > 1;
            const resolvedName = hasCollision ? `${conn.name}__${tool.name}` : tool.name;

            tools.push({
                type: "function",
                function: {
                    name: resolvedName,
                    description: tool.description,
                    parameters: tool.inputSchema,
                },
            });

            toolMap.set(resolvedName, {
                serverName: conn.name,
                client: conn.client,
                originalName: tool.name,
            });
        }
    }

    return { tools, toolMap };
}
