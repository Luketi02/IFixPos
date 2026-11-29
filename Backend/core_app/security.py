"""
Utilidades transversales de seguridad defensiva para IFixPos ERP:
- Extracción segura de metadatos HTTP (IP y User-Agent) para auditoría.
- Validación de Google reCAPTCHA del lado servidor.
- Validación binaria estricta y re-codificación de imágenes con Pillow (bloquea SVG y polyglots).
- Validación binaria estricta de PDFs (magic bytes %PDF- y tamaño máximo).
- Cálculo de huella SHA-256 para integridad de copias de seguridad.
- Despacho silencioso de alertas críticas de seguridad al correo configurado.
"""
from __future__ import annotations

import base64
import hashlib
import io
import json
import logging
import os
import re
import sys
import urllib.parse
import urllib.request
from typing import Optional, Tuple

from django.conf import settings
from django.core.exceptions import ValidationError

logger = logging.getLogger(__name__)

EXTENSIONES_IMAGEN_RASTER_SEGURAS = frozenset({'.png', '.jpg', '.jpeg', '.webp'})
FORMATO_PILLOW_POR_EXT = {
    '.png': ('PNG', 'image/png'),
    '.jpg': ('JPEG', 'image/jpeg'),
    '.jpeg': ('JPEG', 'image/jpeg'),
    '.webp': ('WEBP', 'image/webp'),
}
FORMATOS_PILLOW_ACEPTADOS = frozenset({'PNG', 'JPEG', 'WEBP'})
LIMITE_BYTES_POR_DEFECTO = 5 * 1024 * 1024


def esta_en_modo_test() -> bool:
    """Detecta si el proceso actual está ejecutando la suite de pruebas de Django."""
    return (
        'test' in sys.argv
        or 'pytest' in sys.argv[0].lower()
        or bool(getattr(settings, 'TESTING', False))
    )


def extraer_metadata_http(request) -> Tuple[Optional[str], Optional[str]]:
    """
    Extrae IP de origen y User-Agent desde un objeto HttpRequest en la frontera HTTP (apis.py).
    Nunca pasar el objeto request a services.py; pasar estos valores escalares.
    """
    if request is None:
        return None, None
    meta = getattr(request, 'META', {}) or {}
    x_forwarded = meta.get('HTTP_X_FORWARDED_FOR')
    ip_origen = None
    if x_forwarded:
        ip_origen = x_forwarded.split(',')[0].strip() or None
    if not ip_origen:
        ip_origen = (meta.get('REMOTE_ADDR') or '').strip() or None
    # Validar longitud / formato simple para evitar errores con GenericIPAddressField
    if ip_origen and len(ip_origen) > 45:
        ip_origen = None
    user_agent = (meta.get('HTTP_USER_AGENT') or '').strip()[:255] or None
    return ip_origen, user_agent


def validar_recaptcha_servidor(captcha_token: Optional[str], ip_origen: Optional[str] = None) -> None:
    """
    Valida el token CAPTCHA en el servidor.
    - Exige token no vacío siempre.
    - Si RECAPTCHA_SECRET_KEY está configurada y no estamos en tests, valida contra Google siteverify.
    """
    token = (captcha_token or '').strip()
    if not token:
        raise ValidationError("La verificación de seguridad (CAPTCHA) es obligatoria.")

    secret_key = (getattr(settings, 'RECAPTCHA_SECRET_KEY', '') or '').strip()
    if not secret_key or esta_en_modo_test():
        return

    payload = {'secret': secret_key, 'response': token}
    if ip_origen:
        payload['remoteip'] = ip_origen

    data = urllib.parse.urlencode(payload).encode('utf-8')
    req = urllib.request.Request(
        'https://www.google.com/recaptcha/api/siteverify',
        data=data,
        method='POST',
        headers={'Content-Type': 'application/x-www-form-urlencoded'}
    )
    try:
        with urllib.request.urlopen(req, timeout=5) as resp:
            resultado = json.loads(resp.read().decode('utf-8'))
        if not resultado.get('success', False):
            logger.warning("[reCAPTCHA] Validación rechazada: %s", resultado.get('error-codes'))
            raise ValidationError("La verificación CAPTCHA falló o expiró. Por favor, inténtalo nuevamente.")
    except ValidationError:
        raise
    except Exception as exc:
        logger.error("[reCAPTCHA] Error de comunicación con Google siteverify: %s", exc)
        if not getattr(settings, 'DEBUG', False):
            raise ValidationError("No se pudo validar el CAPTCHA en este momento. Intenta nuevamente.")


