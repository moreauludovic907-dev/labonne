<<<<<<< HEAD
// ============================================================
// EDGE FUNCTION : parse-quote
// Transforme une dictée artisan en JSON de devis structuré
// - Auth obligatoire
// - Rate limit : 30 / min
// ============================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
=======
// Edge Function : parse-quote
// Transforme une dictée artisan en JSON de devis structuré
// - Auth obligatoire
// - Rate limit : 30 requêtes / minute par user

import { corsHeaders, requireAuth, rateLimit, auditLog, callAnthropic } from '../_shared/helpers.ts';
>>>>>>> 66f25690e9a15152055b3d61ae51f723f81d52ad

const SYSTEM_PROMPT = `Tu transformes la dictée d'un artisan BTP français en JSON de devis structuré.

Format de réponse OBLIGATOIRE (JSON strict, pas de markdown, pas de backticks) :
{
  "client_name": string | null,
  "lines": [
    {
<<<<<<< HEAD
      "label": string,
      "quantity": number,
      "unit": string,
      "unitPrice": number,
      "vatRate": 5.5 | 10 | 20
=======
      "label": string,           // ex: "Pose PAC Daikin"
      "quantity": number,        // ex: 8
      "unit": string,            // "h" pour heures, "u" pour unité, "m" pour mètre, "m²", "m³", "forfait"
      "unitPrice": number,       // prix unitaire HT en euros
      "vatRate": 5.5 | 10 | 20   // TVA française : 5.5% (rénovation énergétique), 10% (rénovation), 20% (neuf)
>>>>>>> 66f25690e9a15152055b3d61ae51f723f81d52ad
    }
  ],
  "notes": string | null
}

Règles :
- Si l'artisan ne précise pas la TVA, choisis 10% par défaut (rénovation classique).
- Si pas de prix unitaire, mets 0 (l'artisan le complètera).
<<<<<<< HEAD
- Si pas de quantité, mets 1. Si pas d'unité, déduis : "8h" → "h", "10 mètres" → "m".
- Découpe en plusieurs lignes si l'artisan parle de plusieurs prestations.
- Unités possibles : "h", "u", "m", "m²", "m³", "forfait", "kg", "l"
=======
- Si l'artisan parle d'un client par son nom, mets-le dans client_name.
- Si pas de quantité, mets 1.
- Si pas d'unité, déduis intelligemment : "pose de 8h" → unit="h", "10 mètres de gouttière" → unit="m".
- Découpe en plusieurs lignes si l'artisan parle de plusieurs prestations.
>>>>>>> 66f25690e9a15152055b3d61ae51f723f81d52ad

Exemple :
Dictée : "Pour Mr Dupont, pose PAC Daikin 8h main d'œuvre à 65 euros TVA 10, plus matériel 1200 euros TVA 20"
Réponse :
<<<<<<< HEAD
{"client_name":"Mr Dupont","lines":[{"label":"Pose PAC Daikin (main d'œuvre)","quantity":8,"unit":"h","unitPrice":65,"vatRate":10},{"label":"Matériel PAC Daikin","quantity":1,"unit":"forfait","unitPrice":1200,"vatRate":20}],"notes":null}`;
=======
{
  "client_name": "Mr Dupont",
  "lines": [
    {"label": "Pose PAC Daikin (main d'œuvre)", "quantity": 8, "unit": "h", "unitPrice": 65, "vatRate": 10},
    {"label": "Matériel PAC Daikin", "quantity": 1, "unit": "forfait", "unitPrice": 1200, "vatRate": 20}
  ],
  "notes": null
}`;
>>>>>>> 66f25690e9a15152055b3d61ae51f723f81d52ad

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
<<<<<<< HEAD
    // ============ AUTH ============
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Invalid token' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const supabaseAdmin = createClient(supabaseUrl, serviceKey);
    const userId = user.id;

    // ============ RATE LIMIT (30/min) ============
    const now = new Date();
    const { data: existing } = await supabaseAdmin
      .from('rate_limits').select('*')
      .eq('user_id', userId).eq('endpoint', 'parse-quote').maybeSingle();

    if (!existing) {
      await supabaseAdmin.from('rate_limits').insert({
        user_id: userId, endpoint: 'parse-quote', request_count: 1, window_start: now.toISOString(),
      });
    } else {
      const elapsed = (now.getTime() - new Date(existing.window_start).getTime()) / 1000;
      if (elapsed > 60) {
        await supabaseAdmin.from('rate_limits').update({
          request_count: 1, window_start: now.toISOString(),
        }).eq('user_id', userId).eq('endpoint', 'parse-quote');
      } else if (existing.request_count >= 30) {
        return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), {
          status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      } else {
        await supabaseAdmin.from('rate_limits').update({
          request_count: existing.request_count + 1,
        }).eq('user_id', userId).eq('endpoint', 'parse-quote');
      }
    }

    // ============ VALIDATION ============
=======
    const { userId, supabaseAdmin } = await requireAuth(req);
    await rateLimit({
      supabaseAdmin,
      userId,
      endpoint: 'parse-quote',
      maxRequests: 30,
      windowSeconds: 60,
    });

>>>>>>> 66f25690e9a15152055b3d61ae51f723f81d52ad
    const body = await req.json();
    const transcript = typeof body.transcript === 'string' ? body.transcript.slice(0, 5000) : '';
    if (!transcript.trim()) {
      return new Response(JSON.stringify({ error: 'transcript required' }), {
<<<<<<< HEAD
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // ============ CLAUDE ============
    const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
    const anthropicRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey!,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1200,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: transcript }],
      }),
    });

    if (!anthropicRes.ok) {
      const errText = await anthropicRes.text();
      return new Response(JSON.stringify({ error: 'Claude error', details: errText }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const data = await anthropicRes.json();
    const raw = (data.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('');

    // ============ PARSING & SANITIZATION ============
    let parsed: any;
    try {
      parsed = JSON.parse(raw.replace(/```json|```/g, '').trim());
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid JSON from AI', raw }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

=======
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const raw = await callAnthropic({
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: transcript }],
      maxTokens: 1200,
    });

    // Parsing robuste : enlever markdown si présent, parser JSON
    let parsed: any;
    try {
      const cleaned = raw.replace(/```json|```/g, '').trim();
      parsed = JSON.parse(cleaned);
    } catch (e) {
      console.error('JSON parse failed:', raw);
      return new Response(JSON.stringify({ error: 'AI returned invalid JSON', raw }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validation/sanitization du retour
>>>>>>> 66f25690e9a15152055b3d61ae51f723f81d52ad
    const safeOutput = {
      client_name: typeof parsed.client_name === 'string' ? parsed.client_name : null,
      lines: Array.isArray(parsed.lines) ? parsed.lines.map((l: any) => ({
        label: String(l.label || '').slice(0, 200),
        quantity: Number(l.quantity) || 1,
        unit: ['h', 'u', 'm', 'm²', 'm³', 'forfait', 'kg', 'l'].includes(l.unit) ? l.unit : 'h',
        unitPrice: Math.max(0, Number(l.unitPrice) || 0),
        vatRate: [5.5, 10, 20].includes(Number(l.vatRate)) ? Number(l.vatRate) : 10,
      })) : [],
      notes: typeof parsed.notes === 'string' ? parsed.notes.slice(0, 500) : null,
    };

<<<<<<< HEAD
    // Audit log
    try {
      await supabaseAdmin.from('audit_log').insert({
        user_id: userId,
        action: 'parse-quote',
        details: { transcript_length: transcript.length, lines_count: safeOutput.lines.length },
      });
    } catch {}

    return new Response(JSON.stringify(safeOutput), {
      status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    console.error('parse-quote error:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Internal error' }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
=======
    await auditLog({
      supabaseAdmin,
      userId,
      action: 'parse-quote',
      details: { transcript_length: transcript.length, lines_count: safeOutput.lines.length },
      req,
    });

    return new Response(JSON.stringify(safeOutput), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err: any) {
    if (err instanceof Response) return err;
    console.error('parse-quote error:', err);
    return new Response(JSON.stringify({ error: err?.message || 'Internal error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
>>>>>>> 66f25690e9a15152055b3d61ae51f723f81d52ad
    });
  }
});
