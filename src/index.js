#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import packageInfo from "../package.json" with { type: "json" };
import { resolveUploadPath, rootsFromEnv } from "./paths.js";
import { createSlackClient, credentialsFromEnv } from "./slack.js";

const slack = createSlackClient(credentialsFromEnv());
const roots = await rootsFromEnv();

const server = new McpServer({ name: "slack-files", version: packageInfo.version });

server.registerTool(
  "upload_files",
  {
    description:
      "Upload local files to a Slack channel, DM or thread as one message, posted as the user. " +
      "Takes absolute file paths and a conversation ID (not a #name or @handle).",
    inputSchema: {
      channel_id: z
        .string()
        .regex(/^[CDG][A-Z0-9]+$/, "a conversation ID such as C0123ABCD or D0123ABCD"),
      paths: z.array(z.string()).min(1).describe("Absolute paths of the files to upload"),
      thread_ts: z.string().optional().describe("Timestamp of the thread's parent message"),
      initial_comment: z.string().optional().describe("Message text posted with the files"),
    },
  },
  async ({ channel_id, paths, thread_ts, initial_comment }) => {
    const files = await Promise.all(paths.map((path) => resolveUploadPath(path, roots)));
    const uploaded = await slack.uploadFiles({
      channelId: channel_id,
      paths: files,
      threadTs: thread_ts,
      initialComment: initial_comment,
    });
    return { content: [{ type: "text", text: JSON.stringify({ channel_id, uploaded }) }] };
  },
);

await server.connect(new StdioServerTransport());
