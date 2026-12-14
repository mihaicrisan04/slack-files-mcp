import { realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, delimiter, relative, sep } from "node:path";

const DOTENV = /^\.env(\..+)?$/;

export async function rootsFromEnv(env = process.env) {
  const configured = env.SLACK_FILES_ROOTS?.split(delimiter).filter(Boolean);
  const roots = configured?.length ? configured : [homedir()];
  const resolved = await Promise.all(roots.map((root) => realpath(root).catch(() => null)));
  return resolved.filter(Boolean);
}

function isInside(file, root) {
  const fromRoot = relative(root, file);
  return fromRoot !== "" && fromRoot.split(sep)[0] !== "..";
}

export async function resolveUploadPath(path, roots) {
  const file = await realpath(path);

  if (!roots.some((root) => isInside(file, root))) {
    throw new Error(`${path} is outside the allowed folders (${roots.join(", ")})`);
  }
  if (DOTENV.test(basename(file))) {
    throw new Error(`${path} is an env file and is never uploaded`);
  }
  return file;
}
