// Cloudflare Pages Function: /api/doubao
// 仅允许转发至火山引擎官方语音域名，防止被滥用为开放代理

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

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost(context) {
  try {
    const req = context.request;
    const target = req.headers.get("X-Target-Endpoint") || ALLOWED_ENDPOINTS[0];

    if (!ALLOWED_ENDPOINTS.includes(target)) {
      return new Response(JSON.stringify({ error: "不支持的目标接口地址" }), {
        status: 403,
        headers: { "Content-Type": "application/json", ...CORS_HEADERS }
      });
    }

    const forwardHeaders = new Headers();
    forwardHeaders.set("Content-Type", "application/json");

    const passThrough = [
      "Authorization",
      "X-Api-App-Id",
      "X-Api-Access-Key",
      "X-Api-Resource-Id",
      "X-Api-Key",
      "X-Api-Request-Id"
    ];

    for (const h of passThrough) {
      const val = req.headers.get(h);
      if (val) forwardHeaders.set(h, val);
    }

    const body = await req.text();
    const upstream = await fetch(target, {
      method: "POST",
      headers: forwardHeaders,
      body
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