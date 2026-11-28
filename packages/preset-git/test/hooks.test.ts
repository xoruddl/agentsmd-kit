import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { installPreset } from "@agentsmd/core";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { gitPreset } from "../src/index.js";

const exec = promisify(execFile);
let repo: string;

/** 훅을 실행하고 종료 코드와 오류 출력을 돌려준다. 실패해도 예외를 던지지 않는다. */
async function runHook(
  hook: string,
  args: readonly string[] = [],
  env: Record<string, string> = {},
): Promise<{ code: number; stderr: string }> {
  try {
    const { stderr } = await exec(join(repo, ".githooks", hook), [...args], {
      cwd: repo,
      env: { ...process.env, ...env },
    });
    return { code: 0, stderr };
  } catch (error) {
    return failureOf(error);
  }
}

/** execFile이 던진 오류에서 종료 코드와 stderr를 꺼낸다. 형태가 다르면 실패로 본다. */
function failureOf(error: unknown): { code: number; stderr: string } {
  if (typeof error !== "object" || error === null) {
    return { code: -1, stderr: String(error) };
  }
  const code = "code" in error && typeof error.code === "number" ? error.code : -1;
  const stderr = "stderr" in error && typeof error.stderr === "string" ? error.stderr : "";
  return { code, stderr };
}

async function commitMsg(message: string) {
  const file = join(repo, "COMMIT_EDITMSG");
  await writeFile(file, message);
  return runHook("commit-msg", [file]);
}

beforeEach(async () => {
  repo = await mkdtemp(join(tmpdir(), "agentsmd-hooks-"));
  await exec("git", ["init", "-q"], { cwd: repo });
  await installPreset(gitPreset, repo);
});

afterEach(async () => {
  await rm(repo, { recursive: true, force: true });
});

describe("commit-msg", () => {
  it("'<타입>: <요약>' 형식은 통과한다", async () => {
    await expect(commitMsg("feat: 주문 취소 사유 필드 추가\n")).resolves.toMatchObject({ code: 0 });
  });

  it("본문과 git 주석 줄이 있어도 제목만 검사한다", async () => {
    const message = "fix: 토큰 만료 시 리다이렉트 수정\n\n결제 페이지에서 반복함.\n# 주석\n";
    await expect(commitMsg(message)).resolves.toMatchObject({ code: 0 });
  });

  it("scope를 쓰면 막는다", async () => {
    const result = await commitMsg("feat(order): 주문 취소 사유 필드 추가\n");
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("'<타입>: <요약>'");
  });

  it("모르는 타입은 막는다", async () => {
    await expect(commitMsg("style: 공백 정리\n")).resolves.toMatchObject({ code: 1 });
  });

  // 글자 수 상한은 영어 기준 관례라 한글 제목을 억지로 깎게 만들어서 뺐다. (#106)
  it("제목 길이는 검사하지 않는다", async () => {
    await expect(commitMsg(`feat: ${"가".repeat(80)}\n`)).resolves.toMatchObject({ code: 0 });
  });

  // 길이를 세려고 UTF-8 로케일을 강제하던 코드를 뺐으므로, C 로케일에서도 이모지 서명을 잡는지 본다.
  it("C 로케일에서도 이모지 서명을 막는다", async () => {
    const file = join(repo, "COMMIT_EDITMSG");
    await writeFile(file, "feat: 기능 추가\n\n🤖 Generated\n");
    const result = await runHook("commit-msg", [file], { LC_ALL: "C", LANG: "C" });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("AI 서명");
  });

  it("마침표로 끝나면 막는다", async () => {
    await expect(commitMsg("fix: 로그인 오류 수정.\n")).resolves.toMatchObject({ code: 1 });
  });

  it("AI 서명이 있으면 막는다", async () => {
    const result = await commitMsg(
      "feat: 기능 추가\n\nCo-Authored-By: Claude <noreply@anthropic.com>\n",
    );
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("AI 서명");
  });

  // git commit -v 는 scissors 줄 아래에 diff 를 붙이고, 커밋을 확정할 때 그 아래를 잘라낸다.
  // 서명 금지 예시가 있는 문서(docs/git/writing-style.md)를 고치는 커밋이 diff 때문에 막히면 안 된다. (#101)
  const scissors = "------------------------ >8 ------------------------";
  const verboseDiff = [
    "# 아래 줄은 지우거나 고치지 마세요.",
    "diff --git a/a.md b/a.md",
    "+`Co-Authored-By: Claude`, 🤖",
    "",
  ].join("\n");

  it("git commit -v 의 scissors 줄 아래 diff 는 검사하지 않는다", async () => {
    const message = `docs: 서명 예시 추가\n\n# ${scissors}\n${verboseDiff}`;
    await expect(commitMsg(message)).resolves.toMatchObject({ code: 0 });
  });

  it("core.commentChar 를 바꿔도 scissors 줄 아래 diff 는 검사하지 않는다", async () => {
    const message = `docs: 서명 예시 추가\n\n; ${scissors}\n${verboseDiff}`;
    await expect(commitMsg(message)).resolves.toMatchObject({ code: 0 });
  });

  // 훅은 로케일을 바꾸지 않는다. C 로케일에서는 여러 바이트 주석 문자가 여러 글자로 읽혀도 scissors 줄을 찾아야 한다.
  it("C 로케일에서 여러 바이트 주석 문자의 scissors 줄 아래 diff 도 검사하지 않는다", async () => {
    const file = join(repo, "COMMIT_EDITMSG");
    await writeFile(file, `docs: 서명 예시 추가\n\n§ ${scissors}\n${verboseDiff}`);
    const result = await runHook("commit-msg", [file], { LC_ALL: "C", LANG: "C" });
    expect(result.code).toBe(0);
  });

  it("scissors 줄 위의 AI 서명은 막는다", async () => {
    const message = `docs: 서명 예시 추가\n\nCo-Authored-By: Claude\n# ${scissors}\n${verboseDiff}`;
    const result = await commitMsg(message);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("AI 서명");
  });

  it("git이 만든 Merge 커밋 메시지는 검사하지 않는다", async () => {
    await expect(commitMsg("Merge branch 'main' into feat/12-order\n")).resolves.toMatchObject({
      code: 0,
    });
  });
});

