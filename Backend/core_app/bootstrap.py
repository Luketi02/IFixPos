"""
Servicio de Inicialización Automática (Bootstrap Idempotente) de IFixPos.

Garantiza que, al inicializar el sistema por primera vez (tras ejecutar `migrate`
o en el primer arranque del servidor), la base de datos cuente automáticamente con
TODOS los datos maestros indispensables para operar de inmediato:
  1. Roles de usuario base (ADMIN, TECNICO, CLIENTE).
  2. Cuentas técnicas internas (Consumidor Final, Cliente sin cuenta) y un
     Administrador inicial (solo si aún no existe ningún ADMIN en el sistema).
  3. Medios de pago operativos con su plantilla de flujo:
     - Transferencia (TRANSFERENCIA)
     - Efectivo (EFECTIVO)
     - Mercado Pago QR (MERCADOPAGO)
     - Tarjeta (TARJETA)
  4. Catálogo completo de ConfiguracionSistema (CATALOGO_CONFIGURACIONES_SISTEMA).
  5. Catálogo geográfico base (Argentina y jurisdicciones) si no hay países.
  6. Taxonomías mínimas operativas (Tipos de Dispositivo, Marcas, Categorías de
     Reparación y Categorías de Producto) si sus tablas se encuentran vacías.

Todas las operaciones son 100% idempotentes: nunca duplican registros ni
sobrescriben datos personalizados por el administrador.
"""
from __future__ import annotations

import logging
import os
import sys
import threading
from datetime import date
from decimal import Decimal
from typing import Dict, Any

from django.contrib.auth.hashers import make_password
from django.db import connection, transaction
from django.utils import timezone

logger = logging.getLogger(__name__)

_BOOTSTRAP_LOCK = threading.Lock()
_SISTEMA_INICIALIZADO_EN_PROCESO = False


# ==============================================================================
# CATÁLOGO DE DATOS MAESTROS INICIALES
# ==============================================================================

ROLES_INICIALES = (
    ('ADMIN', 'Administrador', 'Gestión integral, configuración y auditoría del sistema.'),
    ('TECNICO', 'Técnico', 'Diagnósticos, reparaciones, recepción y gestión de caja.'),
    ('CLIENTE', 'Cliente', 'Acceso a la tienda virtual, compras y seguimiento de dispositivos.'),
)

MEDIOS_PAGO_INICIALES = (
    {
        'nombre': 'Transferencia',
        'codigo': 'TRANSFERENCIA',
        'tipo_flujo': 'TRANSFERENCIA',
        'recargo': Decimal('0.00'),
        'instrucciones': (
            'Realizá la transferencia al CBU o Alias oficial del comercio e informá '
            'el número de operación o comprobante.'
        ),
    },
    {
        'nombre': 'Efectivo',
        'codigo': 'EFECTIVO',
        'tipo_flujo': 'EFECTIVO',
        'recargo': Decimal('0.00'),
        'instrucciones': (
            'Aboná en efectivo directamente en la caja del local presentando tu código de seguridad.'
        ),
    },
    {
        'nombre': 'Mercado Pago QR',
        'codigo': 'MP',
        'tipo_flujo': 'MERCADOPAGO',
        'recargo': Decimal('0.00'),
        'instrucciones': (
            'Escaneá el código QR o utilizá el enlace seguro de Mercado Pago para acreditar tu pago al instante.'
        ),
    },
    {
        'nombre': 'Tarjeta',
        'codigo': 'TARJETA',
        'tipo_flujo': 'TARJETA',
        'recargo': Decimal('0.00'),
        'instrucciones': (
            'Aboná con tarjeta de débito o crédito en línea o mediante nuestra terminal POS en el local.'
        ),
    },
)

TIPOS_DISPOSITIVO_INICIALES = (
    'Smartphone',
    'Tablet',
    'Notebook',
    'Consola',
    'Smartwatch',
)

MARCAS_INICIALES = (
    'Apple',
    'Samsung',
    'Motorola',
    'Xiaomi',
    'LG',
    'Huawei',
    'Genérica',
)

CATEGORIAS_REPARACION_INICIALES = (
    'Cambio de Pantalla / Módulo',
    'Cambio de Batería',
    'Pin de Carga',
    'Placa Madre / Microelectrónica',
    'Software y Sistema',
    'Mantenimiento General',
)

CATEGORIAS_PRODUCTO_INICIALES = (
    ('Repuestos y Módulos', 'Pantallas, módulos OLED/AMOLED, flex y repuestos técnicos.'),
    ('Baterías y Alimentación', 'Baterías internas originales y reforzadas para dispositivos.'),
    ('Cargadores y Cables', 'Fuentes de carga rápida, cables USB-C y Lightning.'),
    ('Accesorios y Protección', 'Fundas antigolpe, vidrios templados y accesorios de uso diario.'),
    ('Insumos de Taller', 'Consumibles técnicos y herramientas para microelectrónica.'),
)