def validar_y_procesar_imagen_segura(
    archivo,
    *,
    max_bytes: Optional[int] = None,
    extensiones_permitidas: Optional[set] = None
) -> Tuple[bytes, str]:
    """
    Valida y re-codifica una imagen raster subida por un usuario usando Pillow:
    1. Bloquea SVG y cualquier extensión fuera de lista blanca raster (.png, .jpg, .jpeg, .webp).
    2. Valida tamaño máximo.
    3. Verifica estructura binaria real (Image.verify) y re-codifica a bytes limpios
       eliminando metadatos EXIF, comentarios y posibles polyglots.
    Retorna: (bytes_limpios, extension_normalizada).
    """
    from PIL import Image, UnidentifiedImageError

    if not archivo or not hasattr(archivo, 'name'):
        raise ValidationError("Debe adjuntar un archivo de imagen válido.")

    permitidas = (
        {ext.lower() for ext in extensiones_permitidas} & EXTENSIONES_IMAGEN_RASTER_SEGURAS
        if extensiones_permitidas
        else set(EXTENSIONES_IMAGEN_RASTER_SEGURAS)
    )
    if not permitidas:
        permitidas = set(EXTENSIONES_IMAGEN_RASTER_SEGURAS)

    _, ext = os.path.splitext(os.path.basename(str(archivo.name)))
    ext = ext.lower()
    if ext == '.svg':
        raise ValidationError("Por seguridad, los archivos SVG no están permitidos. Utilice PNG, JPG o WEBP.")
    if ext not in permitidas:
        permitidas_txt = ', '.join(sorted(permitidas))
        raise ValidationError(f"Formato de imagen no permitido. Solo se aceptan: {permitidas_txt}.")

    limite = max_bytes or LIMITE_BYTES_POR_DEFECTO
    if getattr(archivo, 'size', 0) and archivo.size > limite:
        mb = round(limite / (1024 * 1024), 1)
        raise ValidationError(f"La imagen supera el tamaño máximo permitido ({mb} MB).")

    # Leer contenido completo respetando el límite
    if hasattr(archivo, 'seek'):
        archivo.seek(0)
    raw_bytes = archivo.read(limite + 1)
    if not raw_bytes:
        raise ValidationError("El archivo de imagen está vacío.")
    if len(raw_bytes) > limite:
        mb = round(limite / (1024 * 1024), 1)
        raise ValidationError(f"La imagen supera el tamaño máximo permitido ({mb} MB).")

    # 1. Verificación estructural real
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img_check:
            formato_real = (img_check.format or '').upper()
            img_check.verify()
    except (UnidentifiedImageError, OSError, ValueError):
        raise ValidationError(
            "El archivo subido no es una imagen válida o se encuentra corrupto/disfrazado."
        )

    if formato_real not in FORMATOS_PILLOW_ACEPTADOS:
        raise ValidationError(
            "El contenido binario del archivo no corresponde a una imagen PNG, JPEG o WEBP válida."
        )

    # 2. Re-codificación limpia (elimina EXIF, comentarios y payload adjunto al final del archivo)
    formato_salida, _ = FORMATO_PILLOW_POR_EXT[ext]
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.load()
            if formato_salida == 'JPEG' and img.mode not in ('RGB', 'L'):
                img = img.convert('RGB')
            elif formato_salida in ('PNG', 'WEBP') and img.mode == 'P':
                img = img.convert('RGBA')
            buffer = io.BytesIO()
            save_kwargs = {'quality': 88} if formato_salida in ('JPEG', 'WEBP') else {'optimize': True}
            img.save(buffer, format=formato_salida, **save_kwargs)
            bytes_limpios = buffer.getvalue()
    except Exception:
        raise ValidationError("No fue posible procesar de forma segura la imagen subida.")

    if hasattr(archivo, 'seek'):
        archivo.seek(0)

    return bytes_limpios, ext


