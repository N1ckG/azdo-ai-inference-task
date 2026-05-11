# azdo-ai-inference-task

Custom Azure DevOps pipeline task for Azure OpenAI inference. The extension contains two pipeline tasks:

- `AIInference@1` for a single Azure OpenAI chat completion
- `AIAgentInference@1` for Azure OpenAI chat completions with MCP tool-calling

Before packaging, update `vss-extension.json` and replace `your-publisher-id` with your Azure DevOps Marketplace publisher ID.

## Setup

```bash
npm install
npm run build
```

## Package

```bash
npm run package
```

This produces a `.vsix` file that can be uploaded to the Azure DevOps Marketplace.

## Publish privately to one Azure DevOps organization

Use `tfx-cli` to publish the custom extension and share it only with your Azure DevOps organization:

```bash
npx tfx-cli extension publish \
  --manifest-globs vss-extension.json \
  --share-with your-organization \
  --token "$AZDO_MARKETPLACE_PAT"
```

Replace `your-organization` with the Azure DevOps organization name from `https://dev.azure.com/<your-organization>`. The PAT must be a Marketplace Publishing token for the publisher configured in `vss-extension.json`.

## Usage

### Inline prompt with direct credentials

```yaml
steps:
  - task: AIInference@1
    inputs:
      prompt: 'Say hello'
      model: 'gpt-4o'
      endpoint: '$(AZURE_OPENAI_ENDPOINT)'
      apiKey: '$(AZURE_OPENAI_KEY)'
```

### With a service connection

Create a **Generic** service connection in your AzDO project with:
- **Server URL**: your Azure OpenAI endpoint (e.g. `https://myresource.openai.azure.com`)
- **Password** or **API Token**: your Azure OpenAI API key

```yaml
steps:
  - task: AIInference@1
    inputs:
      prompt: 'Say hello'
      model: 'gpt-4o'
      connectedServiceName: 'MyAzureOpenAI'
```

### Prompt file with template variables

Create `prompts/review.prompt.yml`:

```yaml
prompt: "Review this code for issues: {{code}}"
```

```yaml
steps:
  - task: AIInference@1
    inputs:
      promptFile: 'prompts/review.prompt.yml'
      templateVariables: '{"code": "$(codeContent)"}'
      model: 'gpt-4o'
      connectedServiceName: 'MyAzureOpenAI'
```

### Using outputs

```yaml
steps:
  - task: AIInference@1
    name: inference
    inputs:
      prompt: 'Generate a summary'
      model: 'gpt-4o'
      connectedServiceName: 'MyAzureOpenAI'
  - script: echo "$(inference.response)"
  - script: cat "$(inference.responseFile)"
```

## Inputs

| Input | Required | Default | Description |
|---|---|---|---|
| `prompt` | false | — | Inline prompt text |
| `promptFile` | false | — | Path to `.txt` or `.prompt.yml` file |
| `templateVariables` | false | — | YAML/JSON variables for `.prompt.yml` templates |
| `model` | true | `gpt-4o` | Azure OpenAI deployment name |
| `connectedServiceName` | false | — | Generic service connection name |
| `endpoint` | false | — | Azure OpenAI endpoint URL |
| `apiKey` | false | — | Azure OpenAI API key |
| `systemPrompt` | false | `You are a helpful assistant.` | System message |
| `maxTokens` | false | `4096` | Max response tokens |
| `temperature` | false | — | Sampling temperature (0–1) |
| `topP` | false | — | Nucleus sampling (0–1) |
| `apiVersion` | false | `2024-06-01` | Azure OpenAI API version |

## Outputs

| Output | Description |
|---|---|
| `response` | The model's response text |
| `responseFile` | Path to file containing the response |
