import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export interface MCPServerConfig {
    name: string;
    transport?: "stdio" | "sse" | "streamable-http";
    authScheme?: "bearer" | "basic";
    url?: string;
    auth?: string;
    command?: string;
    args?: string[];
    env?: Record<string, string>;
    allowedTools?: string[];
}

export interface MCPTool {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
}

export interface MCPServerConnection {
    name: string;
    client: Client;
    tools: MCPTool[];
}

export async function connectMCPServer(config: MCPServerConfig): Promise<MCPServerConnection> {
    const client = new Client({ name: `azdo-agent-${config.name}`, version: "1.0.0" });

    const transportType = config.transport ?? (config.url ? "sse" : config.command ? "stdio" : undefined);

    if (transportType === "sse" && config.url) {
        const transportUrl = new URL(config.url);
        const headers: Record<string, string> = {};
        if (config.auth) {
            const scheme = config.authScheme === "basic" ? "Basic" : "Bearer";
            headers["Authorization"] = `${scheme} ${config.auth}`;
        }
        const transport = new SSEClientTransport(transportUrl, {
            requestInit: { headers },
        });
        await client.connect(transport);
    } else if (transportType === "streamable-http" && config.url) {
        const transportUrl = new URL(config.url);
        const headers: Record<string, string> = {};
        if (config.auth) {
            const scheme = config.authScheme === "basic" ? "Basic" : "Bearer";
            headers["Authorization"] = `${scheme} ${config.auth}`;
        }
        const transport = new StreamableHTTPClientTransport(transportUrl, {
            requestInit: { headers },
        });
        await client.connect(transport);
    } else if (transportType === "stdio" && config.command) {
        const transport = new StdioClientTransport({
            command: config.command,
            args: config.args,
            env: config.env ? { ...process.env, ...config.env } as Record<string, string> : undefined,
        });
        await client.connect(transport);
    } else {
        throw new Error(`MCP server '${config.name}' must have either 'url' (SSE/streamable-http) or 'command' (stdio).`);
    }

    const toolsResult = await client.listTools();
    let tools: MCPTool[] = (toolsResult.tools ?? []).map((t) => ({
        name: t.name,
        description: t.description ?? "",
        inputSchema: (t.inputSchema ?? {}) as Record<string, unknown>,
    }));

    if (config.allowedTools && config.allowedTools.length > 0) {
        const allowed = new Set(config.allowedTools);
        tools = tools.filter((t) => allowed.has(t.name));
    }

    return { name: config.name, client, tools };
}

export interface ToolServerMap {
    serverName: string;
    client: Client;
    originalName: string;
}

export async function callMCPTool(
    toolMap: Map<string, ToolServerMap>,
    toolName: string,
    args: Record<string, unknown>
): Promise<string> {
    const entry = toolMap.get(toolName);
    if (!entry) {
        throw new Error(`No MCP server found for tool '${toolName}'.`);
    }

    const result = await entry.client.callTool({ name: entry.originalName, arguments: args });

    if (result.isError) {
        const text = Array.isArray(result.content)
            ? result.content.map((c) => (c as { text?: string }).text ?? JSON.stringify(c)).join("\n")
            : String(result.content);
        throw new Error(`MCP tool '${toolName}' returned an error: ${text}`);
    }

    if (Array.isArray(result.content)) {
        return result.content.map((c) => (c as { text?: string }).text ?? JSON.stringify(c)).join("\n");
    }
    return String(result.content);
}

export async function closeMCPClients(connections: MCPServerConnection[]): Promise<void> {
    for (const conn of connections) {
        try {
            await conn.client.close();
        } catch {
            // Best-effort cleanup
        }
    }
}
