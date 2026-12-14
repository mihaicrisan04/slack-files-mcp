import { openAsBlob } from "node:fs";
import { basename } from "node:path";

const API = "https://slack.com/api";
const REQUEST_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 10 * 60_000;

export function credentialsFromEnv(env = process.env) {
  const {
    SLACK_MCP_XOXP_TOKEN: userToken,
    SLACK_MCP_XOXC_TOKEN: browserToken,
    SLACK_MCP_XOXD_TOKEN: browserCookie,
  } = env;
  if (userToken) return { token: userToken };
  if (browserToken && browserCookie) return { token: browserToken, cookie: `d=${browserCookie}` };
  throw new Error(
    "Set SLACK_MCP_XOXP_TOKEN, or both SLACK_MCP_XOXC_TOKEN and SLACK_MCP_XOXD_TOKEN",
  );
}

export function createSlackClient(credentials, fetch = globalThis.fetch) {
  async function call(method, params) {
    const headers = { Authorization: `Bearer ${credentials.token}` };
    if (credentials.cookie) headers.Cookie = credentials.cookie;

    const response = await fetch(`${API}/${method}`, {
      method: "POST",
      headers,
      body: new URLSearchParams(params),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const result = await response.json().catch(() => ({ error: `HTTP ${response.status}` }));
    if (!result.ok) throw new Error(`Slack ${method} failed: ${result.error}`);
    return result;
  }

  async function sendBytes(path) {
    const file = await openAsBlob(path);
    if (file.size === 0) throw new Error(`${path} is empty, and Slack does not accept empty files`);
    const { upload_url, file_id } = await call("files.getUploadURLExternal", {
      filename: basename(path),
      length: String(file.size),
    });
    const response = await fetch(upload_url, {
      method: "POST",
      body: file,
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`Slack rejected the bytes of ${path}: HTTP ${response.status}`);
    return { id: file_id, title: basename(path) };
  }

  async function uploadFiles({ channelId, paths, threadTs, initialComment }) {
    const files = [];
    for (const path of paths) files.push(await sendBytes(path));

    const share = { files: JSON.stringify(files), channel_id: channelId };
    if (threadTs) share.thread_ts = threadTs;
    if (initialComment) share.initial_comment = initialComment;
    await call("files.completeUploadExternal", share);
    return files;
  }

  return { uploadFiles };
}
