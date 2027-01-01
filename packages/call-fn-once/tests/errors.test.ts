import { getGlobalConfig, setGlobalConfig } from "valibot";
import { test, describe } from "vite-plus/test";

import {
  CallFnOnceError,
  ReentrantCallError,
  InconsistentCacheError,
  MismatchedCacheMapError,
  NotPromisableSignalError,
} from "../src/errors.js";

describe("errors", () => {
  test("派生エラーは基底のサブタイプになる", ({ expect }) => {
    // 準備
    const inconsistent = new InconsistentCacheError();
    const mismatched = new MismatchedCacheMapError();
    const reentrant = new ReentrantCallError();
    const notPromisable = new NotPromisableSignalError();

    // 実行と検証
    expect(inconsistent).toBeInstanceOf(CallFnOnceError);
    expect(inconsistent).toBeInstanceOf(Error);
    expect(mismatched).toBeInstanceOf(CallFnOnceError);
    expect(mismatched).toBeInstanceOf(Error);
    expect(reentrant).toBeInstanceOf(CallFnOnceError);
    expect(reentrant).toBeInstanceOf(Error);
    expect(notPromisable).toBeInstanceOf(CallFnOnceError);
    expect(notPromisable).toBeInstanceOf(Error);
    expect(inconsistent.name).toBe("InconsistentCacheError");
    expect(mismatched.name).toBe("MismatchedCacheMapError");
    expect(reentrant.name).toBe("ReentrantCallError");
    expect(notPromisable.name).toBe("NotPromisableSignalError");
  });

  test("言語切替でメッセージが変わり、元に戻る", ({ expect }) => {
    // 準備
    const previousLang = getGlobalConfig().lang;
    const inconsistent = new InconsistentCacheError();
    const mismatched = new MismatchedCacheMapError();
    const reentrant = new ReentrantCallError();
    const notPromisable = new NotPromisableSignalError();

    try {
      // 実行
      setGlobalConfig({ lang: "en" });
      const enInconsistent = inconsistent.message;
      const enMismatched = mismatched.message;
      const enReentrant = reentrant.message;
      const enNotPromisable = notPromisable.message;
      setGlobalConfig({ lang: "ja" });
      const jaInconsistent = inconsistent.message;
      const jaMismatched = mismatched.message;
      const jaReentrant = reentrant.message;
      const jaNotPromisable = notPromisable.message;

      // 検証
      expect(enInconsistent).toBe("Inconsistent cache state for the given key.");
      expect(enMismatched).toBe(
        "CacheMap is already used by another function. Use a separate Map for each function.",
      );
      expect(enReentrant).toBe("Reentrant call with the same key is not allowed.");
      expect(enNotPromisable).toBe(
        "The given signal is not promisable. Use the signal passed to the callback of callAbortableFnOnce.",
      );
      expect(jaInconsistent).toBe("指定されたキーに対応するキャッシュの状態が不整合です。");
      expect(jaMismatched).toBe(
        "この CacheMap は別の関数で既に使用されています。関数ごとに Map を分けてください。",
      );
      expect(jaReentrant).toBe("同じキーによる再入呼び出しは許可されていません。");
      expect(jaNotPromisable).toBe(
        "指定されたシグナルは Promise に変換できません。callAbortableFnOnce のコールバック関数に渡されるシグナルを使ってください。",
      );
      expect(new CallFnOnceError("base").name).toBe("CallFnOnceError");

      // 実行
      setGlobalConfig({ lang: "en" });

      // 検証
      expect(inconsistent.message).toBe(enInconsistent);
      expect(mismatched.message).toBe(enMismatched);
      expect(reentrant.message).toBe(enReentrant);
      expect(notPromisable.message).toBe(enNotPromisable);
    } finally {
      // 実行
      setGlobalConfig({ lang: previousLang });
    }
  });
});
