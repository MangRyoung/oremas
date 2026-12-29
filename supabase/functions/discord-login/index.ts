/* 2026-12-29 망령 「디코 인증으로 바꿔서 관리하지?」
   브라우저가 디스코드에서 받아 온 code 를 여기로 보내면, 디스코드에 물어 누구인지 확인하고 10분짜리 입장권을 준다.
   · 비밀 키 없이 PKCE(code + verifier)로 확인한다. 앱 번호와 돌아올 주소는 표 om_dc_conf 의 것만 쓴다.
   · 디스코드 토큰은 이름을 읽는 데만 쓰고 버린다. 저장하지 않는다.
   표와 함수: supabase/patch_2026-12-29_디스코드로그인.sql. JWT 확인은 끈다(공개 키가 JWT 가 아니다). */
const BASE = Deno.env.get('SUPABASE_URL') ?? '';
const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const DISCORD = Deno.env.get('DISCORD_API') ?? 'https://discord.com/api/v10';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

class Refused extends Error {}

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

async function rpc(fn: string, args: Record<string, unknown>) {
  const res = await fetch(`${BASE}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  });
  if (!res.ok) throw new Error(`DB ${res.status} ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function discordUser(client: string, redirect: string, code: string, verifier: string) {
  const got = await fetch(`${DISCORD}/oauth2/token`, {
    method: 'POST',
    body: new URLSearchParams({ client_id: client, grant_type: 'authorization_code', code, redirect_uri: redirect, code_verifier: verifier })
  });
  if (!got.ok) {
    console.warn('discord token', got.status, (await got.text()).slice(0, 200));
    throw new Refused('디스코드가 확인해 주지 않았습니다. 처음부터 다시 눌러 주세요');
  }
  const { access_token: token } = await got.json();
  const me = await fetch(`${DISCORD}/users/@me`, { headers: { Authorization: `Bearer ${token}` } });
  if (!me.ok) throw new Refused('디스코드에서 이름을 읽지 못했습니다');
  return me.json();
}

async function login(req: Request) {
  const { code, verifier } = await req.json().catch(() => ({}));
  if (typeof code !== 'string' || typeof verifier !== 'string' || !code || !/^[\w.~-]{43,128}$/.test(verifier)) {
    throw new Refused('로그인 요청이 이상합니다');
  }
  const conf = await rpc('om_dc_conf', {});
  if (!conf.client) throw new Refused('디스코드 로그인이 아직 꺼져 있습니다');
  const user = await discordUser(conf.client, conf.redirect, code, verifier);
  return rpc('om_dc_ticket_new', { p_did: String(user.id), p_uname: user.username || '', p_dname: user.global_name || user.username || '' });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'POST 만 받습니다' }, 405);
  try {
    return reply(await login(req));
  } catch (e) {
    if (e instanceof Refused) return reply({ error: e.message }, 400);
    console.error(e);
    return reply({ error: '서버에서 문제가 생겼습니다. 잠시 뒤 다시 해 주세요' }, 500);
  }
});
