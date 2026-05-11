"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const tl = __importStar(require("azure-pipelines-task-lib/task"));
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const prompt_1 = require("./prompt");
const openai_1 = require("./openai");
async function run() {
    try {
        // --- Read inputs ---
        const promptInput = tl.getInput("prompt", false);
        const promptFile = tl.getPathInput("promptFile", false, false);
        const templateVariables = tl.getInput("templateVariables", false);
        const model = tl.getInput("model", true);
        const connectedServiceName = tl.getInput("connectedServiceName", false);
        const systemPrompt = tl.getInput("systemPrompt", false) || "You are a helpful assistant.";
        const maxTokensStr = tl.getInput("maxTokens", false);
        const temperatureStr = tl.getInput("temperature", false);
        const topPStr = tl.getInput("topP", false);
        const apiVersion = tl.getInput("apiVersion", false) || "2024-06-01";
        // --- Resolve auth ---
        let endpoint;
        let apiKey;
        if (connectedServiceName) {
            endpoint = tl.getEndpointUrl(connectedServiceName, false);
            apiKey = tl.getEndpointAuthorizationParameter(connectedServiceName, "apitoken", false)
                || tl.getEndpointAuthorizationParameter(connectedServiceName, "password", false)
                || "";
            if (!endpoint || !apiKey) {
                throw new Error("Service connection must provide an endpoint URL and an API key (apitoken or password).");
            }
        }
        else {
            endpoint = tl.getInput("endpoint", false) || "";
            apiKey = tl.getInput("apiKey", false) || "";
            if (!endpoint || !apiKey) {
                throw new Error("Either 'connectedServiceName' or both 'endpoint' and 'apiKey' must be provided.");
            }
        }
        // --- Resolve prompt ---
        const userPrompt = (0, prompt_1.resolvePrompt)(promptInput, promptFile, templateVariables);
        // --- Build messages ---
        const messages = [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
        ];
        // --- Parse optional numeric params ---
        const maxTokens = maxTokensStr ? parseInt(maxTokensStr, 10) : undefined;
        const temperature = temperatureStr ? parseFloat(temperatureStr) : undefined;
        const topP = topPStr ? parseFloat(topPStr) : undefined;
        // --- Call Azure OpenAI ---
        console.log(`Calling Azure OpenAI deployment '${model}'...`);
        const response = await (0, openai_1.chatCompletion)({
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
    }
    catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        tl.setResult(tl.TaskResult.Failed, message);
    }
}
run();
//# sourceMappingURL=index.js.map