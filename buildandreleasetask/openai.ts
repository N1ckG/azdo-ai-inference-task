export interface ChatMessage {
    role: "system" | "user";
    content: string;
}

export interface ChatCompletionOptions {
    endpoint: string;
    apiKey: string;
    model: string;
    messages: ChatMessage[];
    apiVersion: string;
    maxTokens?: number;
    temperature?: number;
    topP?: number;
}

export async function chatCompletion(options: ChatCompletionOptions): Promise<string> {
    const { endpoint, apiKey, model, messages, apiVersion, maxTokens, temperature, topP } = options;

    // Normalize endpoint — strip trailing slash
    const baseUrl = endpoint.replace(/\/+$/, "");
    const url = `${baseUrl}/openai/deployments/${encodeURIComponent(model)}/chat/completions?api-version=${encodeURIComponent(apiVersion)}`;

    const body: Record<string, unknown> = { messages };
    if (maxTokens !== undefined) body.max_tokens = maxTokens;
    if (temperature !== undefined) body.temperature = temperature;
    if (topP !== undefined) body.top_p = topP;

    const maxRetries = 3;
    const retryableStatuses = new Set([429, 500, 502, 503, 504]);
    let res!: Response;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        res = await fetch(url, {
            method: "POST",
            headers: {
                "api-key": apiKey,
                "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
        });

        if (res.ok) break;

        if (retryableStatuses.has(res.status) && attempt < maxRetries) {
            const errorBody = await res.text();
            const retryAfter = res.headers.get("retry-after");
            const waitSeconds = retryAfter ? parseInt(retryAfter, 10) : 5 * Math.pow(2, attempt);
            console.log(`[Retry ${attempt + 1}/${maxRetries}] Azure OpenAI returned ${res.status}, waiting ${waitSeconds}s before retry. Body: ${errorBody}`);
            await new Promise(resolve => setTimeout(resolve, waitSeconds * 1000));
            continue;
        }

        const errorBody = await res.text();
        throw new Error(`Azure OpenAI request failed (${res.status}): ${errorBody}`);
    }

    const json = await res.json() as { choices?: { message?: { content?: string } }[] };
    const content = json.choices?.[0]?.message?.content;
    if (content === undefined || content === null) {
        throw new Error("Azure OpenAI returned no content in the response.");
    }
    return content;
}
