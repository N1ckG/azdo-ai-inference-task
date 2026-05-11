import * as tl from "azure-pipelines-task-lib/task";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import { resolvePrompt } from "./prompt";
import { chatCompletion, ChatMessage } from "./openai";

async function run(): Promise<void> {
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

        // --- Build messages ---
        const messages: ChatMessage[] = [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
        ];

        // --- Parse optional numeric params ---
        const maxTokens = maxTokensStr ? parseInt(maxTokensStr, 10) : undefined;
        const temperature = temperatureStr ? parseFloat(temperatureStr) : undefined;
        const topP = topPStr ? parseFloat(topPStr) : undefined;

        // --- Call Azure OpenAI ---
        console.log(`Calling Azure OpenAI deployment '${model}'...`);
        const response = await chatCompletion({
            endpoint,
            apiKey,
            model,
            messages,
            apiVersion,
            maxTokens,
            temperature,
            topP,
        });

        // --- Set outputs ---
        tl.setVariable("response", response, false, true);

        // Write response to a temp file
        const tmpDir = tl.getVariable("Agent.TempDirectory") || os.tmpdir();
        const responseFilePath = path.join(tmpDir, `ai-inference-response-${Date.now()}.txt`);
        fs.writeFileSync(responseFilePath, response, "utf-8");
        tl.setVariable("responseFile", responseFilePath, false, true);

        console.log("AI Inference completed successfully.");
        console.log(`Response length: ${response.length} characters`);
        tl.setResult(tl.TaskResult.Succeeded, "AI Inference completed.");
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        tl.setResult(tl.TaskResult.Failed, message);
    }
}

run();
