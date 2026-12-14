import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { createSlackClient, credentialsFromEnv } from "../src/slack.js";

function fakeSlack() {
  const requests = [];
  const fetch = async (url, options) => {
    requests.push({ url, options });
    if (url.endsWith("files.getUploadURLExternal")) {
      const id = `F${requests.length}`;
      return Response.json({ ok: true, upload_url: `https://files.example/${id}`, file_id: id });
    }
    if (url.endsWith("files.completeUploadExternal")) return Response.json({ ok: true });
    return new Response("OK");
  };
  return { requests, fetch };
}

async function tempFile(name, content) {
  const path = join(await mkdtemp(join(tmpdir(), "slack-files-")), name);
  await writeFile(path, content);
  return path;
}

test("browser tokens send the cookie, a user token does not", () => {
  assert.deepEqual(
    credentialsFromEnv({ SLACK_MCP_XOXC_TOKEN: "xoxc-1", SLACK_MCP_XOXD_TOKEN: "xoxd-1" }),
    { token: "xoxc-1", cookie: "d=xoxd-1" },
  );
  assert.deepEqual(credentialsFromEnv({ SLACK_MCP_XOXP_TOKEN: "xoxp-1" }), { token: "xoxp-1" });
  assert.throws(() => credentialsFromEnv({ SLACK_MCP_XOXC_TOKEN: "xoxc-1" }), /Set SLACK_MCP/);
});

test("uploads every file, then shares them as one message in the thread", async () => {
  const { requests, fetch } = fakeSlack();
  const slack = createSlackClient({ token: "xoxc-1", cookie: "d=xoxd-1" }, fetch);
  const paths = [await tempFile("a.txt", "hello"), await tempFile("b.txt", "hi")];

  const uploaded = await slack.uploadFiles({
    channelId: "C123",
    paths,
    threadTs: "1700000000.000100",
    initialComment: "two files",
  });

  assert.deepEqual(uploaded, [
    { id: "F1", title: "a.txt" },
    { id: "F3", title: "b.txt" },
  ]);
  assert.equal(requests[0].options.headers.Cookie, "d=xoxd-1");
  assert.equal(requests[0].options.body.get("length"), "5");
  assert.equal(requests[1].url, "https://files.example/F1");

  const share = requests.at(-1).options.body;
  assert.equal(share.get("channel_id"), "C123");
  assert.equal(share.get("thread_ts"), "1700000000.000100");
  assert.equal(share.get("initial_comment"), "two files");
  assert.deepEqual(JSON.parse(share.get("files")), uploaded);
});

test("an empty file is refused before anything is sent", async () => {
  const { requests, fetch } = fakeSlack();
  const slack = createSlackClient({ token: "xoxp-1" }, fetch);

  await assert.rejects(
    slack.uploadFiles({ channelId: "C123", paths: [await tempFile("empty.txt", "")] }),
    /empty\.txt is empty/,
  );
  assert.equal(requests.length, 0);
});

test("a Slack error names the method and the reason", async () => {
  const fetch = async () => Response.json({ ok: false, error: "invalid_auth" });
  const slack = createSlackClient({ token: "bad" }, fetch);

  await assert.rejects(
    slack.uploadFiles({ channelId: "C123", paths: [await tempFile("a.txt", "x")] }),
    /files\.getUploadURLExternal failed: invalid_auth/,
  );
});
