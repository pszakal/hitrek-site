/**
 * Lazy share text moderation: small denylist, then Clef-flash when AI is bound.
 * Fail-open if Workers AI is missing / errors (denylist still applies).
 *
 * Note: @cf/cloudflare/clef-flash requires Workers Paid (or AI Gateway credits)
 * on Cloudflare — Free plan returns 403 for this model.
 */

const DENY_RE =
  /\b(nigg(?:a|er)s?|fag+ots?|kikes?|retard(?:ed|s)?|cunts?|motherfuckers?|fuck\s*you|kill\s*yourself|kys)\b/i;

function clean(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * @param {any} env
 * @param {{ name?: string, place: string }} args
 * @returns {Promise<{ ok: true } | { ok: false, error: string, code: string }>}
 */
export async function moderateShareText(env, { name, place }) {
  const placeT = clean(place);
  const nameT = clean(name);
  const combined = `${nameT} ${placeT}`.trim();
  if (!combined) return { ok: true };

  if (DENY_RE.test(combined)) {
    return {
      ok: false,
      code: 'share_blocked',
      error: 'This name isn’t allowed for public shares. Try a different title.',
    };
  }

  // Skip AI for very short, boring labels (saves neurons).
  if (combined.length < 3) return { ok: true };

  if (!env?.AI || typeof env.AI.run !== 'function') {
    return { ok: true };
  }

  try {
    const res = await env.AI.run('@cf/cloudflare/clef-flash', {
      model: 'clef-flash',
      state: {
        app: 'HiTrek — public hiking route share page (family-friendly)',
        name: nameT || null,
        place: placeT,
      },
      questions: {
        decision: {
          type: 'choice',
          instructions:
            'Should this text be published as the title/place on a public hiking-app share link?',
          criteria: {
            allow:
              'Normal trail, place, or trip names suitable for a public outdoor app',
            block:
              'Hate, slurs, sexual content, harassment, scams, threats, or otherwise inappropriate for a family-friendly hiking share',
          },
        },
      },
    });

    const ans = res?.answers?.decision;
    const choice = ans?.choice;
    const conf = typeof ans?.confidence === 'number' ? ans.confidence : 0;
    const pBlock = ans?.probabilities?.block;

    const blocked =
      choice === 'block' &&
      (conf >= 0.55 || (typeof pBlock === 'number' && pBlock >= 0.55));

    if (blocked) {
      return {
        ok: false,
        code: 'share_blocked',
        error: 'This name isn’t allowed for public shares. Try a different title.',
      };
    }
    return { ok: true };
  } catch (err) {
    // Fail open: Free plan / missing binding / transient AI errors must not brick share.
    console.error('[moderate] clef-flash', err?.message || err);
    return { ok: true };
  }
}
