// Helpers partagés pour les Edge Functions Supabase
// Auth check + rate limiting + audit log

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/**
 * Vérifie le JWT de l'user et renvoie son ID.
 * Throw si non authentifié.
 */
export async function requireAuth(req: Request): Promise<{ userId: string; supabaseAdmin: any }> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    throw new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const token = authHeader.replace('Bearer ', '');

  // Client public pour vérifier le JWT user
  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) {
    throw new Response(JSON.stringify({ error: 'Invalid token' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Client admin pour les opérations privilégiées (rate limit, audit log)
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const supabaseAdmin = createClient(supabaseUrl, serviceKey);

  return { userId: user.id, supabaseAdmin };
}

/**
 * Rate limiting : max N appels par fenêtre de temps pour un endpoint donné.
 * Throw si dépassé.
 */
export async function rateLimit(params: {
  supabaseAdmin: any;
  userId: string;
  endpoint: string;
  maxRequests: number;
  windowSeconds: number;
}) {
  const { supabaseAdmin, userId, endpoint, maxRequests, windowSeconds } = params;
  const now = new Date();

  // Lire l'état actuel
  const { data: existing } = await supabaseAdmin
    .from('rate_limits')
    .select('*')
    .eq('user_id', userId)
    .eq('endpoint', endpoint)
    .maybeSingle();

  if (!existing) {
    // Première requête → on crée la ligne
    await supabaseAdmin.from('rate_limits').insert({
      user_id: userId,
      endpoint,
      request_count: 1,
      window_start: now.toISOString(),
    });
    return;
  }

  const windowStart = new Date(existing.window_start);
  const elapsed = (now.getTime() - windowStart.getTime()) / 1000;

  if (elapsed > windowSeconds) {
    // Nouvelle fenêtre → reset
    await supabaseAdmin
      .from('rate_limits')
      .update({ request_count: 1, window_start: now.toISOString() })
      .eq('user_id', userId)
      .eq('endpoint', endpoint);
    return;
  }

  if (existing.request_count >= maxRequests) {
    throw new Response(
      JSON.stringify({ error: `Rate limit exceeded. Max ${maxRequests} requests per ${windowSeconds}s.` }),
      {
        status: 429,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }

  // Incrémenter
  await supabaseAdmin
    .from('rate_limits')
    .update({ request_count: existing.request_count + 1 })
    .eq('user_id', userId)
    .eq('endpoint', endpoint);
}

/**
 * Log d'audit (sécurité)
 */
export async function auditLog(params: {
  supabaseAdmin: any;
  userId: string;
  action: string;
  details?: any;
  req: Request;
}) {
  const { supabaseAdmin, userId, action, details, req } = params;
  try {
    await supabaseAdmin.from('audit_log').insert({
      user_id: userId,
      action,
      details: details || null,
      ip_address: req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || null,
      user_agent: req.headers.get('user-agent') || null,
    });
  } catch (e) {
    console.error('audit_log error:', e);
    // Ne fait jamais crash l'app pour un échec d'audit
  }
}

/**
 * Helper pour appeler l'API Anthropic
 */
export async function callAnthropic(params: {
  system: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  maxTokens?: number;
}): Promise<string> {
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  if (!apiKey) {
    throw new Error('ANTHROPIC_API_KEY not configured');
  }

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: params.maxTokens || 1024,
      system: params.system,
      messages: params.messages,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Anthropic API error: ${res.status} ${errText}`);
  }

  const data = await res.json();
  const text = (data.content || [])
    .filter((b: any) => b.type === 'text')
    .map((b: any) => b.text)
    .join('');
  return text;
}
