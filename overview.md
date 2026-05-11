# AI Inference Task for Azure DevOps

A lightweight Azure DevOps pipeline task that calls Azure OpenAI Chat Completions. Supports inline prompts, text files, and YAML prompt templates with variable substitution.

## Features

- Call Azure OpenAI deployments directly from your pipeline
- Inline prompts or file-based prompts (`.txt` and `.prompt.yml`)
- Template variable substitution for `.prompt.yml` files
- Authenticate via service connection or direct endpoint/key inputs
- Response available as output variable and temp file

## Quick Start

```yaml
steps:
  - task: AIInference@1
    inputs:
      prompt: 'Summarize the following changelog: $(changelogContent)'
      model: 'gpt-4o'
      endpoint: '$(AZURE_OPENAI_ENDPOINT)'
      apiKey: '$(AZURE_OPENAI_KEY)'
```

## Authentication

**Option 1 — Service Connection (recommended):**
Create a Generic service connection with your Azure OpenAI endpoint URL and API key, then reference it:

```yaml
- task: AIInference@1
  inputs:
    connectedServiceName: 'MyAzureOpenAI'
    prompt: 'Hello'
    model: 'gpt-4o'
```

**Option 2 — Direct inputs:**

```yaml
- task: AIInference@1
  inputs:
    endpoint: '$(AZURE_OPENAI_ENDPOINT)'
    apiKey: '$(AZURE_OPENAI_KEY)'
    prompt: 'Hello'
    model: 'gpt-4o'
```

## Prompt Templates

Create a `.prompt.yml` file:

```yaml
prompt: "Review this code for issues: {{code}}"
```

Then use it with template variables:

```yaml
- task: AIInference@1
  inputs:
    promptFile: 'prompts/review.prompt.yml'
    templateVariables: '{"code": "$(codeContent)"}'
    model: 'gpt-4o'
    connectedServiceName: 'MyAzureOpenAI'
```
