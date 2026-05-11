"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.convertMCPToolsToOpenAI = convertMCPToolsToOpenAI;
function convertMCPToolsToOpenAI(connections) {
    // Detect name collisions across servers
    const nameCount = new Map();
    for (const conn of connections) {
        for (const tool of conn.tools) {
            nameCount.set(tool.name, (nameCount.get(tool.name) ?? 0) + 1);
        }
    }
    const tools = [];
    const toolMap = new Map();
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
//# sourceMappingURL=tools.js.map