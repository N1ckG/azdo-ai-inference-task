"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.connectMCPServer = connectMCPServer;
exports.callMCPTool = callMCPTool;
exports.closeMCPClients = closeMCPClients;
const index_js_1 = require("@modelcontextprotocol/sdk/client/index.js");
const sse_js_1 = require("@modelcontextprotocol/sdk/client/sse.js");
const stdio_js_1 = require("@modelcontextprotocol/sdk/client/stdio.js");
const streamableHttp_js_1 = require("@modelcontextprotocol/sdk/client/streamableHttp.js");
async function connectMCPServer(config) {
    const client = new index_js_1.Client({ name: `azdo-agent-${config.name}`, version: "1.0.0" });
    const transportType = config.transport ?? (config.url ? "sse" : config.command ? "stdio" : undefined);
    if (transportType === "sse" && config.url) {
        const transportUrl = new URL(config.url);
        const headers = {};
        if (config.auth) {
            const scheme = config.authScheme === "basic" ? "Basic" : "Bearer";
            headers["Authorization"] = `${scheme} ${config.auth}`;
        }
        const transport = new sse_js_1.SSEClientTransport(transportUrl, {
            requestInit: { headers },
        });
        await client.connect(transport);
    }
    else if (transportType === "streamable-http" && config.url) {
        const transportUrl = new URL(config.url);
        const headers = {};
        if (config.auth) {
            const scheme = config.authScheme === "basic" ? "Basic" : "Bearer";
            headers["Authorization"] = `${scheme} ${config.auth}`;
        }
        const transport = new streamableHttp_js_1.StreamableHTTPClientTransport(transportUrl, {
            requestInit: { headers },
        });
        await client.connect(transport);
    }
    else if (transportType === "stdio" && config.command) {
        const transport = new stdio_js_1.StdioClientTransport({
            command: config.command,
            args: config.args,
            env: config.env ? { ...process.env, ...config.env } : undefined,
        });
        await client.connect(transport);
    }
    else {
        throw new Error(`MCP server '${config.name}' must have either 'url' (SSE/streamable-http) or 'command' (stdio).`);
    }
    const toolsResult = await client.listTools();
    let tools = (toolsResult.tools ?? []).map((t) => ({
        name: t.name,
        description: t.description ?? "",
        inputSchema: (t.inputSchema ?? {}),
    }));
    if (config.allowedTools && config.allowedTools.length > 0) {
        const allowed = new Set(config.allowedTools);
        tools = tools.filter((t) => allowed.has(t.name));
    }
    return { name: config.name, client, tools };
}
async function callMCPTool(toolMap, toolName, args) {
    const entry = toolMap.get(toolName);
    if (!entry) {
        throw new Error(`No MCP server found for tool '${toolName}'.`);
    }
    const result = await entry.client.callTool({ name: entry.originalName, arguments: args });
    if (result.isError) {
        const text = Array.isArray(result.content)
            ? result.content.map((c) => c.text ?? JSON.stringify(c)).join("\n")
            : String(result.content);
        throw new Error(`MCP tool '${toolName}' returned an error: ${text}`);
    }
    if (Array.isArray(result.content)) {
        return result.content.map((c) => c.text ?? JSON.stringify(c)).join("\n");
    }
    return String(result.content);
}
async function closeMCPClients(connections) {
    for (const conn of connections) {
        try {
            await conn.client.close();
        }
        catch {
            // Best-effort cleanup
        }
    }
}
//# sourceMappingURL=mcp.js.map