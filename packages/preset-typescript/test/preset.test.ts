import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkRepository, installEntryFiles, installPreset } from "@agentsmd/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { typescriptPreset } from "../src/index.js";

let repo: string;

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "agentsmd-preset-ts-"));
  await installPreset(typescriptPreset, repo);
  // AGENTS.md는 init이 고른 프리셋에 맞게 만든다.
  await installEntryFiles([typescriptPreset], repo);
});

afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("typescriptPreset", () => {
  it("TypeScript 프리셋만 설치해도 agentsmd check 규칙을 모두 통과한다", async () => {
    await expect(checkRepository({ root: repo })).resolves.toEqual([]);
  });

  // React 규칙은 react 프리셋이 맡는다. TS 백엔드·라이브러리 저장소에도 그대로 쓸 수 있어야 한다.
  it("React 화면 규칙은 넣지 않는다", () => {
    const text = [
      typescriptPreset.description,
      ...typescriptPreset.docs.map((doc) => doc.when),
      ...typescriptPreset.rules,
    ].join("\n");
    expect(text).not.toMatch(/React|컴포넌트|접근성|<button>/);
  });

  // "파일 이름은 대표로 내보내는 대상과 같게" 는 export 하나에 파일 하나로 읽혀, 작은 함수·에러 클래스까지 따로 쪼개게 했다. (#102)
  it("파일을 export 하나 단위로 나누게 하는 문장을 두지 않는다", async () => {
    for (const doc of ["structure.md", "rules.md"]) {
      const text = await readFile(join(repo, "docs/typescript", doc), "utf8");
      expect(text).not.toContain("대표로 내보내는 대상");
    }
    const structure = await readFile(join(repo, "docs/typescript/structure.md"), "utf8");
    expect(structure).toContain("함께 바뀌는 코드 묶음");
  });

  it("Git 훅과 GitHub 설정은 설치하지 않는다", async () => {
    expect(typescriptPreset).not.toHaveProperty("hooksPath");
    await expect(access(join(repo, ".githooks"))).rejects.toThrow();
    await expect(access(join(repo, ".github"))).rejects.toThrow();
  });
});
