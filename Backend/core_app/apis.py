from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.exceptions import PermissionDenied

from core_app.models import ConfiguracionSistema
from core_app.selectors import (
    obtener_todas_las_configuraciones,
    obtener_notificaciones_usuario,
    contar_notificaciones_no_leidas,
)
from core_app.serializers import (
    ConfiguracionUpdateInputSerializer,
    NotificacionOutputSerializer,
)
from core_app.services import (
    actualizar_configuracion_global,
    marcar_notificacion_leida,
    marcar_todas_notificaciones_leidas,
    eliminar_notificacion,
    eliminar_todas_notificaciones,
)
from users_app.models import Usuario

# Compatibilidad transparente para acceso como propiedad request.user.rol
if not hasattr(Usuario, 'rol'):
    Usuario.rol = property(lambda self: getattr(self, 'id_rol', None))


class SupportEmailApi(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        from core_app.selectors import obtener_email_soporte
        return Response({"email": obtener_email_soporte()})


class ConfiguracionPublicaComercioApi(APIView):
    """
    Endpoint público que expone datos comerciales, bancarios e institucionales no sensibles
    de la empresa para clientes, carritos y modales de pago (CU-42).
    """
    permission_classes = [AllowAny]

    def get(self, request):
        from decimal import Decimal
        from core_app.selectors import (
            obtener_configuracion_texto,
            obtener_configuracion_decimal,
            obtener_direccion_local_formateada,
            obtener_datos_bancarios_comercio,
            obtener_dias_garantia_reparacion,
            obtener_dias_limite_retiro_equipo,
            obtener_minutos_reserva_venta_pendiente,
            obtener_minutos_expiracion_mp,
            obtener_email_soporte,
        )
        data = {
            "nombreLocal": obtener_configuracion_texto('nombreLocal', 'IFix Servicio Técnico & Store'),
            "telefonoLocal": obtener_configuracion_texto('telefonoLocal', ''),
            "emailLocal": obtener_configuracion_texto('emailLocal', 'contacto@empresa.com'),
            "emailSoporte": obtener_email_soporte(),
            "direccionLocal": obtener_direccion_local_formateada(''),
            "cuilLocal": obtener_configuracion_texto('cuilLocal', ''),
            "imagenLocal": obtener_configuracion_texto('imagenLocal', '/itemLogoVentana.svg'),
            "datosBancarios": obtener_datos_bancarios_comercio(),
            "garantia": {
                "diasGarantiaReparacion": obtener_dias_garantia_reparacion(),
                "diasLimiteRetiroEquipo": obtener_dias_limite_retiro_equipo(),
            },
            "tiempos": {
                "minutosReserva": obtener_minutos_reserva_venta_pendiente(),
                "minutosExpiracionMP": obtener_minutos_expiracion_mp(),
            },
            "logistica": {
                "envioLocal": float(obtener_configuracion_decimal('envioLocal', Decimal('0.00'))),
                "envioRegional": float(obtener_configuracion_decimal('envioRegional', Decimal('0.00'))),
                "envioNacional": float(obtener_configuracion_decimal('envioNacional', Decimal('0.00'))),
            }
        }
        resp = Response(data, status=status.HTTP_200_OK)
        resp["Cache-Control"] = "public, max-age=60"
        return resp



class ConfiguracionGlobalApi(APIView):
    """
    API endpoint para consultar y actualizar la configuración global del sistema (CU-42).
    Acceso exclusivo para usuarios con rol 'ADMIN'.
    """
    permission_classes = [IsAuthenticated]

    def _verificar_admin(self, user):
        rol = getattr(user, 'rol', None) or getattr(user, 'id_rol', None)
        codigo_rol = getattr(rol, 'codigo', None)
        if codigo_rol != 'ADMIN':
            raise PermissionDenied("Acceso denegado. Se requieren permisos de Administrador para gestionar la configuración global.")

    def get(self, request):
        self._verificar_admin(request.user)
        configuraciones = obtener_todas_las_configuraciones()
        return Response(configuraciones, status=status.HTTP_200_OK)

    def put(self, request):
        self._verificar_admin(request.user)
        serializer = ConfiguracionUpdateInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        resultado = actualizar_configuracion_global(
            usuario_admin=request.user,
            datos_validados=serializer.validated_data
        )

        return Response({
            "mensaje": "Configuraciones globales actualizadas exitosamente.",
            "resultado": resultado,
            "configuraciones": obtener_todas_las_configuraciones()
        }, status=status.HTTP_200_OK)


class SubirLogoEmpresaApi(APIView):
    """
    API endpoint para cargar o reemplazar el logo de la empresa (imagenLocal).
    Acceso exclusivo para administradores.
    """
    permission_classes = [IsAuthenticated]

    def _verificar_admin(self, user):
        rol = getattr(user, 'rol', None) or getattr(user, 'id_rol', None)
        codigo_rol = getattr(rol, 'codigo', None)
        if codigo_rol != 'ADMIN':
            raise PermissionDenied("Acceso denegado. Se requieren permisos de Administrador para subir el logo.")

    def post(self, request):
        from django.core.exceptions import ValidationError
        self._verificar_admin(request.user)

        archivo = request.FILES.get('logo') or request.FILES.get('imagen') or request.FILES.get('file')
        if not archivo:
            return Response(
                {"error": "No se recibió ningún archivo de imagen para el logo institucional."},
                status=status.HTTP_400_BAD_REQUEST
            )

        from core_app.services import guardar_logo_empresa
        try:
            url_logo = guardar_logo_empresa(archivo=archivo, usuario_admin=request.user)
            return Response({
                "mensaje": "Logo institucional actualizado exitosamente.",
                "imagen_url": url_logo,
                "configuraciones": obtener_todas_las_configuraciones()
            }, status=status.HTTP_200_OK)
        except ValidationError as e:
            return Response(
                {"error": e.messages if hasattr(e, 'messages') else str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )


# ==============================================================================
# GESTIÓN DE NOTIFICACIONES 
# ==============================================================================

class ListarNotificacionesApi(APIView):
    """
    GET /api/core/notificaciones/
    Retorna el listado de notificaciones del usuario autenticado ordenadas cronológicamente,
    junto con el contador de no leídas para alimentar la campanita del frontend.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        notificaciones_qs = obtener_notificaciones_usuario(usuario=request.user)
        no_leidas_count = contar_notificaciones_no_leidas(usuario=request.user)
        serializer = NotificacionOutputSerializer(notificaciones_qs, many=True)
        return Response({
            "no_leidas_count": no_leidas_count,
            "notificaciones": serializer.data
        }, status=status.HTTP_200_OK)


class MarcarNotificacionLeidaApi(APIView):
    """
    PATCH /api/core/notificaciones/<int:id_notificacion>/leer/
    Marca una notificación específica como leída (leida=True).
    Garantiza que el usuario autenticado sea el titular legítimo de la alerta.
    """
    permission_classes = [IsAuthenticated]

    def patch(self, request, id_notificacion: int):
        from django.core.exceptions import ObjectDoesNotExist
        from rest_framework.exceptions import NotFound

        try:
            notificacion = marcar_notificacion_leida(
                usuario=request.user,
                id_notificacion=id_notificacion
            )
            return Response({
                "mensaje": "Notificación marcada como leída.",
                "id_notificacion": notificacion.id_notificacion,
                "leida": notificacion.leida
            }, status=status.HTTP_200_OK)
        except ObjectDoesNotExist:
            raise NotFound(f"No existe ninguna notificación con ID {id_notificacion}.")

    def delete(self, request, id_notificacion: int):
        from django.core.exceptions import ObjectDoesNotExist
        from rest_framework.exceptions import NotFound

        try:
            eliminar_notificacion(usuario=request.user, id_notificacion=id_notificacion)
            return Response({
                "mensaje": "Notificación eliminada exitosamente.",
                "id_notificacion": id_notificacion
            }, status=status.HTTP_200_OK)
        except ObjectDoesNotExist:
            raise NotFound(f"No existe ninguna notificación con ID {id_notificacion}.")


class EliminarNotificacionApi(APIView):
    """
    DELETE /api/core/notificaciones/<int:id_notificacion>/eliminar/
    Elimina físicamente una alerta específica del usuario autenticado.
    """
    permission_classes = [IsAuthenticated]

    def delete(self, request, id_notificacion: int):
        from django.core.exceptions import ObjectDoesNotExist
        from rest_framework.exceptions import NotFound

        try:
            eliminar_notificacion(usuario=request.user, id_notificacion=id_notificacion)
            return Response({
                "mensaje": "Notificación eliminada exitosamente.",
                "id_notificacion": id_notificacion
            }, status=status.HTTP_200_OK)
        except ObjectDoesNotExist:
            raise NotFound(f"No existe ninguna notificación con ID {id_notificacion}.")


class MarcarTodasLeidasApi(APIView):
    """
    PATCH /api/core/notificaciones/leer-todas/
    Marca masivamente como leídas todas las notificaciones pendientes del usuario autenticado.
    """
    permission_classes = [IsAuthenticated]

    def patch(self, request):
        actualizadas = marcar_todas_notificaciones_leidas(usuario=request.user)
        return Response({
            "mensaje": "Todas las notificaciones fueron marcadas como leídas.",
            "actualizadas": actualizadas
        }, status=status.HTTP_200_OK)


class EliminarTodasNotificacionesApi(APIView):
    """
    DELETE /api/core/notificaciones/eliminar-todas/
    Elimina todas las notificaciones visibles de la campanita para el usuario autenticado.
    """
    permission_classes = [IsAuthenticated]

    def delete(self, request):
        total = eliminar_todas_notificaciones(usuario=request.user)
        return Response({
            "mensaje": "Todas las notificaciones fueron eliminadas exitosamente.",
            "eliminadas": total
        }, status=status.HTTP_200_OK)


# ==============================================================================
# CU-40: FILTRAR LOGS DE AUDITORÍA
# ==============================================================================

class FiltrarLogsAuditoriaApi(APIView):
    """
    CU-40: Filtrar Logs de Auditoría.
    Endpoint exclusivo para Administradores.
    Permite auditar la trazabilidad de eventos del sistema cruzando filtros de usuario,
    módulo, acción, tabla afectada y términos de búsqueda.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from core_app.selectors import filtrar_logs_auditoria
        from core_app.serializers import FiltrarLogsAuditoriaInputSerializer, LogSistemaOutputSerializer

        serializer = FiltrarLogsAuditoriaInputSerializer(data=request.query_params)
        serializer.is_valid(raise_exception=True)

        logs = filtrar_logs_auditoria(
            usuario_ejecutor=request.user,
            filtros=serializer.validated_data
        )

        output = LogSistemaOutputSerializer(logs, many=True)
        return Response(output.data, status=status.HTTP_200_OK)


# ==============================================================================
# CU-22 & CU-23: COPIAS DE SEGURIDAD Y RESTAURACIÓN (APIS)
# ==============================================================================

class BaseBackupAdminApiView(APIView):
    """Clase base de seguridad que garantiza el rol ADMIN para endpoints de backups."""
    permission_classes = [IsAuthenticated]

    def _verificar_admin(self, user):
        rol = getattr(user, 'rol', None) or getattr(user, 'id_rol', None)
        codigo_rol = (getattr(rol, 'codigo', '') or '').upper()
        nombre_rol = (getattr(rol, 'nombre_rol', '') or '').lower()
        if codigo_rol not in ['ADMIN', 'ADMINISTRADOR'] and 'admin' not in nombre_rol:
            raise PermissionDenied("Acceso denegado. Se requieren permisos de Administrador para gestionar copias de seguridad.")


class EstadoAlmacenamientoApi(BaseBackupAdminApiView):
    """
    CU-22: Verifica en tiempo real el espacio libre en disco, permisos de escritura
    y estado general del repositorio seguro de copias de seguridad.
    """
    def get(self, request):
        self._verificar_admin(request.user)
        from core_app.selectors import obtener_estado_almacenamiento
        estado = obtener_estado_almacenamiento()
        return Response(estado, status=status.HTTP_200_OK)


class ListarCopiasSeguridadApi(BaseBackupAdminApiView):
    """
    CU-22 / CU-23: Consulta y despliega el listado completo de copias de seguridad
    almacenadas en el servidor, con metadatos de peso, versión y fecha.
    """
    def get(self, request):
        self._verificar_admin(request.user)
        from core_app.selectors import listar_copias_seguridad
        from core_app.serializers import CopiaSeguridadOutputSerializer

        copias = listar_copias_seguridad()
        serializer = CopiaSeguridadOutputSerializer(copias, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class GenerarCopiaSeguridadApi(BaseBackupAdminApiView):
    """
    CU-22: Genera de forma manual e inmediata un respaldo completo de la base de datos.
    Verifica almacenamiento, bloquea escrituras y almacena el volcado SQL en directorio seguro.
    """
    def post(self, request):
        self._verificar_admin(request.user)
        from core_app.services import generar_copia_seguridad_manual
        from core_app.serializers import CopiaSeguridadOutputSerializer

        version = request.data.get('version', '1.0.0')
        copia = generar_copia_seguridad_manual(
            usuario_admin=request.user,
            version=version
        )
        serializer = CopiaSeguridadOutputSerializer(copia)
        return Response({
            "mensaje": "Copia de seguridad generada exitosamente.",
            "backup": serializer.data
        }, status=status.HTTP_201_CREATED)


class DescargarCopiaSeguridadApi(BaseBackupAdminApiView):
    """
    CU-22: Permite al Administrador descargar localmente el archivo físico del respaldo.
    Audita obligatoriamente la descarga en LogSistema con dirección IP.
    """
    def get(self, request, id_backup: int):
        import os
        from django.http import FileResponse
        from rest_framework.exceptions import NotFound
        from core_app.selectors import obtener_copia_seguridad
        from core_app.services import registrar_descarga_copia_seguridad
        from core_app.security import extraer_metadata_http

        self._verificar_admin(request.user)
        copia = obtener_copia_seguridad(id_backup)

        if not os.path.exists(copia.ubicacion_archivo):
            raise NotFound("El archivo físico de respaldo no existe en el servidor.")

        ip_origen, user_agent = extraer_metadata_http(request)
        registrar_descarga_copia_seguridad(
            usuario_admin=request.user,
            copia=copia,
            ip_origen=ip_origen,
            user_agent=user_agent
        )

        nombre_archivo = os.path.basename(copia.ubicacion_archivo)
        return FileResponse(
            open(copia.ubicacion_archivo, 'rb'),
            as_attachment=True,
            filename=nombre_archivo
        )


class SolicitarTokenRestauracionApi(BaseBackupAdminApiView):
    """
    CU-23: Genera y envía por correo electrónico un código OTP de un solo uso
    para autorizar la restauración destructiva de la base de datos.
    """
    def post(self, request, id_backup: int):
        self._verificar_admin(request.user)
        from core_app.services import solicitar_token_restauracion

        solicitar_token_restauracion(
            usuario_admin=request.user,
            id_backup=id_backup
        )
        return Response({
            "mensaje": "Token de seguridad enviado al correo electrónico del administrador."
        }, status=status.HTTP_200_OK)


class RestaurarSistemaApi(BaseBackupAdminApiView):
    """
    CU-23: Ejecuta la reversión completa de la base de datos al estado del respaldo seleccionado.
    Exige contraseña de administrador y validación de OTP en caché (protegido con throttling OTP).
    Activa modo mantenimiento durante el proceso y requiere reinicio de sesión al culminar.
    """
    throttle_scope = 'otp'

    def post(self, request, id_backup: int):
        self._verificar_admin(request.user)
        from core_app.serializers import RestaurarBackupInputSerializer
        from core_app.services import ejecutar_restauracion_sistema
        from core_app.security import extraer_metadata_http

        serializer = RestaurarBackupInputSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        ip_origen, user_agent = extraer_metadata_http(request)
        resultado = ejecutar_restauracion_sistema(
            usuario_admin=request.user,
            id_backup=id_backup,
            datos_validados=serializer.validated_data,
            ip_origen=ip_origen,
            user_agent=user_agent
        )

        return Response(resultado, status=status.HTTP_200_OK)


class DepurarBackupsHuerfanosApi(BaseBackupAdminApiView):
    """
    CU-22: Depura archivos .sql huérfanos del disco del servidor que no estén registrados en la BD.
    """
    def post(self, request):
        self._verificar_admin(request.user)
        from core_app.services import depurar_archivos_backup_huerfanos
        res = depurar_archivos_backup_huerfanos()
        return Response({
            "mensaje": (
                f"Depuración completada: {res['eliminados']} archivos sueltos eliminados ({res['mb_liberados']} MB liberados)"
                + (f" y {res.get('registros_bd_eliminados', 0)} registro(s) sin archivo limpiados." if res.get('registros_bd_eliminados') else ".")
            ),
            "detalle": res
        }, status=status.HTTP_200_OK)


class EjecutarCicloBackupsApi(BaseBackupAdminApiView):
    """
    CU-22: Evalúa o fuerza la ejecución del ciclo de respaldos programados con precedencia jerárquica.
    """
    def post(self, request):
        self._verificar_admin(request.user)
        from core_app.services import evaluar_y_ejecutar_backups_programados
        forzar_nivel = request.data.get('forzar_nivel')
        resultado = evaluar_y_ejecutar_backups_programados(forzar_nivel=forzar_nivel)
        return Response({
            "mensaje": "Ciclo de respaldos evaluado exitosamente.",
            "resultados": resultado
        }, status=status.HTTP_200_OK)


