import assert from "node:assert/strict";
import { mkdtemp, realpath, symlink, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { resolveUploadPath, rootsFromEnv } from "../src/paths.js";

async function tempDir() {
  return realpath(await mkdtemp(join(tmpdir(), "slack-files-")));
}

test("roots default to the home folder", async () => {
  assert.deepEqual(await rootsFromEnv({}), [await realpath(homedir())]);
});

test("configured roots are resolved and missing ones are skipped", async () => {
  const root = await tempDir();

  const roots = await rootsFromEnv({ SLACK_FILES_ROOTS: `${root}:/no/such/folder` });

  assert.deepEqual(roots, [root]);
});

test("a file inside a root resolves to its real path", async () => {
  const root = await tempDir();
  await writeFile(join(root, "report.pdf"), "x");

  assert.equal(await resolveUploadPath(join(root, "report.pdf"), [root]), join(root, "report.pdf"));
  assert.equal(await resolveUploadPath(join(root, "report.pdf"), ["/"]), join(root, "report.pdf"));
});

test("a file outside the roots is refused, also through a symlink", async () => {
  const root = await tempDir();
  const outside = join(await tempDir(), "secret.txt");
  await writeFile(outside, "x");
  await symlink(outside, join(root, "link.txt"));

  await assert.rejects(resolveUploadPath(outside, [root]), /outside the allowed folders/);
  await assert.rejects(resolveUploadPath(join(root, "link.txt"), [root]), /outside the allowed folders/);
});

test("env files are refused", async () => {
  const root = await tempDir();
  await writeFile(join(root, ".env"), "x");
  await writeFile(join(root, ".env.production"), "x");

  await assert.rejects(resolveUploadPath(join(root, ".env"), [root]), /env file/);
  await assert.rejects(resolveUploadPath(join(root, ".env.production"), [root]), /env file/);
});
