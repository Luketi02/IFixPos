/**
 * Utilidades defensivas contra XSS y manipulación de enlaces en Frontend (IFixPos).
 */

const MAPA_ESCAPE_HTML = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '`': '&#96;'
};

/**
 * Escapa caracteres especiales HTML para interpolación segura en plantillas de impresión/PDF.
 */
export function escapeHtml(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).replace(/[&<>"'`]/g, (ch) => MAPA_ESCAPE_HTML[ch] || ch);
}

/**
 * Valida que una URL utilice únicamente protocolos seguros (http, https o ruta relativa '/').
 * Bloquea esquemas peligrosos como javascript:, vbscript: o data:text/html.
 */
export function validarUrlSegura(url, fallback = '#') {
  if (!url || typeof url !== 'string') return fallback;
  const limpia = url.trim();
  if (!limpia) return fallback;
  // Bloquear caracteres de control o protocolos relativos peligrosos (//)
  if (/[\u0000-\u001F\u007F]/.test(limpia) || limpia.startsWith('//')) {
    return fallback;
  }
  if (/^https?:\/\//i.test(limpia) || limpia.startsWith('/')) {
    return limpia;
  }
  return fallback;
}

/**
 * Valida URL segura para atributo src de imágenes (acepta http/https, ruta relativa '/' o data:image raster).
 * Bloquea explícitamente SVG en data URI (data:image/svg+xml).
 */
export function validarUrlImagenSegura(url, fallback = '') {
  if (!url || typeof url !== 'string') return fallback;
  const limpia = url.trim();
  if (!limpia || /[\u0000-\u001F\u007F]/.test(limpia) || limpia.startsWith('//')) {
    return fallback;
  }
  if (/^https?:\/\//i.test(limpia) || limpia.startsWith('/')) {
    return limpia;
  }
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(limpia)) {
    return limpia;
  }
  return fallback;
}

/**
 * Sanitiza fragmentos HTML opcionales de secciones eliminando scripts, eventos inline y protocolos peligrosos.
 */
export function sanitizarHtmlSeccion(html) {
  if (!html || typeof html !== 'string') return '';
  return html
    .replace(/<(script|iframe|object|embed|style|link|meta|base|form)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|iframe|object|embed|style|link|meta|base|form)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data:text\/html)[^"']*\2/gi, '$1="#"');
}