def validar_imagen_base64_segura(data_uri: str, *, max_bytes: Optional[int] = None) -> str:
    """
    Valida una imagen codificada como data URI base64 (fotos de recepción):
    - Bloquea SVG y formatos no raster.
    - Verifica tamaño real decodificado y estructura binaria con Pillow.
    """
    from PIL import Image, UnidentifiedImageError

    limpia = str(data_uri or '').strip()
    if limpia.startswith('/media/') or limpia.startswith('https://') or limpia.startswith('http://'):
        return limpia

    match = re.match(r'^data:image/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$', limpia, re.IGNORECASE)
    if not match:
        raise ValidationError("Formato de imagen inválido. Solo se admiten imágenes PNG, JPG o WEBP.")

    b64_body = re.sub(r'\s+', '', match.group(2))
    limite = max_bytes or LIMITE_BYTES_POR_DEFECTO
    try:
        raw_bytes = base64.b64decode(b64_body, validate=True)
    except Exception:
        raise ValidationError("La imagen en Base64 se encuentra corrupta o mal formada.")

    if not raw_bytes or len(raw_bytes) > limite:
        mb = round(limite / (1024 * 1024), 1)
        raise ValidationError(f"La imagen de recepción supera el límite máximo permitido ({mb} MB).")

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img_check:
            formato_real = (img_check.format or '').upper()
            img_check.verify()
    except (UnidentifiedImageError, OSError, ValueError):
        raise ValidationError("La imagen adjunta no contiene datos binarios de imagen válidos.")

    if formato_real not in FORMATOS_PILLOW_ACEPTADOS:
        raise ValidationError("Solo se permiten imágenes reales en formato PNG, JPEG o WEBP.")

    return limpia


def validar_pdf_seguro(archivo, *, max_bytes: Optional[int] = None) -> bytes:
    """
    Valida estrictamente un archivo PDF:
    1. Extensión .pdf
    2. Tamaño máximo permitido
    3. Cabecera mágica real '%PDF-' al comienzo del archivo
    Retorna los bytes verificados del PDF.
    """
    if not archivo or not hasattr(archivo, 'name'):
        raise ValidationError("Debe adjuntar un archivo PDF válido.")

    nombre_base = os.path.basename(str(archivo.name))
    _, ext = os.path.splitext(nombre_base)
    if ext.lower() != '.pdf':
        raise ValidationError("El archivo adjunto debe ser estrictamente un documento PDF (.pdf).")

    content_type = (getattr(archivo, 'content_type', '') or '').lower()
    if content_type and content_type not in ('application/pdf', 'application/octet-stream', 'application/x-pdf'):
        raise ValidationError("El tipo MIME del archivo no corresponde a un documento PDF válido.")

    limite = max_bytes or (10 * 1024 * 1024)
    if getattr(archivo, 'size', 0) and archivo.size > limite:
        mb = round(limite / (1024 * 1024), 1)
        raise ValidationError(f"El documento PDF supera el tamaño máximo permitido ({mb} MB).")

    if hasattr(archivo, 'seek'):
        archivo.seek(0)
    raw_bytes = archivo.read(limite + 1)
    if not raw_bytes:
        raise ValidationError("El documento PDF está vacío.")
    if len(raw_bytes) > limite:
        mb = round(limite / (1024 * 1024), 1)
        raise ValidationError(f"El documento PDF supera el tamaño máximo permitido ({mb} MB).")

    if not raw_bytes.startswith(b'%PDF-'):
        raise ValidationError("El archivo subido no posee una firma binaria PDF válida (%PDF-).")

    if hasattr(archivo, 'seek'):
        archivo.seek(0)

    return raw_bytes


def calcular_sha256_archivo(ruta_archivo: str) -> str:
    """Calcula el digest hexadecimal SHA-256 de un archivo en disco en bloques de 64 KB."""
    h = hashlib.sha256()
    with open(ruta_archivo, 'rb') as f:
        for bloque in iter(lambda: f.read(65536), b''):
            h.update(bloque)
    return h.hexdigest()


def enviar_alerta_seguridad_critica(*, asunto: str, detalle: str) -> None:
    """
    Despacha una alerta de seguridad por correo al destinatario configurado en
    `emailAlertasSistema` (ConfiguracionSistema) sin interrumpir el flujo principal.
    """
    try:
        from django.core.mail import EmailMessage
        from core_app.selectors import obtener_email_alertas_sistema, obtener_email_emisor
        from core_app.correos import despachar_correo_en_commit

        destinatario = (obtener_email_alertas_sistema() or '').strip()
        if not destinatario or '@' not in destinatario:
            return

        msg = EmailMessage(
            subject=f"[ALERTA SEGURIDAD IFixPos] {asunto}",
            body=detalle,
            from_email=obtener_email_emisor(),
            to=[destinatario],
        )
        despachar_correo_en_commit(
            lambda: msg.send(fail_silently=False),
            contexto=f"AlertaSeguridad ({destinatario})"
        )
    except Exception as exc:
        logger.warning("[AlertaSeguridad] No se pudo despachar correo de alerta: %s", exc)
