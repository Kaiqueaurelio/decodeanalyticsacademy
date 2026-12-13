import { getCorsHeaders } from "../_shared/cors.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';


function cleanBase64(base64: string) {
  return base64.trim().replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: getCorsHeaders(req) });

  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
    const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;

    const authHeader = req.headers.get('Authorization') || '';
    if (!authHeader.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Invalid session' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const fileName = String(body?.fileName || '').trim().replace(/[^a-zA-Z0-9._-]/g, '_').replace(/^\.+/, '').slice(-120);
    const contentType = String(body?.contentType || 'image/png').trim();
    const base64Data = cleanBase64(String(body?.base64Data || ''));

    if (!fileName || !base64Data) {
      return new Response(JSON.stringify({ error: 'fileName e base64Data são obrigatórios' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const { data: isAdmin, error: roleErr } = await admin.rpc('has_role', {
      _user_id: userData.user.id,
      _role: 'admin',
    });

    if (roleErr || !isAdmin) {
      return new Response(JSON.stringify({ error: 'Permission denied: admin only' }), {
        status: 403,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
    const MAX_BYTES = 8 * 1024 * 1024;
    if (!ALLOWED_TYPES.has(contentType)) {
      return new Response(JSON.stringify({ error: 'Tipo de imagem não suportado.' }), {
        status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
    if (base64Data.length > Math.ceil(MAX_BYTES * 4 / 3) + 4) {
      return new Response(JSON.stringify({ error: 'A imagem excede o limite de 8 MB.' }), {
        status: 413, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
    const bytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
    if (bytes.byteLength > MAX_BYTES) {
      return new Response(JSON.stringify({ error: 'A imagem excede o limite de 8 MB.' }), {
        status: 413, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
    const objectPath = `ads/${fileName}`;

    const { error: uploadError } = await admin.storage.from('ads').upload(objectPath, bytes, {
      contentType,
      cacheControl: '3600',
      upsert: true,
    });

    if (uploadError) {
      return new Response(JSON.stringify({ error: uploadError.message }), {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const { data } = admin.storage.from('ads').getPublicUrl(objectPath);
    return new Response(JSON.stringify({ publicUrl: data.publicUrl, path: objectPath }), {
      status: 200,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});