PROVINCIAS_CIUDADES_ARGENTINA_BASE = {
    'Ciudad Autónoma de Buenos Aires': ['CABA', 'Palermo', 'Belgrano', 'Caballito', 'Recoleta'],
    'Buenos Aires': ['La Plata', 'Mar del Plata', 'Bahía Blanca', 'Quilmes', 'San Isidro'],
    'Córdoba': ['Córdoba Capital', 'Villa Carlos Paz', 'Río Cuarto'],
    'Santa Fe': ['Santa Fe Capital', 'Rosario', 'Rafaela'],
    'Mendoza': ['Mendoza Capital', 'San Rafael', 'Godoy Cruz'],
    'Misiones': ['Posadas', 'Puerto Iguazú', 'Oberá'],
    'Corrientes': ['Corrientes Capital', 'Goya'],
    'Chaco': ['Resistencia', 'Presidencia Roque Sáenz Peña'],
    'Entre Ríos': ['Paraná', 'Concordia'],
    'Salta': ['Salta Capital', 'Tartagal'],
    'Tucumán': ['San Miguel de Tucumán', 'Yerba Buena'],
    'Neuquén': ['Neuquén Capital', 'San Martín de los Andes'],
    'Río Negro': ['Viedma', 'San Carlos de Bariloche', 'Cipolletti'],
}


def es_entorno_pruebas() -> bool:
    """Detecta si el proceso actual corresponde a una ejecución automatizada de tests."""
    argv_str = " ".join(sys.argv).lower()
    return (
        'test' in sys.argv
        or 'pytest' in argv_str
        or os.environ.get('IFIXPOS_SKIP_AUTO_BOOTSTRAP', '').lower() in ('1', 'true', 'yes')
    )


def _tablas_requeridas_disponibles() -> bool:
    """Comprueba que las tablas base ya hayan sido creadas por las migraciones."""
    try:
        tablas = set(connection.introspection.table_names())
    except Exception:
        return False

    requeridas = {
        'rol_usuario',
        'usuario',
        'perfil_usuario',
        'preferencias_usuario',
        'medio_pago',
        'configuracion_sistema',
        'pais',
        'provincia',
        'ciudad',
        'tipo_dispositivo',
        'marca',
        'categoria_reparacion',
        'categoria_producto',
        'log_sistema',
    }
    return requeridas.issubset(tablas)


