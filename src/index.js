const ALLOWED_ENDPOINTS = [
  "https://openspeech.bytedance.com/api/v3/tts/unidirectional",
  "https://openspeech.bytedance.com/api/v3/plan/tts/unidirectional",
  "https://openspeech.bytedance.com/api/v3/tts/unidirectional/sse"
];

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, X-Target-Endpoint, X-Api-App-Id, X-Api-Access-Key, X-Api-Resource-Id, X-Api-Key, X-Api-Request-Id"
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1. 拦截 /api/doubao 请求并转发到火山引擎
    if (url.pathname === "/api/doubao") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405, headers: CORS_HEADERS });
      }

      try {
        const target = request.headers.get("X-Target-Endpoint") || ALLOWED_ENDPOINTS[0];
        if (!ALLOWED_ENDPOINTS.includes(target)) {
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

    // 2. 其他所有请求直接返回 public/ 里的静态页面
    return env.ASSETS.fetch(request);
  }
};
