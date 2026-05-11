import * as fs from "fs";
import * as path from "path";
import * as YAML from "yaml";

export function resolvePrompt(
    promptInput: string | undefined,
    promptFile: string | undefined,
    templateVariables: string | undefined
): string {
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
        const parsed = YAML.parse(contents) as { prompt?: string };
        if (!parsed || typeof parsed.prompt !== "string") {
            throw new Error("The .prompt.yml file must contain a 'prompt' field with a string value.");
        }

        let prompt = parsed.prompt;

        if (templateVariables) {
            let vars: Record<string, string>;
            try {
                vars = YAML.parse(templateVariables) as Record<string, string>;
            } catch {
                try {
                    vars = JSON.parse(templateVariables) as Record<string, string>;
                } catch {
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
            let vars: Record<string, string>;
            try {
                vars = YAML.parse(templateVariables) as Record<string, string>;
            } catch {
                try {
                    vars = JSON.parse(templateVariables) as Record<string, string>;
                } catch {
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