@transaction.atomic
def inicializar_datos_base_sistema(*, registrar_log: bool = True) -> Dict[str, Any]:
    """
    Inicializa de forma transaccional e idempotente todos los datos esenciales
    para el funcionamiento correcto de IFixPos desde el primer arranque.
    Retorna un diccionario con el conteo de registros creados por categoría.
    """
    from users_app.models import RolUsuario, Usuario, PerfilUsuario, PreferenciasUsuario
    from sales_app.models import MedioPago
    from geo_app.models import Pais, Provincia, Ciudad
    from catalog_app.models import TipoDispositivo, Marca, CategoriaProducto
    from workshop_app.models import CategoriaReparacion
    from core_app.models import LogSistema
    from core_app.constantes import EMAIL_CONSUMIDOR_FINAL
    from core_app.services import asegurar_configuraciones_predeterminadas

    resumen: Dict[str, Any] = {
        'roles_creados': 0,
        'usuarios_creados': 0,
        'medios_pago_creados': 0,
        'configuraciones_creadas': 0,
        'geografia_creada': 0,
        'taxonomias_creadas': 0,
        'medios_pago_nombres': [],
    }

    # --------------------------------------------------------------------------
    # 1. Roles de usuario base
    # --------------------------------------------------------------------------
    roles_map = {}
    for codigo, nombre_rol, descripcion in ROLES_INICIALES:
        rol = (
            RolUsuario.objects.filter(codigo__iexact=codigo).first()
            or RolUsuario.objects.filter(nombre_rol__iexact=nombre_rol).first()
        )
        if not rol:
            rol = RolUsuario.objects.create(
                codigo=codigo,
                nombre_rol=nombre_rol,
                descripcion=descripcion,
            )
            resumen['roles_creados'] += 1
        elif not rol.codigo:
            rol.codigo = codigo
            rol.save(update_fields=['codigo'])
        roles_map[codigo] = rol

    rol_admin = roles_map['ADMIN']
    rol_cliente = roles_map['CLIENTE']

    # --------------------------------------------------------------------------
    # 2. Cuentas técnicas internas y Administrador inicial (si no existe ninguno)
    # --------------------------------------------------------------------------
    hoy = date.today()

    # 2.1 Consumidor Final (ventas presenciales anónimas CU-67)
    consumidor, creado_cf = Usuario.objects.get_or_create(
        email=EMAIL_CONSUMIDOR_FINAL,
        defaults={
            'contrasena': 'hash_invalido_consumidor_final',
            'fecha_registro': hoy,
            'id_rol': rol_cliente,
            'is_active': True,
        }
    )
    if creado_cf:
        resumen['usuarios_creados'] += 1
    PerfilUsuario.objects.get_or_create(
        id_usuario=consumidor,
        defaults={'nombre': 'Consumidor', 'apellido': 'Final', 'dni': '00000000'}
    )
    PreferenciasUsuario.objects.get_or_create(
        id_usuario=consumidor,
        defaults={'noti_c': False, 'noti_w': False, 'modo_oscuro': True}
    )

    # 2.2 Cliente sin cuenta (compras virtuales de invitados sin registro)
    invitado, creado_inv = Usuario.objects.get_or_create(
        email='S/N',
        defaults={
            'contrasena': 'S/N',
            'fecha_registro': hoy,
            'id_rol': rol_cliente,
            'is_active': True,
        }
    )
    if creado_inv:
        resumen['usuarios_creados'] += 1
    PerfilUsuario.objects.get_or_create(
        id_usuario=invitado,
        defaults={
            'nombre': 'Cliente sin cuenta',
            'apellido': 'S/N',
            'dni': 'S/N',
            'telefono': 'S/N',
        }
    )
    PreferenciasUsuario.objects.get_or_create(
        id_usuario=invitado,
        defaults={'noti_c': False, 'noti_w': False, 'modo_oscuro': True}
    )

    # 2.3 Administrador inicial (solo si no existe ningún usuario con rol ADMIN)
    existe_algun_admin = Usuario.objects.filter(id_rol__codigo__iexact='ADMIN').exists()
    if not existe_algun_admin:
        import secrets
        admin_email = os.environ.get('IFIXPOS_INIT_ADMIN_EMAIL', 'admin@ifixpos.com').strip().lower()
        admin_password = (os.environ.get('IFIXPOS_INIT_ADMIN_PASSWORD') or '').strip()
        generada_aleatoria = False
        if not admin_password:
            admin_password = secrets.token_urlsafe(16)
            generada_aleatoria = True
        admin_user, creado_admin = Usuario.objects.get_or_create(
            email=admin_email,
            defaults={
                'contrasena': make_password(admin_password),
                'fecha_registro': hoy,
                'id_rol': rol_admin,
                'is_active': True,
            }
        )
        if creado_admin:
            resumen['usuarios_creados'] += 1
            if generada_aleatoria:
                logger.warning(
                    "[Bootstrap] Se creó el administrador inicial '%s' con una contraseña aleatoria única. "
                    "Defina IFIXPOS_INIT_ADMIN_PASSWORD en el entorno o restablézcala desde recuperación.",
                    admin_email
                )
        PerfilUsuario.objects.get_or_create(
            id_usuario=admin_user,
            defaults={
                'nombre': 'Administrador',
                'apellido': 'IFixPos',
                'dni': '00000001',
                'telefono': 'S/N',
            }
        )
        PreferenciasUsuario.objects.get_or_create(
            id_usuario=admin_user,
            defaults={'noti_c': True, 'noti_w': False, 'modo_oscuro': True}
        )

    # --------------------------------------------------------------------------
    # 3. Medios de Pago base: Transferencia, Efectivo, Mercado Pago QR, Tarjeta
    # --------------------------------------------------------------------------
    for mp_def in MEDIOS_PAGO_INICIALES:
        existe_flujo = (
            MedioPago.objects.filter(nombre_medio_pago__iexact=mp_def['nombre']).exists()
            or MedioPago.objects.filter(tipo_flujo__iexact=mp_def['tipo_flujo']).exists()
            or MedioPago.objects.filter(codigo__iexact=mp_def['codigo']).exists()
        )
        if not existe_flujo:
            MedioPago.objects.create(
                nombre_medio_pago=mp_def['nombre'],
                codigo=mp_def['codigo'],
                tipo_flujo=mp_def['tipo_flujo'],
                instrucciones=mp_def['instrucciones'],
                recargo=mp_def['recargo'],
                estado=True,
            )
            resumen['medios_pago_creados'] += 1
            resumen['medios_pago_nombres'].append(mp_def['nombre'])

    # --------------------------------------------------------------------------
    # 4. Catálogo completo de ConfiguracionSistema (CU-42)
    # --------------------------------------------------------------------------
    resumen['configuraciones_creadas'] = asegurar_configuraciones_predeterminadas()

    # --------------------------------------------------------------------------
    # 5. Catálogo geográfico base (solo si no existe ningún país registrado)
    # --------------------------------------------------------------------------
    if not Pais.objects.exists():
        pais_ar = Pais.objects.create(nombre_pais='Argentina', cobertura_habilitada=True)
        resumen['geografia_creada'] += 1
        for nombre_prov, ciudades in PROVINCIAS_CIUDADES_ARGENTINA_BASE.items():
            prov = Provincia.objects.create(
                nombre_provincia=nombre_prov,
                id_pais=pais_ar,
                cobertura_habilitada=True,
            )
            resumen['geografia_creada'] += 1
            for nombre_ciudad in ciudades:
                Ciudad.objects.create(
                    nombre_ciudad=nombre_ciudad,
                    id_provincia=prov,
                    cobertura_habilitada=True,
                )
                resumen['geografia_creada'] += 1

    # --------------------------------------------------------------------------
    # 6. Taxonomías operativas mínimas (solo si cada tabla está vacía)
    # --------------------------------------------------------------------------
    if not TipoDispositivo.objects.exists():
        TipoDispositivo.objects.bulk_create([
            TipoDispositivo(nombre=nom, estado_activo=True)
            for nom in TIPOS_DISPOSITIVO_INICIALES
        ])
        resumen['taxonomias_creadas'] += len(TIPOS_DISPOSITIVO_INICIALES)

    if not Marca.objects.exists():
        Marca.objects.bulk_create([
            Marca(nombre=nom, estado_activo=True)
            for nom in MARCAS_INICIALES
        ])
        resumen['taxonomias_creadas'] += len(MARCAS_INICIALES)

    if not CategoriaReparacion.objects.exists():
        CategoriaReparacion.objects.bulk_create([
            CategoriaReparacion(nombre=nom, estado_activo=True)
            for nom in CATEGORIAS_REPARACION_INICIALES
        ])
        resumen['taxonomias_creadas'] += len(CATEGORIAS_REPARACION_INICIALES)

    if not CategoriaProducto.objects.exists():
        CategoriaProducto.objects.bulk_create([
            CategoriaProducto(nombre=nom, descripcion=desc, estado=True)
            for nom, desc in CATEGORIAS_PRODUCTO_INICIALES
        ])
        resumen['taxonomias_creadas'] += len(CATEGORIAS_PRODUCTO_INICIALES)

    # --------------------------------------------------------------------------
    # 7. Auditoría de inicialización (solo si se creó al menos un elemento)
    # --------------------------------------------------------------------------
    total_creados = (
        resumen['roles_creados']
        + resumen['usuarios_creados']
        + resumen['medios_pago_creados']
        + resumen['configuraciones_creadas']
        + resumen['geografia_creada']
        + resumen['taxonomias_creadas']
    )
    resumen['total_creados'] = total_creados

    if registrar_log and total_creados > 0:
        try:
            LogSistema.objects.create(
                fecha_hora=timezone.now(),
                accion="Inicialización Automática del Sistema",
                detalle=(
                    f"Bootstrap automático completado: {resumen['roles_creados']} roles, "
                    f"{resumen['usuarios_creados']} cuentas base, "
                    f"{resumen['medios_pago_creados']} medios de pago "
                    f"({', '.join(resumen['medios_pago_nombres']) or 'sin cambios'}), "
                    f"{resumen['configuraciones_creadas']} configuraciones, "
                    f"{resumen['geografia_creada']} registros geográficos, "
                    f"{resumen['taxonomias_creadas']} taxonomías base."
                )[:1000],
                tipo="SISTEMA",
                modulo_origen="core_app",
                tabla_afectada="sistema",
                id_registro_afectado=None,
                id_usuario=None,
            )
        except Exception as exc_log:
            logger.warning("[Bootstrap] No se pudo registrar log de inicialización: %s", exc_log)

    return resumen


def asegurar_sistema_inicializado_en_arranque() -> None:
    """
    Ejecuta `inicializar_datos_base_sistema` una sola vez por proceso de servidor
    (thread-safe, omitido durante tests y cuando las tablas aún no existen).
    """
    global _SISTEMA_INICIALIZADO_EN_PROCESO
    if _SISTEMA_INICIALIZADO_EN_PROCESO or es_entorno_pruebas():
        return

    with _BOOTSTRAP_LOCK:
        if _SISTEMA_INICIALIZADO_EN_PROCESO:
            return
        try:
            if not _tablas_requeridas_disponibles():
                return
            resumen = inicializar_datos_base_sistema(registrar_log=True)
            _SISTEMA_INICIALIZADO_EN_PROCESO = True
            if resumen.get('total_creados', 0) > 0:
                logger.info(
                    "[Bootstrap IFixPos] Datos iniciales verificados y cargados automáticamente: %s",
                    resumen
                )
        except Exception as exc:
            logger.warning("[Bootstrap IFixPos] Advertencia durante inicialización automática: %s", exc)
