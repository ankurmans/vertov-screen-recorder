# Vertov for Claude

Vertov is a screen recorder that gives every recording a share link, a transcript and a summary. This plugin connects Claude to your Vertov workspace so Claude can read the recordings you can see and turn video files into share links.

## What it does

- Reads a Vertov link as a timestamped brief of what was shown and said, so you can say "fix the bug in this video" or "follow the steps in this recording".
- Searches your videos by title, summary and transcript.
- Writes documents from a recording: SOPs, bug reports, meeting notes, changelogs, handoffs and action items.
- Uploads a video file, or copies one from a public URL, and returns its share link.
- Adds comments to a video as you.

It includes the Vertov MCP server and a skill that explains how to use its tools.

## Setup

1. Add Vertov from the Claude plugin directory.
2. When Claude first uses Vertov, it asks you to sign in. Sign in with your Vertov account, pick a workspace and choose Allow.
3. To disconnect later, open Settings in Vertov, then Agents, then Connected apps.

You need a Vertov account. It's free during early access.

## What it connects to

The plugin connects to one remote MCP server, `https://vertov.app/mcp`, run by the Vertov team. It sends that server the tool calls Claude makes (for example a video link to read, or a file to upload) and nothing else. The plugin runs no local code and has no hooks.

## AI-written documents

When you ask Claude to write a document from a recording (an SOP, bug report, meeting notes, changelog, handoff or action items), Claude passes the request to Vertov, and Vertov has another AI model write the document from the recording's transcript. Vertov runs this step on its own servers and sends the transcript to its AI providers: Anthropic and OpenAI, or Mistral for paid workspaces on eu.vertov.app. Claude reads the finished document and shows it to you. Titles, summaries and chapters are written the same way when a recording is processed. Privacy policy: https://vertov.app/privacy.

## Data and privacy

The server can reach only the workspace you chose when signing in, and only videos you could already open there. No tool deletes videos or changes who can see them. Privacy policy: https://vertov.app/privacy. Terms: https://vertov.app/terms.

## Help

Docs: https://vertov.app/docs/mcp. Support: https://vertov.app/support or support@vertov.app.

## License

AGPL-3.0-only. The Vertov source is at https://github.com/ankurmans/vertov-screen-recorder.
