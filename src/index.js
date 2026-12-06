const ALLOWED_DOUBAO_ENDPOINTS = [
  "https://openspeech.bytedance.com/api/v3/tts/unidirectional",
  "https://openspeech.bytedance.com/api/v3/plan/tts/unidirectional",
  "https://openspeech.bytedance.com/api/v3/tts/unidirectional/sse"
];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, x-goog-api-key, X-Gemini-Model, X-Target-Endpoint, X-Api-App-Id, X-Api-Access-Key, X-Api-Resource-Id, X-Api-Key, X-Api-Request-Id",
  "Access-Control-Expose-Headers": "X-CF-Colo"
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const colo = request.cf?.colo || "unknown";

    if (
      request.method === "OPTIONS" &&
      (url.pathname === "/api/doubao" || url.pathname === "/api/gemini")
    ) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    // 1. Google Gemini TTS 中转代理
    if (url.pathname === "/api/gemini") {
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405, headers: CORS_HEADERS });
      }
      try {
        const model = (request.headers.get("X-Gemini-Model") || "gemini-3.8-flash-tts").trim();
        const apiKey = request.headers.get("x-goog-api-key") || "";

        if (!/^[a-zA-Z0-9._-]+$/.test(model)) {
          return new Response(JSON.stringify({ error: { message: "非法的模型名称" } }), {
            status: 400,
            headers: { "Content-Type": "application/json", "X-CF-Colo": colo, ...CORS_HEADERS }
          });
        }
        if (!apiKey) {
          return new Response(JSON.stringify({ error: { message: "缺少 API Key" } }), {
            status: 400,
            headers: { "Content-Type": "application/json", "X-CF-Colo": colo, ...CORS_HEADERS }
          });
        }

        const upstream = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": apiKey
            },
            body: await request.text()
          }
        );

        const respHeaders = new Headers(CORS_HEADERS);
        respHeaders.set(
          "Content-Type",
          upstream.headers.get("Content-Type") || "application/json; charset=utf-8"
        );
        respHeaders.set("X-CF-Colo", colo);

        return new Response(upstream.body, {
          status: upstream.status,
          headers: respHeaders
        });
      } catch (err) {
        return new Response(
          JSON.stringify({ error: { message: "Gemini 代理转发失败: " + (err?.message || String(err)) } }),
          {
            status: 500,
            headers: { "Content-Type": "application/json", "X-CF-Colo": colo, ...CORS_HEADERS }
          }
        );
      }
    }

    // 2. 火山引擎 Doubao-Seed-TTS 中转代理
    if (url.pathname === "/api/doubao") {
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405, headers: CORS_HEADERS });
      }
      try {
        const target = request.headers.get("X-Target-Endpoint") || ALLOWED_DOUBAO_ENDPOINTS[0];
        if (!ALLOWED_DOUBAO_ENDPOINTS.includes(target)) {
          return new Response(JSON.stringify({ error: "不支持的目标接口地址" }), {
            status: 403,
            headers: { "Content-Type": "application/json", ...CORS_HEADERS }
          });
        }

        const forwardHeaders = new Headers();
        forwardHeaders.set("Content-Type", "application/json");
        for (const h of [
          "Authorization",
          "X-Api-App-Id",
          "X-Api-Access-Key",
          "X-Api-Resource-Id",
          "X-Api-Key",
          "X-Api-Request-Id"
        ]) {
          const val = request.headers.get(h);
          if (val) forwardHeaders.set(h, val);
        }

        const upstream = await fetch(target, {
          method: "POST",
          headers: forwardHeaders,
          body: await request.text()
        });

        const respHeaders = new Headers(CORS_HEADERS);
        respHeaders.set(
          "Content-Type",
          upstream.headers.get("Content-Type") || "application/json; charset=utf-8"
        );
        respHeaders.set("X-CF-Colo", colo);

        return new Response(upstream.body, {
          status: upstream.status,
          headers: respHeaders
        });
      } catch (err) {
        return new Response(
          JSON.stringify({ error: "代理转发失败: " + (err?.message || String(err)) }),
          {
            status: 500,
            headers: { "Content-Type": "application/json", ...CORS_HEADERS }
          }
        );
      }
    }

    // 3. 返回 public/ 静态网页
    return env.ASSETS.fetch(request);
  }
};
