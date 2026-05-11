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
exports.resolvePrompt = resolvePrompt;
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const YAML = __importStar(require("yaml"));
function resolvePrompt(promptInput, promptFile, templateVariables) {
    if (promptInput) {
        return promptInput;
    }
    if (!promptFile) {
        throw new Error("Either 'prompt' or 'promptFile' input must be provided.");
    }
    if (!fs.existsSync(promptFile)) {
        throw new Error(`Prompt file not found: ${promptFile}`);
    }
    const ext = path.extname(promptFile).toLowerCase();
    const contents = fs.readFileSync(promptFile, "utf-8");
    if (ext === ".txt") {
        return contents;
    }
    if (promptFile.endsWith(".prompt.yml") || promptFile.endsWith(".prompt.yaml")) {
        const parsed = YAML.parse(contents);
        if (!parsed || typeof parsed.prompt !== "string") {
            throw new Error("The .prompt.yml file must contain a 'prompt' field with a string value.");
        }
        let prompt = parsed.prompt;
        if (templateVariables) {
            let vars;
            try {
                vars = YAML.parse(templateVariables);
            }
            catch {
                try {
                    vars = JSON.parse(templateVariables);
                }
                catch {
                    throw new Error("templateVariables must be valid YAML or JSON.");
                }
            }
            for (const [key, value] of Object.entries(vars)) {
                prompt = prompt.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), String(value));
            }
        }
        return prompt;
    }
    if (ext === ".md") {
        // Strip YAML frontmatter (between leading --- delimiters) if present
        let body = contents;
        const frontmatterMatch = body.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
        if (frontmatterMatch) {
            body = body.slice(frontmatterMatch[0].length);
        }
        if (templateVariables) {
            let vars;
            try {
                vars = YAML.parse(templateVariables);
            }
            catch {
                try {
                    vars = JSON.parse(templateVariables);
                }
                catch {
                    throw new Error("templateVariables must be valid YAML or JSON.");
                }
            }
            for (const [key, value] of Object.entries(vars)) {
                body = body.replace(new RegExp(`\\{\\{${key}\\}\\}`, "g"), String(value));
            }
        }
        return body.trim();
    }
    // Fall back to treating any other file as plain text
    return contents;
}
//# sourceMappingURL=prompt.js.map