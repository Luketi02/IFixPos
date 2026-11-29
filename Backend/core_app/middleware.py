from django.core.cache import cache
from django.http import JsonResponse
from rest_framework import status

from core_app.bootstrap import asegurar_sistema_inicializado_en_arranque


class ModoMantenimientoMiddleware:
    """
    Middleware que verifica si el sistema se encuentra en 'Modo Mantenimiento'
    durante operaciones críticas de restauración de base de datos (CU-23).
    Además, en el primer request del proceso garantiza una única verificación
    idempotente de los datos maestros iniciales del sistema.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        asegurar_sistema_inicializado_en_arranque()

        if cache.get('MAINTENANCE_MODE'):
            # Permitir rutas exclusivas de restauración o health check si fuera necesario
            if not request.path.startswith('/api/core/backups/'):
                return JsonResponse(
                    {
                        "error": "El sistema se encuentra en modo mantenimiento por restauración de base de datos.",
                        "codigo": "MODO_MANTENIMIENTO"
                    },
                    status=status.HTTP_503_SERVICE_UNAVAILABLE
                )

        response = self.get_response(request)
        # Cabeceras de seguridad defensivas en todas las respuestas HTTP
        response.setdefault('X-Content-Type-Options', 'nosniff')
        response.setdefault('X-Frame-Options', 'DENY')
        response.setdefault('Referrer-Policy', 'same-origin')
        response.setdefault(
            'Content-Security-Policy',
            "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
        )
        return response
