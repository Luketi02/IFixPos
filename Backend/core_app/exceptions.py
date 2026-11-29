"""
Manejador de excepciones unificado para Django REST Framework en IFixPos (§4.1).
Conserva intactas todas las claves de validación esperadas por el frontend y las suites
de pruebas existentes, e inyecta de forma consistente `error` y `codigo_error` cuando
una respuesta de error de DRF solo expone `detail` o errores por campo.
"""
from typing import Any, Optional
from django.utils import timezone
from rest_framework.views import exception_handler
from core_app.security import extraer_metadata_http


def _auditar_acceso_restringido(response, context: dict) -> None:
    """Registra en LogSistema los intentos rechazados con HTTP 401, 403 o 429 con IP y ruta."""
    status_code = getattr(response, 'status_code', None)
    if status_code not in (401, 403, 429):
        return
    try:
        from core_app.models import LogSistema
        request = context.get('request') if isinstance(context, dict) else None
        ip_origen, user_agent = extraer_metadata_http(request)
        ruta = getattr(request, 'path', '') or ''
        metodo = getattr(request, 'method', '') or ''
        usuario = getattr(request, 'user', None)
        usuario_valido = usuario if (usuario and getattr(usuario, 'is_authenticated', False) and getattr(usuario, 'id_usuario', None)) else None

        acciones = {
            401: "Acceso no autenticado rechazado (401)",
            403: "Acceso denegado por falta de permisos (403)",
            429: "Límite de solicitudes excedido / Throttling (429)",
        }
        LogSistema.objects.create(
            fecha_hora=timezone.now(),
            accion=acciones[status_code],
            detalle=f"{metodo} {ruta}"[:1000],
            tipo="SEGURIDAD",
            modulo_origen="SeguridadHTTP",
            tabla_afectada="api_request",
            id_usuario=usuario_valido,
            ip_origen=ip_origen,
            user_agent=user_agent
        )
    except Exception:
        # Nunca interrumpir la respuesta HTTP si la tabla de logs aún no está lista
        pass


def _extraer_primer_mensaje(data: Any) -> Optional[str]:
    if isinstance(data, str):
        return data
    if isinstance(data, list) and data:
        return _extraer_primer_mensaje(data[0])
    if isinstance(data, dict):
        if 'error' in data and isinstance(data['error'], str):
            return data['error']
        if 'detail' in data:
            return _extraer_primer_mensaje(data['detail'])
        for k, v in data.items():
            if k in ('codigo', 'codigo_error', 'campos'):
                continue
            msg = _extraer_primer_mensaje(v)
            if msg:
                return msg
    return None


def manejador_excepciones_ifixpos(exc: Exception, context: dict):
    response = exception_handler(exc, context)
    if response is None:
        return None

    if isinstance(response.data, dict):
        if 'error' not in response.data:
            mensaje_principal = _extraer_primer_mensaje(response.data)
            if mensaje_principal:
                response.data['error'] = str(mensaje_principal)
        if 'codigo_error' not in response.data:
            codigo = getattr(exc, 'default_code', 'error_validacion')
            response.data['codigo_error'] = str(codigo)

    _auditar_acceso_restringido(response, context)
    return response