describe("check-pr", () => {
  const valid = { BRANCH: "feat/12-order-cancel", TITLE: "[Feat] 주문 취소" };

  it("브랜치·제목이 규칙에 맞으면 통과한다", async () => {
    await expect(runHook("check-pr", [], valid)).resolves.toMatchObject({ code: 0 });
  });

  it("브랜치 이름 형식이 틀리면 막는다", async () => {
    const result = await runHook("check-pr", [], { ...valid, BRANCH: "order-cancel" });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("브랜치 이름");
  });

  // 커밋은 `feat: 요약`, PR 제목은 목록에서 종류가 눈에 띄게 `[Feat] 요약`을 쓴다.
  it.each([
    "주문 취소",
    "feat: 주문 취소",
    "[feat] 주문 취소",
    "[Feat]주문 취소",
    "[Feature] 주문 취소",
  ])("제목 '%s'는 '[타입] 요약' 형식이 아니어서 막는다", async (title) => {
    const result = await runHook("check-pr", [], { ...valid, TITLE: title });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("'[타입] 요약'");
  });

  it.each(["[Fix] 토큰 만료 수정", "[CI] 워크플로 추가", "[Build] Gradle 설정 변경"])(
    "제목 '%s'는 통과한다",
    async (title) => {
      await expect(runHook("check-pr", [], { ...valid, TITLE: title })).resolves.toMatchObject({
        code: 0,
      });
    },
  );

  // 이슈 번호는 브랜치 이름으로 이미 강제한다. 이슈를 여러 PR로 나누면 Closes를 못 쓰는 PR이 생기므로 본문은 검사하지 않는다.
  it("본문에 이슈 연결이 없어도 통과한다", async () => {
    const result = await runHook("check-pr", [], { ...valid, BODY: "주문 취소 기능" });
    expect(result.code).toBe(0);
    expect(result.stderr).toBe("");
  });

  it("BRANCH나 TITLE이 없으면 2를 돌려준다", async () => {
    await expect(runHook("check-pr", [], { BRANCH: valid.BRANCH })).resolves.toMatchObject({
      code: 2,
    });
  });
});
