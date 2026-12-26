import assert from "node:assert/strict";
import test from "node:test";
import { gradePronunciation } from "../app/lib/matching";
import { startListening, type RecognitionLike } from "../app/lib/recognition";
import { WORDS } from "../app/lib/vocab";

class FakeRecognition implements RecognitionLike {
  static instances: FakeRecognition[] = [];
  lang = "";
  continuous = false;
  interimResults = false;
  maxAlternatives = 1;
  onresult: RecognitionLike["onresult"] = null;
  onerror: RecognitionLike["onerror"] = null;
  onend: RecognitionLike["onend"] = null;
  onstart: RecognitionLike["onstart"] = null;
  aborted = false;
  stopped = false;

  constructor() {
    FakeRecognition.instances.push(this);
  }
  start() {
    this.onstart?.();
  }
  stop() {
    this.stopped = true;
  }
  abort() {
    this.aborted = true;
  }
}

function installFakeWindow() {
  FakeRecognition.instances = [];
  (globalThis as unknown as { window?: unknown }).window = {
    webkitSpeechRecognition: FakeRecognition,
  };
}

test("retry from yue-Hant-HK to zh-HK is NOT killed by delayed onend from attempt 0", () => {
  installFakeWindow();
  let heard = "";
  let errored = "";

  startListening(
    {
      onResult: (t) => {
        heard = t;
      },
      onError: (e) => {
        errored = e;
      },
    },
    { silenceMs: 500, timeoutMs: 2000, retryDelayMs: 0 }
  );

  assert.equal(FakeRecognition.instances.length, 1);
  const attempt0 = FakeRecognition.instances[0];
  assert.equal(attempt0.lang, "yue-Hant-HK");

  // Safari rejects yue-Hant-HK with service-not-allowed -> spawns zh-HK attempt 1
  attempt0.onerror?.({ error: "service-not-allowed" });
  assert.equal(FakeRecognition.instances.length, 2);
  const attempt1 = FakeRecognition.instances[1];
  assert.equal(attempt1.lang, "zh-HK");

  // Delayed onend from aborted attempt 0 must be ignored and NOT abort attempt 1!
  attempt0.onend?.();
  assert.equal(attempt1.aborted, false);
  assert.equal(errored, "");

  // Attempt 1 delivers final result cleanly
  attempt1.onresult?.({
    results: {
      length: 1,
      0: { length: 1, 0: { transcript: "你好" }, isFinal: true },
    },
  });
  assert.equal(heard, "你好");
});

test("interim-only speech auto-finalizes after silence instead of hanging", async () => {
  installFakeWindow();
  let heard = "";

  startListening(
    {
      onResult: (t) => {
        heard = t;
      },
      onError: (e) => {
        assert.fail(`unexpected error: ${e}`);
      },
    },
    { silenceMs: 40, timeoutMs: 2000 }
  );

  const inst = FakeRecognition.instances[0];
  inst.onresult?.({
    results: {
      length: 1,
      0: { length: 1, 0: { transcript: "早晨" }, isFinal: false },
    },
  });

  await new Promise((r) => setTimeout(r, 90));
  assert.equal(heard, "早晨");
});

test("calling stop() immediately grades heard interim speech instead of discarding it", () => {
  installFakeWindow();
  let heard = "";

  const handle = startListening(
    {
      onResult: (t) => {
        heard = t;
      },
      onError: (e) => {
        assert.fail(`unexpected error: ${e}`);
      },
    },
    { silenceMs: 5000, timeoutMs: 5000 }
  );

  const inst = FakeRecognition.instances[0];
  inst.onresult?.({
    results: {
      length: 1,
      0: { length: 1, 0: { transcript: "唔該" }, isFinal: false },
    },
  });

  handle?.stop();
  assert.equal(heard, "唔該");
});

test("gradePronunciation checks all alternatives so Cantonese homophones pass accurately", () => {
  const hello = WORDS.find((w) => w.traditional === "你好")!;
  const result = gradePronunciation("李好", hello, ["李好", "你好"]);
  assert.equal(result.verdict, "correct");

  // Punctuation returned by iOS/Android speech recognition should not break matching
  const mgoi = WORDS.find((w) => w.traditional === "唔該")!;
  const punctuated = gradePronunciation("唔該!", mgoi);
  assert.equal(punctuated.verdict, "correct");
});

test("malformed WebKit speech events or throwing abort() never crash startListening", () => {
  installFakeWindow();
  let errored = "";

  const handle = startListening(
    {
      onResult: () => undefined,
      onError: (e) => {
        errored = e;
      },
    },
    { silenceMs: 500, timeoutMs: 2000 }
  );

  const inst = FakeRecognition.instances[0];
  // Simulate a sparse WebKit results list where an entry is undefined
  assert.doesNotThrow(() => {
    inst.onresult?.({
      results: {
        length: 1,
        0: undefined as unknown as { isFinal: boolean },
      },
    });
  });

  // Simulate abort() throwing InvalidStateError on Safari
  inst.abort = () => {
    throw new Error("InvalidStateError");
  };
  assert.doesNotThrow(() => {
    startListening(
      {
        onResult: () => undefined,
        onError: () => undefined,
      },
      { silenceMs: 500, timeoutMs: 2000 }
    );
  });
  handle?.abort();
  assert.equal(errored, "");
});
