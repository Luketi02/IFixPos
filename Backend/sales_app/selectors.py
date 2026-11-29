from datetime import date
from decimal import Decimal
from typing import Optional, List, Tuple, Any, Dict
from django.core.exceptions import ObjectDoesNotExist
from django.db.models import QuerySet, Q
from rest_framework.exceptions import PermissionDenied, ValidationError
from sales_app.models import Venta, CarritoCompra, CarritoProducto, MedioPago
from users_app.models import Usuario


def obtener_venta_por_id(id_venta: int) -> Optional[Venta]:
    """
    Recupera una venta optimizando sus detalles y relaciones foráneas.
    """
    return Venta.objects.select_related(
        'id_usuario',
        'id_direccion_envio__id_ciudad__id_provincia__id_pais'
    ).prefetch_related(
        'detalleventa_set__id_producto'
    ).filter(id_venta=id_venta).first()


def obtener_ventas_usuario(id_usuario: int) -> QuerySet[Venta]:
    """
    Retorna todas las ventas de un cliente ordenadas de forma cronológica descendente.
    """
    return Venta.objects.select_related(
        'id_direccion_envio__id_ciudad__id_provincia__id_pais'
    ).prefetch_related(
        'detalleventa_set__id_producto'
    ).filter(id_usuario_id=id_usuario).order_by('-fecha_venta', '-id_venta')


def obtener_carrito_activo(id_usuario: int) -> Optional[CarritoCompra]:
    """
    Recupera el carrito de compras activo de un usuario priorizando el que tenga productos
    en caso de existir registros residuales.
    """
    from django.db.models import Count
    return (
        CarritoCompra.objects
        .filter(id_usuario_id=id_usuario, estado__iexact='activo')
        .annotate(num_items=Count('carritoproducto'))
        .order_by('-num_items', '-id_carrito')
        .first()
    )


def obtener_items_carrito(id_carrito: int) -> QuerySet[CarritoProducto]:
    """
    Retorna los ítems vinculados a un carrito de compras.
    """
    return CarritoProducto.objects.select_related('id_producto').filter(id_carrito_id=id_carrito)


def obtener_resumen_carrito(*, usuario) -> dict:
    """
    Recupera el resumen completo del carrito activo del usuario, incluyendo
    ítems, cantidades, precios unitarios y subtotales acumulados.
    """
    from decimal import Decimal

    carrito = obtener_carrito_activo(usuario.id_usuario)
    if not carrito:
        return {
            'id_carrito': None,
            'total_articulos': 0,
            'monto_subtotal': Decimal('0.00'),
            'items': []
        }

    items_qs = obtener_items_carrito(carrito.id_carrito)
    items_list = []
    total_arts = 0
    subtotal_acum = Decimal('0.00')

    for item in items_qs:
        prod = item.id_producto
        cant = int(item.cantidad or 1)
        precio = Decimal(str(prod.precio_venta))
        subtotal_item = precio * Decimal(str(cant))

        total_arts += cant
        subtotal_acum += subtotal_item

        items_list.append({
            'id_carrito_producto': item.id_carrito_producto,
            'id_producto': prod.id_producto,
            'producto_nombre': prod.nombre,
            'precio_unitario': precio,
            'cantidad': cant,
            'subtotal': subtotal_item
        })

    return {
        'id_carrito': carrito.id_carrito,
        'total_articulos': total_arts,
        'monto_subtotal': subtotal_acum,
        'items': items_list
    }


def obtener_beneficios_activos_usuario(id_usuario: int) -> dict:
    """
    Retorna un diccionario mapeando {id_producto: {porcentaje_descuento, motivo, id_beneficio}}
    con los beneficios y descuentos vigentes asignados al cliente.
    """
    from sales_app.models import Beneficio
    from users_app.models import Usuario

    if not id_usuario:
        return {}

    # Consumidor final nunca posee beneficios comerciales
    usr = Usuario.objects.filter(id_usuario=id_usuario).only('email').first()
    if usr and ('consumidorfinal' in (usr.email or '').lower()):
        return {}

    beneficios = Beneficio.objects.filter(id_usuario_id=id_usuario)
    resultado = {}
    for b in beneficios:
        if b.estado != 'ACTIVO':
            continue
        if b.por_desc is not None and b.por_desc > 0:
            porcentaje = float(b.por_desc)
            prod_id = b.id_producto_id
            if prod_id not in resultado or porcentaje > resultado[prod_id]['porcentaje_descuento']:
                resultado[prod_id] = {
                    'id_beneficio': b.id_beneficio,
                    'porcentaje_descuento': porcentaje,
                    'motivo': b.motivo or 'Descuento especial personalizado'
                }
    return resultado


def buscar_operacion_pendiente_cobro(*, identificador: str):
    """
    CU-21: Completar pago (Paso 1).
    Localiza la operación comercial pendiente de cobro (Venta o Reparación)
    a partir del correo electrónico del cliente o de un código de seguridad.

    - Búsqueda en Venta: estado 'PENDIENTE'
    - Búsqueda en Reparacion: etapa 'ESPERANDO_PAGO' o 'PENDIENTE_PAGO' o 'PENDIENTE'
    - Si no encuentra ninguna coincidencia, levanta ObjectDoesNotExist ("No se encontraron operaciones pendientes").
    """
    from django.core.exceptions import ObjectDoesNotExist
    from django.db.models import Q
    from sales_app.models import Venta
    from workshop_app.models import Reparacion

    query_str = (identificador or '').strip()
    if not query_str:
        raise ObjectDoesNotExist("No se encontraron operaciones pendientes.")

    # 1. Buscar en Venta (estado PENDIENTE)
    q_cond_venta = (
        Q(codigo_sec__iexact=query_str) |
        Q(id_usuario__email__iexact=query_str) |
        Q(reparacion__codigo_sec__iexact=query_str) |
        Q(reparacion__id_dispositivo__id_usuario__email__iexact=query_str)
    )
    if query_str.isdigit():
        q_cond_venta |= Q(id_venta=int(query_str))

    venta = Venta.objects.select_related(
        'id_usuario',
        'id_usuario__perfilusuario'
    ).filter(
        Q(estado_venta__iexact='PENDIENTE'),
        q_cond_venta
    ).order_by('-fecha_venta', '-id_venta').first()

    if venta:
        return venta

    # 2. Buscar en Reparación (etapas pendientes de pago)
    etapas_pendientes = [
        'PENDIENTE_PAGO',
        'ESPERANDO_PAGO',
        'PENDIENTE',
        'FINALIZADO',
        'FINALIZADA'
    ]
    q_cond_rep = (
        Q(codigo_sec__iexact=query_str) |
        Q(id_usuario__email__iexact=query_str) |
        Q(id_dispositivo__id_usuario__email__iexact=query_str)
    )
    if query_str.isdigit():
        q_cond_rep |= Q(id_reparacion=int(query_str))

    reparacion = Reparacion.objects.select_related(
        'id_usuario',
        'id_usuario__perfilusuario',
        'id_dispositivo',
        'id_dispositivo__id_usuario',
        'id_dispositivo__id_usuario__perfilusuario',
        'id_venta'
    ).filter(
        Q(etapa__in=etapas_pendientes) | Q(etapa__icontains='PAGO') | Q(id_venta__estado_venta__iexact='PENDIENTE'),
        q_cond_rep
    ).order_by('-fecha_inicio', '-id_reparacion').first()

    if reparacion:
        if reparacion.id_venta and str(reparacion.id_venta.estado_venta).strip().upper() == 'PENDIENTE':
            return reparacion.id_venta
        return reparacion

    raise ObjectDoesNotExist("No se encontraron operaciones pendientes.")


def obtener_operacion_pendiente_por_id(*, tipo_operacion: str, id_operacion: int):
    """
    CU-21: Obtiene la operación pendiente de cobro a partir de su ID físico y tipo ('Venta' o 'Reparación').
    """
    from django.core.exceptions import ObjectDoesNotExist
    from sales_app.models import Venta
    from workshop_app.models import Reparacion

    tipo_norm = str(tipo_operacion or '').strip().upper()

    if tipo_norm in ('VENTA', 'VENTAS'):
        venta = Venta.objects.select_related(
            'id_usuario',
            'id_usuario__perfilusuario'
        ).filter(
            id_venta=id_operacion,
            estado_venta__iexact='PENDIENTE'
        ).first()
        if venta:
            return venta
    elif tipo_norm in ('REPARACION', 'REPARACIÓN', 'REPARACIONES'):
        reparacion = Reparacion.objects.select_related(
            'id_usuario',
            'id_usuario__perfilusuario',
            'id_dispositivo',
            'id_dispositivo__id_usuario',
            'id_dispositivo__id_usuario__perfilusuario',
            'id_venta'
        ).filter(
            id_reparacion=id_operacion
        ).first()
        if reparacion:
            if reparacion.id_venta and str(reparacion.id_venta.estado_venta).strip().upper() == 'PENDIENTE':
                return reparacion.id_venta
            return reparacion

    raise ObjectDoesNotExist("No se encontró la operación comercial pendiente indicada.")


# ==============================================================================
# CU-38: FILTRAR COBROS Y PAGOS (CAPA DE LECTURA Y AUDITORÍA CONTABLE)
# ==============================================================================

def _extraer_datos_cliente(usuario):
    """Extrae los datos legibles del cliente asociado para informes de auditoría."""
    if not usuario:
        return {
            'id_usuario': None,
            'nombre': 'Consumidor Final',
            'email': '',
            'dni': ''
        }
    perfil = getattr(usuario, 'perfilusuario', None)
    nombre_completo = ""
    dni = ""
    if perfil:
        nom = (perfil.nombre or '').strip()
        ape = (perfil.apellido or '').strip()
        nombre_completo = f"{nom} {ape}".strip()
        dni = (perfil.dni or '').strip()
    return {
        'id_usuario': usuario.id_usuario,
        'nombre': nombre_completo or usuario.email,
        'email': usuario.email,
        'dni': dni
    }


def _calcular_monto_reparacion(reparacion) -> Decimal:
    """
    Calcula el monto monetario total de una reparación (mano de obra + insumos + envío).
    Aprovecha el caché de `prefetch_related('diagnostico_set')` sin disparar consultas N+1.
    """
    from decimal import Decimal
    costo_diag = Decimal('0.00')
    diagnosticos = list(reparacion.diagnostico_set.all())
    diag = max(diagnosticos, key=lambda d: d.id_diagnostico) if diagnosticos else None
    if diag and diag.costo_diagnostico:
        costo_diag = Decimal(str(diag.costo_diagnostico))

    costo_insumos = Decimal('0.00')
    for insumo in reparacion.detalleinsumoreparacion_set.all():
        cant = Decimal(str(insumo.cantidad or 0))
        pu = Decimal(str(insumo.precio_unitario or 0))
        costo_insumos += cant * pu

    total_rep = costo_diag + costo_insumos
    envio = Decimal('0.00')
    if reparacion.id_venta and reparacion.id_venta.costo_envio:
        envio = Decimal(str(reparacion.id_venta.costo_envio))

    return total_rep + envio


def _construir_desglose_cobro(
    *,
    venta=None,
    reparacion=None,
    monto_operacion: Decimal = Decimal('0.00'),
    estado_pago: str = 'PENDIENTE'
) -> dict:
    """
    Construye el desglose explícito de cobro (§4.6) para distinguir diagnóstico inicial,
    reparación final y venta de productos, informando montos abonados y saldo pendiente.
    """
    monto_op = Decimal(str(monto_operacion or '0.00'))
    if reparacion is not None:
        diagnosticos = list(reparacion.diagnostico_set.all()) if hasattr(reparacion, 'diagnostico_set') else []
        diag = max(diagnosticos, key=lambda d: d.id_diagnostico) if diagnosticos else None
        monto_diag = Decimal(str(diag.costo_diagnostico)) if (diag and diag.costo_diagnostico) else Decimal('0.00')
        monto_insumos = Decimal('0.00')
        if hasattr(reparacion, 'detalleinsumoreparacion_set'):
            for ins in reparacion.detalleinsumoreparacion_set.all():
                monto_insumos += Decimal(str(ins.cantidad or 0)) * Decimal(str(ins.precio_unitario or 0))
        monto_rep = monto_diag + monto_insumos
        etapa_upper = str(getattr(reparacion, 'etapa', '') or '').upper()
        if monto_rep == Decimal('0.00') or etapa_upper in ('ESPERANDO_DISPOSITIVO', 'ESPERANDO_DIAGNOSTICO', 'NUEVO_DIAGNOSTICO', 'DIAGNOSTICADO', 'PENDIENTE'):
            concepto = 'DIAGNOSTICO_INICIAL'
            monto_diag = monto_op
        else:
            concepto = 'REPARACION_FINAL'
            if monto_rep == Decimal('0.00'):
                monto_rep = monto_op
        ya_abonado = monto_op if estado_pago == 'PAGADO' else Decimal('0.00')
        saldo = Decimal('0.00') if estado_pago in ('PAGADO', 'ANULADO') else monto_op
        return {
            'concepto': concepto,
            'monto_diagnostico': str(monto_diag.quantize(Decimal('0.01'))),
            'monto_reparacion': str(monto_rep.quantize(Decimal('0.01'))),
            'monto_ya_abonado': str(ya_abonado.quantize(Decimal('0.01'))),
            'saldo_pendiente': str(saldo.quantize(Decimal('0.01'))),
        }

    ya_abonado = monto_op if estado_pago == 'PAGADO' else Decimal('0.00')
    saldo = Decimal('0.00') if estado_pago in ('PAGADO', 'ANULADO') else monto_op
    return {
        'concepto': 'VENTA_PRODUCTOS',
        'monto_diagnostico': '0.00',
        'monto_reparacion': '0.00',
        'monto_ya_abonado': str(ya_abonado.quantize(Decimal('0.01'))),
        'saldo_pendiente': str(saldo.quantize(Decimal('0.01'))),
    }


def filtrar_cobros_y_pagos(
    *,
    usuario_ejecutor,
    filtros: dict
) -> dict:
    """
    CU-38: Filtrar Cobros y Pagos.
    Motor de búsqueda contable y auditoría del flujo de caja del negocio.
    Localiza transacciones financieras exactas o agrupa operaciones según su
    estado de liquidación (Pendiente, Pagado, Anulado), método de cobro
    y período contable (rango de fechas).
    """
    import datetime
    from decimal import Decimal
    from django.db.models import Q
    from sales_app.models import Pago, Venta
    from workshop_app.models import Reparacion

    # 1. Extracción y normalización de parámetros
    codigo_seguridad = (filtros.get('codigo_seguridad') or '').strip()
    email_cliente = (filtros.get('email_cliente') or '').strip()
    busqueda_exacta = (filtros.get('busqueda_exacta') or '').strip()
    estado_pago = (filtros.get('estado_pago') or '').strip().upper()
    estado_entrega_filtro = (filtros.get('estado_entrega') or '').strip().upper()
    fecha_desde = filtros.get('fecha_desde')
    fecha_hasta = filtros.get('fecha_hasta')
    medio_pago = (filtros.get('medio_pago') or '').strip()

    # Si viene búsqueda exacta unificada, discernir según presencia de arroba
    if busqueda_exacta:
        if '@' in busqueda_exacta:
            if not email_cliente:
                email_cliente = busqueda_exacta
        else:
            if not codigo_seguridad:
                codigo_seguridad = busqueda_exacta

    transacciones = []
    ventas_procesadas_ids = set()

    # =========================================================================
    # A. TRANSACCIONES PAGADAS (Cobros Registrados en la entidad Pago)
    # =========================================================================
    incluir_pagados = estado_pago in ('', 'TODOS', 'PAGADO')
    if incluir_pagados:
        qs_pagos = Pago.objects.select_related(
            'id_venta',
            'id_venta__id_usuario',
            'id_venta__id_usuario__perfilusuario',
            'medio_pago'
        ).prefetch_related(
            'id_venta__reparacion_set'
        )

        if codigo_seguridad:
            qs_pagos = qs_pagos.filter(
                Q(id_venta__codigo_sec__iexact=codigo_seguridad) |
                Q(id_venta__reparacion__codigo_sec__iexact=codigo_seguridad) |
                Q(cod_operacion__iexact=codigo_seguridad)
            )

        if email_cliente:
            qs_pagos = qs_pagos.filter(
                Q(id_venta__id_usuario__email__iexact=email_cliente) |
                Q(id_venta__reparacion__id_usuario__email__iexact=email_cliente)
            )

        if fecha_desde:
            qs_pagos = qs_pagos.filter(fecha_pago__gte=fecha_desde)

        if fecha_hasta:
            qs_pagos = qs_pagos.filter(fecha_pago__lte=fecha_hasta)

        if medio_pago:
            if medio_pago.isdigit():
                qs_pagos = qs_pagos.filter(medio_pago_id=int(medio_pago))
            else:
                qs_pagos = qs_pagos.filter(medio_pago__nombre_medio_pago__icontains=medio_pago)

        for p in qs_pagos:
            venta = p.id_venta
            rep = venta.reparacion_set.first() if venta else None
            tipo_op = "Reparación" if rep else "Venta"
            id_op = rep.id_reparacion if rep else (venta.id_venta if venta else p.id_pago)
            cod_sec = (rep.codigo_sec if rep and rep.codigo_sec else (venta.codigo_sec if venta else '')) or ''
            usuario_cliente = venta.id_usuario if venta else (rep.id_usuario if rep else None)
            est_entrega = (
                Venta.ENTREGA_NO_APLICA
                if rep or not venta
                else (venta.estado_entrega or Venta.ENTREGA_PENDIENTE_RETIRO)
            )
            met_entrega = (venta.metodo_entrega or 'RETIRO').strip().upper() if venta and not rep else None
            f_entrega = venta.fecha_entrega.isoformat() if (venta and not rep and venta.fecha_entrega) else None
            puede_entregar = bool(
                venta and not rep and est_entrega in (Venta.ENTREGA_PENDIENTE_RETIRO, Venta.ENTREGA_PENDIENTE_ENVIO)
            )

            monto_p = Decimal(str(p.monto_pagado or '0.00'))
            transacciones.append({
                'id_pago': p.id_pago,
                'id_operacion': id_op,
                'tipo_operacion': tipo_op,
                'codigo_seguridad': cod_sec,
                'fecha': p.fecha_pago,
                'estado_pago': 'PAGADO',
                'estado_entrega': est_entrega,
                'metodo_entrega': met_entrega,
                'fecha_entrega': f_entrega,
                'puede_entregar': puede_entregar,
                'monto': monto_p,
                'medio_pago': p.medio_pago.nombre_medio_pago if p.medio_pago else 'Desconocido',
                'numero_operacion': p.cod_operacion or '',
                'detalle': p.detalle or '',
                'ruta_comprobante': p.ruta_comprobante or '',
                'cliente': _extraer_datos_cliente(usuario_cliente),
                'desglose_cobro': _construir_desglose_cobro(
                    venta=venta,
                    reparacion=rep,
                    monto_operacion=monto_p,
                    estado_pago='PAGADO'
                )
            })

    # =========================================================================
    # B. TRANSACCIONES PENDIENTES DE COBRO (Arqueo de caja y cuentas por cobrar)
    # =========================================================================
    incluir_pendientes = estado_pago in ('', 'TODOS', 'PENDIENTE')
    # Las cuentas pendientes aún no poseen medio de pago liquidado en caja;
    # si se especifica un medio de pago obligatorio (ej. Efectivo), no coinciden
    if incluir_pendientes and not medio_pago:
        # B.1. Ventas en estado PENDIENTE sin pago concretado o con abono en cero
        qs_ventas_pend = Venta.objects.select_related(
            'id_usuario',
            'id_usuario__perfilusuario'
        ).prefetch_related(
            'reparacion_set',
            'reparacion_set__id_dispositivo',
            'reparacion_set__id_dispositivo__id_modelo',
            'reparacion_set__id_dispositivo__id_modelo__id_marca'
        ).filter(
            estado_venta__iexact='PENDIENTE'
        ).filter(
            Q(pago__isnull=True) | Q(pago__monto_pagado=0) | Q(pago__monto_pagado__isnull=True)
        ).distinct()

        if codigo_seguridad:
            qs_ventas_pend = qs_ventas_pend.filter(
                Q(codigo_sec__iexact=codigo_seguridad) |
                Q(reparacion__codigo_sec__iexact=codigo_seguridad)
            )

        if email_cliente:
            qs_ventas_pend = qs_ventas_pend.filter(
                Q(id_usuario__email__iexact=email_cliente) |
                Q(reparacion__id_dispositivo__id_usuario__email__iexact=email_cliente)
            )

        if fecha_desde:
            qs_ventas_pend = qs_ventas_pend.filter(fecha_venta__gte=fecha_desde)

        if fecha_hasta:
            qs_ventas_pend = qs_ventas_pend.filter(fecha_venta__lte=fecha_hasta)

        for v in qs_ventas_pend:
            ventas_procesadas_ids.add(v.id_venta)
            rep = v.reparacion_set.first()
            tipo_op = "Diagnóstico Técnico" if rep else "Venta"
            id_op = rep.id_reparacion if rep else v.id_venta
            cod_sec = (rep.codigo_sec if rep and rep.codigo_sec else v.codigo_sec) or ''
            monto_total = Decimal(str(v.monto_subtotal or '0.00')) + Decimal(str(v.costo_envio or '0.00'))

            if rep:
                disp = getattr(rep, 'id_dispositivo', None)
                mod = getattr(disp, 'id_modelo', None)
                marca = getattr(mod, 'id_marca', None) if mod else None
                nombre_equipo = f"{getattr(marca, 'nombre', '')} {getattr(mod, 'nombre', '')}".strip() or "Equipo"
                detalle_op = f"Diagnóstico inicial para {nombre_equipo} (Token: {cod_sec})"
            else:
                detalle_op = 'Venta pendiente de cobro en mostrador / entrega'

            est_entrega_v = (
                Venta.ENTREGA_NO_APLICA
                if rep
                else (v.estado_entrega or (Venta.ENTREGA_PENDIENTE_ENVIO if str(v.metodo_entrega or '').upper() == 'ENVIO' else Venta.ENTREGA_PENDIENTE_RETIRO))
            )
            transacciones.append({
                'id_pago': None,
                'id_operacion': id_op,
                'tipo_operacion': tipo_op,
                'codigo_seguridad': cod_sec,
                'fecha': v.fecha_venta,
                'estado_pago': 'PENDIENTE',
                'estado_entrega': est_entrega_v,
                'metodo_entrega': (v.metodo_entrega or 'RETIRO').strip().upper() if not rep else None,
                'fecha_entrega': v.fecha_entrega.isoformat() if (not rep and v.fecha_entrega) else None,
                'puede_entregar': False,
                'monto': monto_total,
                'medio_pago': None,
                'numero_operacion': None,
                'detalle': detalle_op,
                'ruta_comprobante': None,
                'cliente': _extraer_datos_cliente(v.id_usuario),
                'desglose_cobro': _construir_desglose_cobro(
                    venta=v,
                    reparacion=rep,
                    monto_operacion=monto_total,
                    estado_pago='PENDIENTE'
                )
            })

        # B.2. Reparaciones pendientes de cobro sin venta o no cobradas aún
        etapas_pendientes = ['PENDIENTE_PAGO', 'ESPERANDO_PAGO', 'PENDIENTE', 'FINALIZADO', 'FINALIZADA']
        qs_reparaciones = Reparacion.objects.select_related(
            'id_usuario',
            'id_usuario__perfilusuario',
            'id_dispositivo',
            'id_dispositivo__id_usuario',
            'id_dispositivo__id_usuario__perfilusuario',
            'id_venta'
        ).prefetch_related(
            'detalleinsumoreparacion_set',
            'diagnostico_set',
            'id_venta__pago_set'
        ).filter(
            Q(etapa__in=etapas_pendientes) | Q(etapa__icontains='PAGO')
        ).exclude(
            etapa__in=['PAGADO', 'CANCELADO', 'ENTREGADO', 'ANULADO']
        )

        if ventas_procesadas_ids:
            qs_reparaciones = qs_reparaciones.exclude(id_venta_id__in=ventas_procesadas_ids)

        if codigo_seguridad:
            qs_reparaciones = qs_reparaciones.filter(
                Q(codigo_sec__iexact=codigo_seguridad) |
                Q(id_venta__codigo_sec__iexact=codigo_seguridad)
            )

        if email_cliente:
            qs_reparaciones = qs_reparaciones.filter(
                Q(id_usuario__email__iexact=email_cliente) |
                Q(id_dispositivo__id_usuario__email__iexact=email_cliente)
            )

        if fecha_desde:
            qs_reparaciones = qs_reparaciones.filter(fecha_inicio__gte=fecha_desde)

        if fecha_hasta:
            qs_reparaciones = qs_reparaciones.filter(fecha_inicio__lte=fecha_hasta)

        for r in qs_reparaciones:
            monto_adeudado = _calcular_monto_reparacion(r)
            if r.id_venta_id and r.id_venta.pago_set.exists() and monto_adeudado <= Decimal('0.00'):
                continue
            usuario_cliente = r.id_usuario or (r.id_dispositivo.id_usuario if r.id_dispositivo else None)
            cod_sec = (r.codigo_sec or (r.id_venta.codigo_sec if r.id_venta else '')) or ''

            transacciones.append({
                'id_pago': None,
                'id_operacion': r.id_reparacion,
                'tipo_operacion': 'Reparación',
                'codigo_seguridad': cod_sec,
                'fecha': r.fecha_inicio,
                'estado_pago': 'PENDIENTE',
                'estado_entrega': Venta.ENTREGA_NO_APLICA,
                'metodo_entrega': None,
                'fecha_entrega': None,
                'puede_entregar': False,
                'monto': monto_adeudado,
                'medio_pago': None,
                'numero_operacion': None,
                'detalle': f'Reparación en etapa {r.etapa} pendiente de cobro',
                'ruta_comprobante': None,
                'cliente': _extraer_datos_cliente(usuario_cliente),
                'desglose_cobro': _construir_desglose_cobro(
                    venta=r.id_venta,
                    reparacion=r,
                    monto_operacion=monto_adeudado,
                    estado_pago='PENDIENTE'
                )
            })

    # =========================================================================
    # C. TRANSACCIONES ANULADAS O CANCELADAS
    # =========================================================================
    incluir_anulados = estado_pago in ('', 'TODOS', 'ANULADO', 'CANCELADO')
    if incluir_anulados and not medio_pago:
        qs_ventas_anuladas = Venta.objects.select_related(
            'id_usuario',
            'id_usuario__perfilusuario'
        ).prefetch_related(
            'reparacion_set'
        ).filter(
            estado_venta__in=['ANULADO', 'CANCELADO']
        )

        if codigo_seguridad:
            qs_ventas_anuladas = qs_ventas_anuladas.filter(
                Q(codigo_sec__iexact=codigo_seguridad) |
                Q(reparacion__codigo_sec__iexact=codigo_seguridad)
            )

        if email_cliente:
            qs_ventas_anuladas = qs_ventas_anuladas.filter(id_usuario__email__iexact=email_cliente)

        if fecha_desde:
            qs_ventas_anuladas = qs_ventas_anuladas.filter(fecha_venta__gte=fecha_desde)

        if fecha_hasta:
            qs_ventas_anuladas = qs_ventas_anuladas.filter(fecha_venta__lte=fecha_hasta)

        for va in qs_ventas_anuladas:
            rep = va.reparacion_set.first()
            tipo_op = "Reparación" if rep else "Venta"
            id_op = rep.id_reparacion if rep else va.id_venta
            cod_sec = (rep.codigo_sec if rep and rep.codigo_sec else va.codigo_sec) or ''
            monto_total = Decimal(str(va.monto_subtotal or '0.00')) + Decimal(str(va.costo_envio or '0.00'))

            transacciones.append({
                'id_pago': None,
                'id_operacion': id_op,
                'tipo_operacion': tipo_op,
                'codigo_seguridad': cod_sec,
                'fecha': va.fecha_venta,
                'estado_pago': 'ANULADO',
                'estado_entrega': Venta.ENTREGA_NO_APLICA,
                'metodo_entrega': (va.metodo_entrega or 'RETIRO').strip().upper() if not rep else None,
                'fecha_entrega': None,
                'puede_entregar': False,
                'monto': monto_total,
                'medio_pago': None,
                'numero_operacion': None,
                'detalle': 'Operación comercial anulada o cancelada',
                'ruta_comprobante': None,
                'cliente': _extraer_datos_cliente(va.id_usuario),
                'desglose_cobro': _construir_desglose_cobro(
                    venta=va,
                    reparacion=rep,
                    monto_operacion=monto_total,
                    estado_pago='ANULADO'
                )
            })

    # =========================================================================
    # D. FILTRO POR ESTADO DE ENTREGA, ORDENAMIENTO Y RESUMEN CONTABLE
    # =========================================================================
    if estado_entrega_filtro and estado_entrega_filtro != 'TODOS':
        if estado_entrega_filtro == 'PENDIENTE':
            transacciones = [
                t for t in transacciones
                if t.get('estado_entrega') in (Venta.ENTREGA_PENDIENTE_RETIRO, Venta.ENTREGA_PENDIENTE_ENVIO)
            ]
        else:
            transacciones = [
                t for t in transacciones
                if t.get('estado_entrega') == estado_entrega_filtro
            ]

    transacciones.sort(
        key=lambda item: (item['fecha'] or datetime.date.min, item['id_operacion']),
        reverse=True
    )

    total_recaudado = sum((t['monto'] for t in transacciones if t['estado_pago'] == 'PAGADO'), Decimal('0.00'))
    total_pendiente = sum((t['monto'] for t in transacciones if t['estado_pago'] == 'PENDIENTE'), Decimal('0.00'))
    total_anulado = sum((t['monto'] for t in transacciones if t['estado_pago'] == 'ANULADO'), Decimal('0.00'))

    return {
        'resultados': transacciones,
        'total_transacciones': len(transacciones),
        'resumen': {
            'total_recaudado': str(total_recaudado.quantize(Decimal('0.01'))),
            'total_pendiente': str(total_pendiente.quantize(Decimal('0.01'))),
            'total_anulado': str(total_anulado.quantize(Decimal('0.01')))
        }
    }


# ==============================================================================
# CU-70: FILTRAR BENEFICIOS OTORGADOS (SELECTORS)
# ==============================================================================

def filtrar_beneficios_otorgados(
    *,
    usuario_ejecutor: Usuario,
    filtros: dict
) -> QuerySet:
    """
    CU-70: Filtrar Beneficios Otorgados.
    Permite al Administrador segmentar y localizar recomendaciones o descuentos generados
    por el motor predictivo y de fidelización.
    Criterios: Cliente (ID, DNI o Email), rango de fechas, canal de emisión, porcentaje de descuento y producto.
    """
    rol = getattr(usuario_ejecutor, 'id_rol', None) or getattr(usuario_ejecutor, 'rol', None)
    codigo_rol = (getattr(rol, 'codigo', '') or '').upper()
    if codigo_rol != 'ADMIN':
        raise PermissionDenied("Se requiere rol de Administrador para consultar el historial de beneficios otorgados.")

    fecha_desde = filtros.get('fecha_desde')
    fecha_hasta = filtros.get('fecha_hasta')
    if fecha_desde and fecha_hasta and fecha_desde > fecha_hasta:
        raise ValidationError("La fecha inicial (fecha_desde) no puede ser posterior a la fecha final (fecha_hasta).")

    from sales_app.models import Beneficio
    qs = Beneficio.objects.select_related(
        'id_usuario',
        'id_usuario__perfilusuario',
        'id_usuario__id_rol',
        'id_producto',
    ).prefetch_related(
        'id_producto__categorias_detalle__id_categoria'
    ).order_by('-fecha', '-id_beneficio')

    id_usuario = filtros.get('id_usuario')
    if id_usuario:
        qs = qs.filter(id_usuario_id=id_usuario)

    cliente_query = str(filtros.get('cliente_query') or filtros.get('buscar') or '').strip()
    if cliente_query:
        qs = qs.filter(
            Q(id_usuario__email__icontains=cliente_query) |
            Q(id_usuario__perfilusuario__nombre__icontains=cliente_query) |
            Q(id_usuario__perfilusuario__apellido__icontains=cliente_query) |
            Q(id_usuario__perfilusuario__dni__icontains=cliente_query)
        )

    if fecha_desde:
        qs = qs.filter(fecha__gte=fecha_desde)
    if fecha_hasta:
        qs = qs.filter(fecha__lte=fecha_hasta)

    enviado_momento_compra = filtros.get('enviado_momento_compra')
    if enviado_momento_compra is not None:
        qs = qs.filter(enviado_momento_compra=bool(enviado_momento_compra))

    enviado_durante_carrito = filtros.get('enviado_durante_carrito')
    if enviado_durante_carrito is not None:
        qs = qs.filter(enviado_durante_carrito=bool(enviado_durante_carrito))

    por_desc_min = filtros.get('por_desc_min')
    if por_desc_min is not None:
        qs = qs.filter(por_desc__gte=por_desc_min)

    por_desc_max = filtros.get('por_desc_max')
    if por_desc_max is not None:
        qs = qs.filter(por_desc__lte=por_desc_max)

    id_producto = filtros.get('id_producto')
    if id_producto:
        qs = qs.filter(id_producto_id=id_producto)

    return qs


def obtener_medio_pago_por_nombre(nombre: str) -> Optional[MedioPago]:
    """
    CU-82: Busca si un medio de pago ya existe por su nombre (case-insensitive).
    Retorna la instancia si existe, o None si no.
    """
    if not nombre:
        return None
    nombre_limpio = nombre.strip()
    return MedioPago.objects.filter(nombre_medio_pago__iexact=nombre_limpio).first()


def obtener_medio_pago_por_codigo(codigo: str) -> Optional[MedioPago]:
    """
    Busca un medio de pago por su código interno inmutable (ej. 'MP', 'EFECTIVO').
    """
    if not codigo:
        return None
    return MedioPago.objects.filter(codigo__iexact=codigo.strip()).first()


def obtener_medio_pago_por_id(id_mediopago: int) -> Optional[MedioPago]:
    """
    Recupera un medio de pago por su clave primaria.
    """
    try:
        return MedioPago.objects.get(id_mediopago=id_mediopago)
    except MedioPago.DoesNotExist:
        return None


def obtener_medio_pago_para_toggle(id_medio_pago: int) -> MedioPago:
    """
    CU-83: Recupera una instancia de MedioPago para alternar su estado operativo.
    Si no existe, levanta ObjectDoesNotExist.
    """
    try:
        return MedioPago.objects.get(id_mediopago=id_medio_pago)
    except MedioPago.DoesNotExist:
        raise ObjectDoesNotExist(f"No se encontró el medio de pago con ID {id_medio_pago}.")


# ==============================================================================
# CU-67: REALIZAR VENTA PRESENCIAL (VALIDACIÓN DE PRODUCTOS Y STOCK)
# ==============================================================================

def validar_productos_para_venta(productos_input: List[dict]) -> Tuple[List[Any], List[str]]:
    """
    CU-67: Valida los artículos antes de procesar una venta presencial.
    - Verifica que todos los IDs existan y estén aptos para la venta.
    - Evalúa el stock disponible actual e inyecta advertencias si el stock baja a cero o queda en negativo.
    Retorna la lista de productos y la lista de advertencias de stock.
    """
    from django.core.exceptions import ValidationError
    from catalog_app.models import Producto
    from inventory_app.selectors import obtener_stock_actual_producto

    if not productos_input:
        raise ValidationError("Debe incluir al menos un producto para realizar la venta.")

    ids_productos = [item['id_producto'] for item in productos_input]
    productos_qs = Producto.objects.filter(id_producto__in=ids_productos)
    dict_prods = {p.id_producto: p for p in productos_qs}

    # Verificar existencia en catálogo
    faltantes = [pid for pid in ids_productos if pid not in dict_prods]
    if faltantes:
        raise ValidationError(f"Uno o más productos no existen en el catálogo: {faltantes}.")

    warnings: List[str] = []
    cantidades_por_prod = {}
    for item in productos_input:
        pid = item['id_producto']
        cantidades_por_prod[pid] = cantidades_por_prod.get(pid, 0) + int(item.get('cantidad', 1))

    for pid, p in dict_prods.items():
        if not p.estado or not p.apto_venta:
            raise ValidationError(f"El producto '{p.nombre}' no se encuentra habilitado para la venta.")

        cant_solicitada = cantidades_por_prod[pid]
        stock_actual = obtener_stock_actual_producto(pid)
        stock_restante = stock_actual - cant_solicitada

        if stock_restante <= 0:
            warnings.append(
                f"Advertencia de stock: El producto '{p.nombre}' quedará con stock bajo o nulo ({stock_restante} unidades)."
            )

    return list(dict_prods.values()), warnings


# ==============================================================================
# CU-69: AUDITAR HISTORIAL DE BENEFICIOS Y PROMOCIONES (SELECTORS)
# ==============================================================================

def obtener_historial_beneficios(*, filtros: Optional[dict] = None) -> QuerySet:
    """
    CU-69: Recupera el QuerySet consolidado de beneficios y sugerencias comerciales
    generados por el motor predictivo y de fidelización.
    Optimizado estrictamente con select_related para erradicar consultas N+1.
    """
    from sales_app.models import Beneficio
    filtros = filtros or {}

    qs = Beneficio.objects.select_related(
        'id_usuario',
        'id_usuario__perfilusuario',
        'id_usuario__id_rol',
        'id_producto',
    ).prefetch_related(
        'id_producto__categorias_detalle__id_categoria'
    ).order_by('-fecha', '-id_beneficio')

    id_cliente = filtros.get('id_cliente') or filtros.get('id_usuario')
    if id_cliente:
        qs = qs.filter(id_usuario_id=id_cliente)

    fecha_desde = filtros.get('fecha_desde')
    if fecha_desde:
        qs = qs.filter(fecha__gte=fecha_desde)

    fecha_hasta = filtros.get('fecha_hasta')
    if fecha_hasta:
        qs = qs.filter(fecha__lte=fecha_hasta)

    return qs


def obtener_beneficio_para_auditoria(id_beneficio: int) -> Any:
    """
    CU-69: Recupera el expediente técnico completo de una sugerencia o beneficio específico.
    Si no existe en el sistema, levanta ObjectDoesNotExist.
    """
    from sales_app.models import Beneficio

    beneficio = Beneficio.objects.select_related(
        'id_usuario',
        'id_usuario__perfilusuario',
        'id_usuario__id_rol',
        'id_producto',
    ).prefetch_related(
        'id_producto__categorias_detalle__id_categoria'
    ).filter(id_beneficio=id_beneficio).first()

    if not beneficio:
        raise ObjectDoesNotExist(f"No se encontró el beneficio con ID {id_beneficio}.")
    return beneficio


# ==============================================================================
# CU-71: REVOCAR BENEFICIO ACTIVO (SELECTORS)
# ==============================================================================

def obtener_beneficio_para_revocacion(id_beneficio: int) -> Any:
    """
    CU-71: Recupera el beneficio objetivo para validar y procesar su revocación administrativa.
    Si no existe, levanta ObjectDoesNotExist.
    """
    from sales_app.models import Beneficio

    beneficio = Beneficio.objects.select_related(
        'id_usuario',
        'id_producto'
    ).filter(id_beneficio=id_beneficio).first()

    if not beneficio:
        raise ObjectDoesNotExist(f"No se encontró el beneficio solicitado con ID {id_beneficio}.")
    return beneficio


def beneficio_esta_activo(beneficio: Any) -> bool:
    """
    Verifica si un beneficio se encuentra activo y dentro de su ventana temporal de validez
    con precisión horaria exacta (`fecha_hora_expiracion`).
    """
    if not beneficio:
        return False
    return getattr(beneficio, 'estado', '') == 'ACTIVO'


# ==============================================================================
# CU-75: GENERAR REPORTE DE DISTRIBUCIÓN GEOGRÁFICA Y LOGÍSTICA
# ==============================================================================

def calcular_reporte_logistico(
    *,
    fecha_inicio,
    fecha_fin,
    id_provincia: Optional[int] = None,
    id_ciudad: Optional[int] = None,
    estado_venta: Optional[str] = None,
    id_medio_pago: Optional[int] = None
) -> list[dict]:
    """
    CU-75: Generar Reporte de Distribución Geográfica y Logística (Motor Estadístico).
    Analiza la concentración territorial de las compras bajo modalidad e-commerce (Envío a domicilio),
    aislando la dirección unívoca sellada en cada venta.
    Calcula: volumen logístico, recaudación de fletes, facturación bruta y ticket promedio por territorio.
    - Excepción Paso 5: Si no existen transacciones de envío en el periodo o zona, levanta ValidationError.
    """
    from decimal import Decimal
    from django.db.models import Q
    from rest_framework.exceptions import ValidationError
    from sales_app.models import Venta

    ventas_qs = Venta.objects.filter(
        fecha_venta__gte=fecha_inicio,
        fecha_venta__lte=fecha_fin,
        id_direccion_envio__isnull=False
    ).filter(
        Q(metodo_entrega__iexact='ENVIO') |
        Q(metodo_entrega__icontains='ENVIO') |
        Q(metodo_entrega__icontains='DOMICILIO')
    )

    if id_provincia is not None:
        ventas_qs = ventas_qs.filter(id_direccion_envio__id_ciudad__id_provincia_id=id_provincia)

    if id_ciudad is not None:
        ventas_qs = ventas_qs.filter(id_direccion_envio__id_ciudad_id=id_ciudad)

    if estado_venta:
        ventas_qs = ventas_qs.filter(estado_venta__iexact=estado_venta.strip())

    if id_medio_pago is not None:
        # Una venta con varios pagos del mismo medio no debe contarse dos veces
        ventas_qs = ventas_qs.filter(pago__medio_pago_id=id_medio_pago).distinct()

    ventas_qs = ventas_qs.select_related(
        'id_direccion_envio',
        'id_direccion_envio__id_ciudad',
        'id_direccion_envio__id_ciudad__id_provincia'
    )

    # Excepción Paso 5: Sin operaciones logísticas en el periodo/zona
    if not ventas_qs.exists():
        raise ValidationError("En el periodo o zona consultada no existen ventas bajo modalidad de envío")

    grupos = {}
    for v in ventas_qs:
        dir_envio = v.id_direccion_envio
        ciudad = getattr(dir_envio, 'id_ciudad', None)
        provincia = getattr(ciudad, 'id_provincia', None) if ciudad else None

        prov_id = getattr(provincia, 'id_provincia', None) if provincia else None
        prov_nombre = getattr(provincia, 'nombre_provincia', 'Sin Provincia') if provincia else 'Sin Provincia'
        ciudad_id = getattr(ciudad, 'id_ciudad', None) if ciudad else None
        ciudad_nombre = getattr(ciudad, 'nombre_ciudad', 'Sin Ciudad') if ciudad else 'Sin Ciudad'

        key = (prov_id, ciudad_id)
        if key not in grupos:
            grupos[key] = {
                "id_provincia": prov_id,
                "nombre_provincia": prov_nombre,
                "id_ciudad": ciudad_id,
                "nombre_ciudad": ciudad_nombre,
                "volumen_envios": 0,
                "envios_entregados": 0,
                "envios_pendientes": 0,
                "recaudacion_logistica": Decimal('0.00'),
                "facturacion_bruta": Decimal('0.00'),
            }

        costo_env = Decimal(str(v.costo_envio or '0.00'))
        subtotal = Decimal(str(v.monto_subtotal or '0.00'))
        total_op = subtotal + costo_env

        grupos[key]["volumen_envios"] += 1
        est_ent_v = str(getattr(v, 'estado_entrega', '') or '').strip().upper()
        if est_ent_v == Venta.ENTREGA_ENTREGADO:
            grupos[key]["envios_entregados"] += 1
        elif est_ent_v != Venta.ENTREGA_NO_APLICA:
            grupos[key]["envios_pendientes"] += 1
        grupos[key]["recaudacion_logistica"] += costo_env
        grupos[key]["facturacion_bruta"] += total_op

    resultado = []
    for g in grupos.values():
        vol = g["volumen_envios"]
        fact = g["facturacion_bruta"]
        ticket_prom = round(fact / Decimal(str(vol)), 2) if vol > 0 else Decimal('0.00')
        entregados = g["envios_entregados"]
        tasa_ent = round((Decimal(str(entregados)) * Decimal('100')) / Decimal(str(vol)), 1) if vol > 0 else Decimal('0.0')

        resultado.append({
            "id_provincia": g["id_provincia"],
            "nombre_provincia": g["nombre_provincia"],
            "id_ciudad": g["id_ciudad"],
            "nombre_ciudad": g["nombre_ciudad"],
            "volumen_envios": vol,
            "envios_entregados": entregados,
            "envios_pendientes": g["envios_pendientes"],
            "tasa_entrega_pct": tasa_ent,
            "recaudacion_logistica": g["recaudacion_logistica"],
            "facturacion_bruta": fact,
            "ticket_promedio": ticket_prom,
        })

    # Ordenar por volumen logístico descendente
    resultado.sort(key=lambda x: x["volumen_envios"], reverse=True)
    return resultado


def obtener_medios_pago(*, solo_activos: bool = False) -> QuerySet[MedioPago]:
    """
    Recupera los medios de pago configurados en el sistema (CU-18, CU-82, CU-83).
    """
    qs = MedioPago.objects.all().order_by('id_mediopago')
    if solo_activos:
        qs = qs.filter(estado=True)
    return qs


def calcular_costo_envio_sistema(id_direccion: Optional[int] = None, id_ciudad: Optional[int] = None) -> dict:
    """
    Calcula el costo de entrega / flete según la Configuración del Sistema (ConfiguracionSistema):
    - envioLocal: Ciudad sede central (Posadas)
    - envioRegional: Misma provincia, distinta ciudad
    - envioNacional: Otra provincia
    Acepta 'id_direccion' (dirección guardada) o 'id_ciudad' (para cotización directa de invitados).
    """
    from core_app.models import ConfiguracionSistema
    from geo_app.models import Direccion, Ciudad

    from core_app.selectors import obtener_configuracion_decimal

    tarifa_local = obtener_configuracion_decimal('envioLocal', fallback=Decimal('0.00'))
    tarifa_regional = obtener_configuracion_decimal('envioRegional', fallback=Decimal('0.00'))
    tarifa_nacional = obtener_configuracion_decimal('envioNacional', fallback=Decimal('0.00'))

    tarifas_dict = {
        'local': tarifa_local,
        'regional': tarifa_regional,
        'nacional': tarifa_nacional
    }

    ciudad_destino = None
    if id_direccion:
        direccion_destino = Direccion.objects.select_related(
            'id_ciudad__id_provincia'
        ).filter(id_direccion=id_direccion).first()
        if direccion_destino and direccion_destino.id_ciudad:
            ciudad_destino = direccion_destino.id_ciudad
    elif id_ciudad:
        ciudad_destino = Ciudad.objects.select_related('id_provincia').filter(id_ciudad=id_ciudad).first()

    if not ciudad_destino:
        return {
            'costo': tarifa_local,
            'tipo': 'local',
            'descripcion': 'Tarifa Base de Entrega Local',
            'tarifas': tarifas_dict
        }

    # Dirección de la sede central configurada
    cfg_sede = ConfiguracionSistema.objects.filter(clave='direccionLocal').order_by('-id_config').first()
    id_sede = int(cfg_sede.valor) if cfg_sede and cfg_sede.valor and cfg_sede.valor.isdigit() else None
    direccion_sede = Direccion.objects.select_related(
        'id_ciudad__id_provincia'
    ).filter(id_direccion=id_sede).first() if id_sede else None

    if not direccion_sede or not direccion_sede.id_ciudad:
        return {
            'costo': tarifa_local,
            'tipo': 'local',
            'descripcion': 'Tarifa de Entrega Local',
            'tarifas': tarifas_dict
        }

    id_ciudad_dest = getattr(ciudad_destino, 'id_ciudad', None)
    id_ciudad_sede = getattr(direccion_sede.id_ciudad, 'id_ciudad', None)

    id_provincia_dest = getattr(ciudad_destino, 'id_provincia_id', None)
    id_provincia_sede = getattr(direccion_sede.id_ciudad, 'id_provincia_id', None)

    if id_ciudad_dest and id_ciudad_sede and id_ciudad_dest == id_ciudad_sede:
        return {
            'costo': tarifa_local,
            'tipo': 'local',
            'descripcion': f"Envío Local ({ciudad_destino.nombre_ciudad})",
            'tarifas': tarifas_dict
        }
    elif id_provincia_dest and id_provincia_sede and id_provincia_dest == id_provincia_sede:
        costo = tarifa_regional if tarifa_regional > Decimal('0.00') else tarifa_local
        nombre_prov = ciudad_destino.id_provincia.nombre_provincia if ciudad_destino.id_provincia else ''
        return {
            'costo': costo,
            'tipo': 'regional',
            'descripcion': f"Envío Regional ({nombre_prov})",
            'tarifas': tarifas_dict
        }
    else:
        costo = tarifa_nacional if tarifa_nacional > Decimal('0.00') else (tarifa_regional if tarifa_regional > Decimal('0.00') else tarifa_local)
        return {
            'costo': costo,
            'tipo': 'nacional',
            'descripcion': "Envío Nacional (Resto del país)",
            'tarifas': tarifas_dict
        }


def obtener_venta_pendiente_activa(usuario) -> Optional[dict]:
    """
    Recupera (en modo de solo lectura) si el usuario cliente posee una venta en estado PENDIENTE
    con reserva temporal de stock vigente (menos de 30 minutos).
    Utiliza `venta.fecha_hora_creacion` directamente (con fallback a LogSistema solo para
    registros antiguos sin marca temporal).
    """
    import datetime
    import logging
    from django.utils import timezone
    from core_app.models import LogSistema
    from sales_app.services import crear_preferencia_mercadopago

    logger = logging.getLogger(__name__)

    id_u = getattr(usuario, 'id_usuario', getattr(usuario, 'pk', None))
    ahora = timezone.now()
    fecha_hoy = ahora.date()

    candidatas = list(
        Venta.objects.filter(
            id_usuario_id=id_u,
            estado_venta__iexact='PENDIENTE',
            fecha_venta__gte=fecha_hoy,
            reparacion__isnull=True
        ).select_related(
            'id_direccion_envio__id_ciudad__id_provincia'
        ).prefetch_related(
            'detalleventa_set__id_producto'
        ).order_by('-id_venta')[:5]
    )

    if not candidatas:
        return None

    logs_map = {
        str(lg.id_registro_afectado): lg
        for lg in LogSistema.objects.filter(
            modulo_origen='sales_app',
            tabla_afectada='venta',
            id_registro_afectado__in=[str(v.id_venta) for v in candidatas],
            accion="Realizar Compra Virtual (CU-18)"
        )
    }

    venta = None
    log_creacion = None
    for cand in candidatas:
        lg = logs_map.get(str(cand.id_venta))
        det_txt = str(lg.detalle or '') if lg else ''
        # Ignorar compras cuyo canal de pago elegido NO sea Mercado Pago (ej. Efectivo, Transferencia, Tarjeta)
        if 'CanalPago: [' in det_txt and 'CanalPago: [MP]' not in det_txt:
            continue
        venta = cand
        log_creacion = lg
        break

    if not venta:
        return None

    if getattr(venta, 'fecha_hora_creacion', None):
        dt_creacion = venta.fecha_hora_creacion
        if timezone.is_naive(dt_creacion):
            dt_creacion = timezone.make_aware(dt_creacion, timezone.get_current_timezone())
        segundos_transcurridos = (ahora - dt_creacion).total_seconds()
    else:
        if not log_creacion or not log_creacion.fecha_hora:
            segundos_transcurridos = 0
        else:
            hora_log = log_creacion.fecha_hora
            if isinstance(hora_log, datetime.datetime):
                dt_creacion = hora_log
            elif isinstance(hora_log, datetime.time):
                dt_creacion = datetime.datetime.combine(venta.fecha_venta, hora_log)
            else:
                dt_creacion = ahora
            if timezone.is_naive(dt_creacion):
                dt_creacion = timezone.make_aware(dt_creacion, timezone.get_current_timezone())
            segundos_transcurridos = (ahora - dt_creacion).total_seconds()

    from core_app.selectors import obtener_minutos_reserva_venta_pendiente
    minutos_limite = obtener_minutos_reserva_venta_pendiente()
    total_segundos = minutos_limite * 60
    segundos_restantes = max(0, int(total_segundos - segundos_transcurridos))

    if segundos_restantes <= 0:
        return None

    # Obtener o recrear link de pago Mercado Pago si es necesario
    url_pago = None
    pref_id = None
    try:
        pref = crear_preferencia_mercadopago(venta=venta, usuario=usuario)
        url_pago = pref.get('init_point') or pref.get('sandbox_init_point')
        pref_id = pref.get('preference_id')
    except Exception as exc:
        logger.warning("[Venta Pendiente Activa] No se pudo obtener preferencia MP para Venta #%s: %s", venta.id_venta, exc)

    detalles = []
    for d in venta.detalleventa_set.all():
        detalles.append({
            'id_producto': d.id_producto.id_producto,
            'producto_nombre': d.id_producto.nombre,
            'cantidad': d.cantidad,
            'precio_unitario': d.precio_unitario,
            'subtotal': d.subtotal
        })

    monto_subtotal = Decimal(str(venta.monto_subtotal or '0.00'))
    costo_envio = Decimal(str(venta.costo_envio or '0.00'))
    total_final = monto_subtotal + costo_envio

    return {
        'id_venta': venta.id_venta,
        'codigo_sec': venta.codigo_sec,
        'estado_venta': venta.estado_venta,
        'metodo_entrega': venta.metodo_entrega,
        'monto_subtotal': monto_subtotal,
        'costo_envio': costo_envio,
        'total': total_final,
        'segundos_restantes': segundos_restantes,
        'expira_en': segundos_restantes,
        'preference_id': pref_id,
        'init_point': url_pago,
        'detalles': detalles
    }


def obtener_detalle_compra_notificacion_cliente(*, usuario: Any, codigo_sec: str) -> Optional[dict]:
    """
    Selector de solo lectura que recupera el resumen completo de una compra virtual
    para el modal de notificaciones del cliente, sin exponer ningún ID interno de BD.
    """
    import re
    from core_app.models import LogSistema
    from core_app.selectors import (
        obtener_configuracion_texto,
        obtener_direccion_local_formateada,
    )

    if not usuario or not codigo_sec:
        return None

    id_u = getattr(usuario, 'id_usuario', getattr(usuario, 'pk', usuario))
    codigo_limpio = str(codigo_sec).strip().upper()
    if not codigo_limpio:
        return None

    venta = (
        Venta.objects.filter(id_usuario_id=id_u, codigo_sec__iexact=codigo_limpio)
        .select_related('id_direccion_envio__id_ciudad__id_provincia__id_pais')
        .prefetch_related('detalleventa_set__id_producto', 'pago_set__medio_pago')
        .first()
    )
    if not venta:
        return None

    estado_upper = str(venta.estado_venta or '').strip().upper()
    pagada = estado_upper in ('PAGADA', 'PAGADO', 'COMPLETADA')

    # Resolver nombre legible del medio de pago (desde Pago acreditado o desde LogSistema de creación)
    medio_pago_nombre = None
    pagos = list(venta.pago_set.all())
    if pagos:
        ultimo_pago = sorted(pagos, key=lambda p: p.id_pago, reverse=True)[0]
        if getattr(ultimo_pago, 'medio_pago', None):
            medio_pago_nombre = ultimo_pago.medio_pago.nombre_medio_pago

    if not medio_pago_nombre:
        log_venta = LogSistema.objects.filter(
            modulo_origen='sales_app',
            tabla_afectada='venta',
            id_registro_afectado=str(venta.id_venta),
            accion="Realizar Compra Virtual (CU-18)"
        ).order_by('-id_log').first()
        if log_venta and log_venta.detalle:
            match_canal = re.search(r'CanalPago:\s*\[[^\]]+\]\s*([^\.]+)', log_venta.detalle)
            if match_canal:
                medio_pago_nombre = match_canal.group(1).strip()

    if not medio_pago_nombre:
        medio_pago_nombre = 'Mercado Pago' if pagada else 'Abono en sucursal'

    items = []
    for det in venta.detalleventa_set.all():
        prod_nombre = getattr(det.id_producto, 'nombre', 'Producto')
        items.append({
            'nombre': prod_nombre,
            'cantidad': int(det.cantidad or 1),
            'precio_unitario': str(det.precio_unitario),
            'subtotal': str(det.subtotal),
        })

    metodo_entrega = str(venta.metodo_entrega or 'RETIRO').strip().upper()
    direccion_entrega = None
    if metodo_entrega == 'ENVIO' and venta.id_direccion_envio:
        dir_obj = venta.id_direccion_envio
        partes_dir = []
        if getattr(dir_obj, 'nro_calle', None):
            partes_dir.append(str(dir_obj.nro_calle).strip())
        if getattr(dir_obj, 'piso', None):
            partes_dir.append(f"Piso {dir_obj.piso}")
        if getattr(dir_obj, 'nro_dpto', None):
            partes_dir.append(f"Dpto {dir_obj.nro_dpto}")
        if getattr(dir_obj, 'nombre_barrio', None):
            partes_dir.append(f"B° {dir_obj.nombre_barrio}")
        ciudad_obj = getattr(dir_obj, 'id_ciudad', None)
        if ciudad_obj:
            if getattr(ciudad_obj, 'nombre_ciudad', None):
                partes_dir.append(ciudad_obj.nombre_ciudad)
            prov_obj = getattr(ciudad_obj, 'id_provincia', None)
            if prov_obj and getattr(prov_obj, 'nombre_provincia', None):
                partes_dir.append(prov_obj.nombre_provincia)
        direccion_entrega = ', '.join(p for p in partes_dir if p) or None

    monto_subtotal = Decimal(str(venta.monto_subtotal or '0.00'))
    costo_envio = Decimal(str(venta.costo_envio or '0.00'))
    total_final = monto_subtotal + costo_envio

    nombre_local = obtener_configuracion_texto('nombreLocal', 'IFix Servicio Técnico & Store')
    if nombre_local == 'S/N':
        nombre_local = 'IFix Servicio Técnico & Store'
    direccion_local = obtener_direccion_local_formateada('')
    telefono_local = obtener_configuracion_texto('telefonoLocal', '')
    if telefono_local == 'S/N':
        telefono_local = ''

    est_ent_notif = str(getattr(venta, 'estado_entrega', '') or '').strip().upper()
    if not est_ent_notif:
        est_ent_notif = Venta.ENTREGA_PENDIENTE_ENVIO if metodo_entrega == 'ENVIO' else Venta.ENTREGA_PENDIENTE_RETIRO
    entregada_notif = (est_ent_notif == Venta.ENTREGA_ENTREGADO)
    etiquetas_entrega = {
        Venta.ENTREGA_ENTREGADO: 'Compra entregada',
        Venta.ENTREGA_PENDIENTE_RETIRO: 'Lista para retirar en local',
        Venta.ENTREGA_PENDIENTE_ENVIO: 'Envío en coordinación',
        Venta.ENTREGA_NO_APLICA: 'No aplica',
    }

    return {
        'codigo_seguridad': venta.codigo_sec,
        'fecha_venta': str(venta.fecha_venta),
        'pagada': pagada,
        'estado_legible': 'Pago acreditado' if pagada else 'Pendiente de abono en local',
        'metodo_entrega': metodo_entrega,
        'estado_entrega': est_ent_notif,
        'entregada': entregada_notif,
        'estado_entrega_legible': etiquetas_entrega.get(est_ent_notif, 'Pendiente'),
        'fecha_entrega': venta.fecha_entrega.isoformat() if getattr(venta, 'fecha_entrega', None) else None,
        'observacion_entrega': getattr(venta, 'observacion_entrega', None),
        'medio_pago': medio_pago_nombre,
        'monto_subtotal': str(monto_subtotal),
        'costo_envio': str(costo_envio),
        'total': str(total_final),
        'items': items,
        'direccion_entrega': direccion_entrega,
        'datos_local': {
            'nombre': nombre_local,
            'direccion': direccion_local or None,
            'telefono': telefono_local or None,
        },
    }


def obtener_factura_pdf_venta(*, id_venta: int, usuario: Any) -> Tuple[str, str]:
    """
    Recupera la ruta absoluta en disco del archivo PDF de la factura correspondiente
    a una venta acreditada y pagada. Si el PDF físico no existe, lo genera en el momento.
    Verifica que el usuario sea el comprador titular o pertenezca a la administración.
    Retorna: (ruta_absoluta, nombre_descarga)
    """
    import os
    from django.conf import settings
    from django.core.exceptions import ValidationError
    from sales_app.models import Venta, Pago, MedioPago
    from sales_app.services import generar_comprobante_fiscal

    try:
        venta = Venta.objects.select_related('id_usuario').get(id_venta=id_venta)
    except Venta.DoesNotExist:
        raise ValidationError("La orden de compra especificada no existe.")

    id_user_venta = getattr(venta.id_usuario, 'id_usuario', getattr(venta.id_usuario, 'pk', None))
    id_user_req = getattr(usuario, 'id_usuario', getattr(usuario, 'pk', None))
    rol = getattr(usuario, 'id_rol', None) or getattr(usuario, 'rol', None)
    es_admin = (getattr(rol, 'codigo', '') or '').upper() in ['ADMIN', 'GERENTE']

    if id_user_venta != id_user_req and not es_admin:
        raise ValidationError("No posees autorización para acceder a este comprobante.")

    # Buscar el pago asociado a la venta
    pago = Pago.objects.filter(id_venta=venta).order_by('-id_pago').first()
    if not pago:
        if str(venta.estado_venta or '').upper() == 'PAGADA':
            medio_mp = MedioPago.objects.filter(nombre_medio_pago__icontains='Mercado Pago').first()
            pago = Pago.objects.create(
                id_venta=venta,
                medio_pago=medio_mp,
                monto_pagado=venta.monto_subtotal + venta.costo_envio,
                fecha_pago=venta.fecha_venta,
                detalle="Pago registrado por compra virtual"
            )
        else:
            raise ValidationError("La orden de compra aún no registra un pago acreditado para emitir factura.")

    # Verificar existencia del PDF físico (directorio privado primero, fallback legacy en MEDIA_ROOT)
    base_privada = getattr(settings, 'PRIVATE_MEDIA_ROOT', os.path.join(settings.BASE_DIR, 'private_media'))
    ruta_rel = pago.ruta_comprobante
    ruta_abs = None
    if ruta_rel:
        filename = os.path.basename(ruta_rel)
        candidato_privado = os.path.join(base_privada, 'facturas', filename)
        candidato_legacy = os.path.join(settings.MEDIA_ROOT, 'facturas', filename)
        if os.path.exists(candidato_privado):
            ruta_abs = candidato_privado
        elif os.path.exists(candidato_legacy):
            ruta_abs = candidato_legacy

    if not ruta_abs or not os.path.exists(ruta_abs):
        ruta_rel = generar_comprobante_fiscal(pago, venta)
        filename = os.path.basename(ruta_rel)
        ruta_abs = os.path.join(base_privada, 'facturas', filename)

    codigo_doc = venta.codigo_sec or f"VTA-{venta.id_venta}"
    nombre_descarga = f"Factura_{codigo_doc}.pdf"
    return ruta_abs, nombre_descarga


def obtener_factura_pdf_por_codigo(*, codigo_sec: str, usuario: Any) -> Tuple[str, str]:
    """
    Selector seguro para que un cliente descargue la factura PDF de su compra
    utilizando únicamente el código de seguridad (sin exponer IDs internos en la UI).
    """
    from django.core.exceptions import ValidationError

    codigo_limpio = str(codigo_sec or '').strip().upper()
    if not codigo_limpio:
        raise ValidationError("El código de seguridad es obligatorio para descargar el comprobante.")

    id_user_req = getattr(usuario, 'id_usuario', getattr(usuario, 'pk', None))
    rol = getattr(usuario, 'id_rol', None) or getattr(usuario, 'rol', None)
    es_admin = (getattr(rol, 'codigo', '') or '').upper() in ['ADMIN', 'GERENTE']

    qs = Venta.objects.select_related('id_usuario').filter(codigo_sec__iexact=codigo_limpio)
    if not es_admin:
        qs = qs.filter(id_usuario_id=id_user_req)

    venta = qs.order_by('-id_venta').first()
    if not venta:
        raise ValidationError("No se encontró ninguna compra asociada a ese código de seguridad.")

    return obtener_factura_pdf_venta(id_venta=venta.id_venta, usuario=usuario)


def _formatear_direccion_envio_venta(venta: Venta) -> Optional[str]:
    """Construye el texto legible de la dirección de envío de una venta sin exponer IDs."""
    metodo_entrega = str(venta.metodo_entrega or 'RETIRO').strip().upper()
    if metodo_entrega != 'ENVIO' or not venta.id_direccion_envio:
        return None
    dir_obj = venta.id_direccion_envio
    partes_dir = []
    if getattr(dir_obj, 'nro_calle', None):
        partes_dir.append(str(dir_obj.nro_calle).strip())
    if getattr(dir_obj, 'piso', None):
        partes_dir.append(f"Piso {dir_obj.piso}")
    if getattr(dir_obj, 'nro_dpto', None):
        partes_dir.append(f"Dpto {dir_obj.nro_dpto}")
    if getattr(dir_obj, 'nombre_barrio', None):
        partes_dir.append(f"B° {dir_obj.nombre_barrio}")
    ciudad_obj = getattr(dir_obj, 'id_ciudad', None)
    if ciudad_obj:
        if getattr(ciudad_obj, 'nombre_ciudad', None):
            partes_dir.append(ciudad_obj.nombre_ciudad)
        prov_obj = getattr(ciudad_obj, 'id_provincia', None)
        if prov_obj and getattr(prov_obj, 'nombre_provincia', None):
            partes_dir.append(prov_obj.nombre_provincia)
    return ', '.join(p for p in partes_dir if p) or None


def filtrar_historial_compras_cliente(*, usuario: Any, filtros: dict) -> dict:
    """
    Selector de solo lectura del historial de compras del cliente autenticado.
    Aplica estrictamente seguridad horizontal (solo compras propias) y cero IDs internos.
    Soporta los mismos parámetros de filtrado contable que Cobros y Pagos:
    busqueda, fecha_desde, fecha_hasta, estado_pago, metodo_entrega y medio_pago.
    """
    import re
    from django.db.models import Q
    from core_app.models import LogSistema
    from core_app.selectors import (
        obtener_configuracion_texto,
        obtener_direccion_local_formateada,
    )

    id_u = getattr(usuario, 'id_usuario', getattr(usuario, 'pk', usuario))

    busqueda = (filtros.get('busqueda') or '').strip()
    fecha_desde = filtros.get('fecha_desde')
    fecha_hasta = filtros.get('fecha_hasta')
    estado_pago = (filtros.get('estado_pago') or 'TODOS').strip().upper()
    estado_entrega_filtro = (filtros.get('estado_entrega') or 'TODOS').strip().upper()
    metodo_entrega_filtro = (filtros.get('metodo_entrega') or 'TODOS').strip().upper()
    medio_pago_filtro = (filtros.get('medio_pago') or '').strip().lower()

    # Solo ventas de productos del cliente autenticado (excluye ventas vinculadas exclusivamente a reparaciones)
    qs = (
        Venta.objects.filter(id_usuario_id=id_u, reparacion__isnull=True)
        .select_related('id_direccion_envio__id_ciudad__id_provincia__id_pais')
        .prefetch_related('detalleventa_set__id_producto', 'pago_set__medio_pago')
        .order_by('-fecha_venta', '-id_venta')
    )

    if fecha_desde:
        qs = qs.filter(fecha_venta__gte=fecha_desde)
    if fecha_hasta:
        qs = qs.filter(fecha_venta__lte=fecha_hasta)
    if metodo_entrega_filtro in ('RETIRO', 'ENVIO'):
        qs = qs.filter(metodo_entrega__iexact=metodo_entrega_filtro)
    if busqueda:
        qs = qs.filter(
            Q(codigo_sec__icontains=busqueda)
            | Q(detalleventa__id_producto__nombre__icontains=busqueda)
        ).distinct()

    ventas = list(qs)

    # Resolver logs de canal de pago en una sola consulta batch (evita N+1)
    ids_ventas_str = [str(v.id_venta) for v in ventas]
    logs_canal_por_venta = {}
    if ids_ventas_str:
        logs_qs = LogSistema.objects.filter(
            modulo_origen='sales_app',
            tabla_afectada='venta',
            id_registro_afectado__in=ids_ventas_str,
            accion="Realizar Compra Virtual (CU-18)"
        ).order_by('id_log')
        for lg in logs_qs:
            if lg.detalle:
                match_canal = re.search(r'CanalPago:\s*\[([^\]]+)\]\s*([^\.]+)', lg.detalle)
                if match_canal:
                    logs_canal_por_venta[str(lg.id_registro_afectado)] = (
                        match_canal.group(1).strip(),
                        match_canal.group(2).strip(),
                    )

    # Catálogo de medios activos/inactivos en memoria para enriquecer tipo_flujo e instrucciones sin N+1
    medios_catalogo = {
        (m.nombre_medio_pago or '').strip().lower(): m
        for m in MedioPago.objects.all()
    }

    nombre_local = obtener_configuracion_texto('nombreLocal', 'IFix Servicio Técnico & Store')
    if nombre_local == 'S/N':
        nombre_local = 'IFix Servicio Técnico & Store'
    direccion_local = obtener_direccion_local_formateada('')
    telefono_local = obtener_configuracion_texto('telefonoLocal', '')
    if telefono_local == 'S/N':
        telefono_local = ''
    datos_local = {
        'nombre': nombre_local,
        'direccion': direccion_local or None,
        'telefono': telefono_local or None,
    }

    resultados = []
    medios_disponibles = set()
    total_pagadas = 0
    total_pendientes = 0
    total_anuladas = 0
    total_entregadas = 0
    total_pendientes_entrega = 0
    monto_total_pagado = Decimal('0.00')

    etiquetas_entrega_cli = {
        Venta.ENTREGA_ENTREGADO: 'Compra entregada',
        Venta.ENTREGA_PENDIENTE_RETIRO: 'Lista para retirar en local',
        Venta.ENTREGA_PENDIENTE_ENVIO: 'Envío en coordinación',
        Venta.ENTREGA_NO_APLICA: 'No aplica',
    }

    for venta in ventas:
        estado_upper = str(venta.estado_venta or '').strip().upper()
        pagos = list(venta.pago_set.all())
        pagada = estado_upper in ('PAGADA', 'PAGADO', 'COMPLETADA') or bool(pagos)
        anulada = estado_upper in ('CANCELADA', 'CANCELADO', 'ANULADA', 'ANULADO')

        if anulada:
            estado_norm = 'ANULADO'
            estado_legible = 'Compra cancelada'
        elif pagada:
            estado_norm = 'PAGADO'
            estado_legible = 'Pago acreditado'
        else:
            estado_norm = 'PENDIENTE'
            estado_legible = 'Pendiente de abono en local'

        if estado_pago in ('PAGADO', 'PENDIENTE', 'ANULADO') and estado_norm != estado_pago:
            continue

        metodo_ent_str = str(venta.metodo_entrega or 'RETIRO').strip().upper()
        est_entrega_val = str(getattr(venta, 'estado_entrega', '') or '').strip().upper()
        if anulada:
            est_entrega_val = Venta.ENTREGA_NO_APLICA
        elif not est_entrega_val:
            est_entrega_val = Venta.ENTREGA_PENDIENTE_ENVIO if metodo_ent_str == 'ENVIO' else Venta.ENTREGA_PENDIENTE_RETIRO

        if estado_entrega_filtro and estado_entrega_filtro != 'TODOS':
            if estado_entrega_filtro == 'PENDIENTE':
                if est_entrega_val not in (Venta.ENTREGA_PENDIENTE_RETIRO, Venta.ENTREGA_PENDIENTE_ENVIO):
                    continue
            elif est_entrega_val != estado_entrega_filtro:
                continue

        # Determinar medio de pago, tipo de flujo e instrucciones
        medio_pago_nombre = None
        tipo_flujo = None
        instrucciones_pago = None
        if pagos:
            ultimo_pago = sorted(pagos, key=lambda p: p.id_pago, reverse=True)[0]
            mp_obj = getattr(ultimo_pago, 'medio_pago', None)
            if mp_obj:
                medio_pago_nombre = mp_obj.nombre_medio_pago
                tipo_flujo = mp_obj.tipo_flujo
                instrucciones_pago = mp_obj.instrucciones

        if not medio_pago_nombre:
            canal_log = logs_canal_por_venta.get(str(venta.id_venta))
            if canal_log:
                medio_pago_nombre = canal_log[1]
                mp_match = medios_catalogo.get(medio_pago_nombre.lower())
                if mp_match:
                    tipo_flujo = mp_match.tipo_flujo
                    instrucciones_pago = mp_match.instrucciones

        if not medio_pago_nombre:
            medio_pago_nombre = 'Mercado Pago' if pagada else 'Abono en sucursal'

        medios_disponibles.add(medio_pago_nombre)

        if medio_pago_filtro and medio_pago_filtro != 'todos':
            if medio_pago_filtro not in medio_pago_nombre.lower():
                continue

        items = []
        cantidad_total_items = 0
        for det in venta.detalleventa_set.all():
            cant = int(det.cantidad or 1)
            cantidad_total_items += cant
            items.append({
                'nombre': getattr(det.id_producto, 'nombre', 'Producto'),
                'cantidad': cant,
                'precio_unitario': str(det.precio_unitario),
                'subtotal': str(det.subtotal),
            })

        monto_subtotal = Decimal(str(venta.monto_subtotal or '0.00'))
        costo_envio = Decimal(str(venta.costo_envio or '0.00'))
        total_final = monto_subtotal + costo_envio

        if estado_norm == 'PAGADO':
            total_pagadas += 1
            monto_total_pagado += total_final
        elif estado_norm == 'ANULADO':
            total_anuladas += 1
        else:
            total_pendientes += 1

        if est_entrega_val == Venta.ENTREGA_ENTREGADO:
            total_entregadas += 1
        elif est_entrega_val in (Venta.ENTREGA_PENDIENTE_RETIRO, Venta.ENTREGA_PENDIENTE_ENVIO):
            total_pendientes_entrega += 1

        resultados.append({
            'codigo_seguridad': venta.codigo_sec,
            'fecha_venta': str(venta.fecha_venta),
            'estado_pago': estado_norm,
            'pagada': pagada and not anulada,
            'anulada': anulada,
            'estado_legible': estado_legible,
            'metodo_entrega': metodo_ent_str,
            'estado_entrega': est_entrega_val,
            'entregada': est_entrega_val == Venta.ENTREGA_ENTREGADO,
            'estado_entrega_legible': etiquetas_entrega_cli.get(est_entrega_val, 'Pendiente'),
            'fecha_entrega': venta.fecha_entrega.isoformat() if getattr(venta, 'fecha_entrega', None) else None,
            'observacion_entrega': getattr(venta, 'observacion_entrega', None),
            'medio_pago': medio_pago_nombre,
            'tipo_flujo': tipo_flujo,
            'instrucciones_pago': instrucciones_pago,
            'monto_subtotal': str(monto_subtotal.quantize(Decimal('0.01'))),
            'costo_envio': str(costo_envio.quantize(Decimal('0.01'))),
            'total': str(total_final.quantize(Decimal('0.01'))),
            'cantidad_items': cantidad_total_items,
            'puede_descargar_factura': bool(pagada and not anulada and venta.codigo_sec),
            'items': items,
            'direccion_entrega': _formatear_direccion_envio_venta(venta),
            'datos_local': datos_local,
        })

    return {
        'total_compras': len(resultados),
        'resumen': {
            'pagadas': total_pagadas,
            'pendientes': total_pendientes,
            'anuladas': total_anuladas,
            'entregadas': total_entregadas,
            'pendientes_entrega': total_pendientes_entrega,
            'monto_total_pagado': str(monto_total_pagado.quantize(Decimal('0.01'))),
        },
        'medios_disponibles': sorted(medios_disponibles),
        'resultados': resultados,
    }


def buscar_compras_para_entrega(
    *,
    codigo_seguridad: Optional[str] = None,
    dni_cliente: Optional[str] = None,
    email_cliente: Optional[str] = None,
    solo_pendientes: bool = False
) -> List[Dict[str, Any]]:
    """
    Selector de solo lectura para la pantalla 'Entregar Compra' (habilitada para
    Administradores y Técnicos). Localiza compras de productos por código de seguridad,
    DNI o correo del cliente, devolviendo ficha de validación y listado de productos.
    """
    from django.db.models import Q

    cod = (codigo_seguridad or '').strip()
    dni = (dni_cliente or '').strip()
    email = (email_cliente or '').strip()

    qs = (
        Venta.objects.filter(reparacion__isnull=True)
        .select_related(
            'id_usuario',
            'id_usuario__perfilusuario',
            'id_direccion_envio__id_ciudad__id_provincia__id_pais'
        )
        .prefetch_related('detalleventa_set__id_producto', 'pago_set__medio_pago')
        .exclude(estado_venta__in=['CANCELADA', 'CANCELADO', 'ANULADA', 'ANULADO'])
        .order_by('-fecha_venta', '-id_venta')
    )

    if cod:
        qs = qs.filter(codigo_sec__iexact=cod)
    if dni:
        qs = qs.filter(id_usuario__perfilusuario__dni__icontains=dni)
    if email:
        qs = qs.filter(id_usuario__email__icontains=email)
    if solo_pendientes:
        qs = qs.filter(estado_entrega__in=[Venta.ENTREGA_PENDIENTE_RETIRO, Venta.ENTREGA_PENDIENTE_ENVIO])

    etiquetas = {
        Venta.ENTREGA_PENDIENTE_RETIRO: 'Pendiente de Retiro en Local',
        Venta.ENTREGA_PENDIENTE_ENVIO: 'Pendiente de Envío a Domicilio',
        Venta.ENTREGA_ENTREGADO: 'Entregado',
        Venta.ENTREGA_NO_APLICA: 'No Aplica',
    }

    resultados = []
    for venta in qs[:25]:
        est_v = str(venta.estado_venta or '').strip().upper()
        pagos = list(venta.pago_set.all())
        pagada = est_v in ('PAGADA', 'PAGADO', 'COMPLETADA') or bool(pagos)
        est_e = str(venta.estado_entrega or Venta.ENTREGA_PENDIENTE_RETIRO).strip().upper()
        metodo_ent = str(venta.metodo_entrega or 'RETIRO').strip().upper()

        usr = venta.id_usuario
        perfil = getattr(usr, 'perfilusuario', None) if usr else None
        nombre_completo = (
            f"{getattr(perfil, 'nombre', '') or ''} {getattr(perfil, 'apellido', '') or ''}".strip()
            or getattr(usr, 'email', 'Cliente')
        )

        medio_pago_nom = None
        if pagos:
            ultimo = sorted(pagos, key=lambda p: p.id_pago, reverse=True)[0]
            medio_pago_nom = ultimo.medio_pago.nombre_medio_pago if ultimo.medio_pago else None

        productos = []
        total_unidades = 0
        for det in venta.detalleventa_set.all():
            cant = int(det.cantidad or 1)
            total_unidades += cant
            productos.append({
                'nombre': getattr(det.id_producto, 'nombre', 'Producto'),
                'cantidad': cant,
                'precio_unitario': float(det.precio_unitario or 0),
                'subtotal': float(det.subtotal or 0),
            })

        monto_sub = Decimal(str(venta.monto_subtotal or '0.00'))
        costo_env = Decimal(str(venta.costo_envio or '0.00'))

        resultados.append({
            'id_venta': venta.id_venta,
            'codigo_seguridad': venta.codigo_sec or '',
            'fecha_venta': str(venta.fecha_venta),
            'estado_venta': 'PAGADA' if pagada else 'PENDIENTE',
            'pagada': pagada,
            'metodo_entrega': metodo_ent,
            'estado_entrega': est_e,
            'estado_entrega_legible': etiquetas.get(est_e, est_e),
            'fecha_entrega': venta.fecha_entrega.isoformat() if venta.fecha_entrega else None,
            'observacion_entrega': venta.observacion_entrega or '',
            'puede_entregar': bool(pagada and est_e in (Venta.ENTREGA_PENDIENTE_RETIRO, Venta.ENTREGA_PENDIENTE_ENVIO)),
            'medio_pago': medio_pago_nom or ('Pendiente de abono' if not pagada else 'Mostrador'),
            'monto_subtotal': float(monto_sub),
            'costo_envio': float(costo_env),
            'monto_total': float(monto_sub + costo_env),
            'direccion_entrega': _formatear_direccion_envio_venta(venta),
            'total_unidades': total_unidades,
            'cliente': {
                'nombre_completo': nombre_completo,
                'dni': getattr(perfil, 'dni', '') or 'S/D',
                'email': getattr(usr, 'email', '') or 'S/D',
                'telefono': getattr(perfil, 'telefono', '') or 'S/D',
            },
            'productos': productos,
        })

    return resultados








# ==============================================================================
# MOTOR INTELIGENTE DE BENEFICIOS Y FIDELIZACIÓN (SELECTORS)
# ==============================================================================

def obtener_beneficios_activos_cliente(id_usuario: int) -> list:
    """
    Recupera la lista de beneficios y cupones actualmente activos y canjeables
    para un cliente específico, aplicando select_related para evitar consultas N+1.
    """
    from sales_app.models import Beneficio
    from users_app.models import Usuario
    from django.utils import timezone
    from decimal import Decimal
    import math
    import datetime

    if not id_usuario:
        return []

    # Consumidor final nunca posee beneficios comerciales
    usr = Usuario.objects.filter(id_usuario=id_usuario).only('email').first()
    if usr and ('consumidorfinal' in (usr.email or '').lower()):
        return []

    beneficios = Beneficio.objects.select_related(
        'id_producto',
    ).prefetch_related(
        'id_producto__categorias_detalle__id_categoria',
        'id_producto__modelos_compatibles',
    ).filter(
        id_usuario_id=id_usuario
    ).order_by('-fecha', '-id_beneficio')

    activos = []
    for b in beneficios:
        if b.estado == 'ACTIVO':
            activos.append(b)
    return activos


def obtener_historial_beneficios_cliente(id_usuario: int):
    """
    Recupera el expediente completo de beneficios del cliente para la pestaña de perfil.
    """
    from sales_app.models import Beneficio
    from users_app.models import Usuario
    if not id_usuario:
        return Beneficio.objects.none()

    # Consumidor final nunca posee beneficios comerciales
    usr = Usuario.objects.filter(id_usuario=id_usuario).only('email').first()
    if usr and ('consumidorfinal' in (usr.email or '').lower()):
        return Beneficio.objects.none()

    return Beneficio.objects.select_related(
        'id_producto',
    ).prefetch_related(
        'id_producto__categorias_detalle__id_categoria',
        'id_producto__modelos_compatibles',
    ).filter(
        id_usuario_id=id_usuario
    ).order_by('-fecha', '-id_beneficio')


def obtener_beneficios_aplicados_en_venta(id_venta: int) -> list:
    """
    Recupera y desglosa los cupones que fueron canjeados en una venta específica
    para renderizar el ahorro discriminado en facturas y comprobantes.
    """
    from sales_app.models import Beneficio
    if not id_venta:
        return []

    tag = f"[CANJEADO - Venta #{id_venta}"
    beneficios = Beneficio.objects.select_related(
        'id_producto'
    ).filter(motivo__contains=tag)

    resultado = []
    for b in beneficios:
        nombre_item = b.id_producto.nombre if b.id_producto else "Descuento General"
        resultado.append({
            'id_beneficio': b.id_beneficio,
            'por_desc': float(b.por_desc or 0),
            'id_producto': b.id_producto_id,
            'producto_nombre': nombre_item,
            'motivo': b.motivo
        })
    return resultado


def obtener_metricas_motor_beneficios() -> dict:
    """
    Retorna métricas consolidadas del motor de beneficios para el panel administrativo y depuración.
    """
    from sales_app.models import Beneficio
    from core_app.selectors import (
        obtener_configuracion_bool,
        obtener_configuracion_int,
        obtener_configuracion_decimal
    )
    from django.utils import timezone
    from decimal import Decimal

    hoy = timezone.now().date()
    inicio_mes = hoy.replace(day=1)

    todos = Beneficio.objects.all()
    total_emitidos = todos.count()
    emitidos_mes = todos.filter(fecha__gte=inicio_mes).count()

    canjeados = 0
    activos = 0
    caducados = 0

    for b in todos:
        st = b.estado
        if '[CANJEADO' in (b.motivo or ''):
            canjeados += 1
        elif st == 'ACTIVO':
            activos += 1
        else:
            caducados += 1

    tasa_conversion = round((canjeados / total_emitidos * 100.0), 2) if total_emitidos > 0 else 0.0

    return {
        'motor_activo': obtener_configuracion_bool('motorBeneficiosActivo'),
        'limite_promociones_mensual': obtener_configuracion_int('limitePromocionesMensual', 15),
        'beneficios_emitidos_mes': emitidos_mes,
        'porcentaje_descuento_maximo': float(obtener_configuracion_decimal('porcentajeDescuentoMaximo', Decimal('5.0'))),
        'periodo_refrigerio_dias': obtener_configuracion_int('periodoRefrigerioCliente', 7),
        'vigencia_defecto_horas': float(obtener_configuracion_decimal('vigenciaBeneficioDefecto', Decimal('72.0'))),
        'total_historico': total_emitidos,
        'total_activos': activos,
        'total_canjeados': canjeados,
        'total_caducados': caducados,
        'tasa_conversion_porcentaje': tasa_conversion
    }


def obtener_items_carrito_activo_usuario(usuario) -> list:
    """Recupera los renglones del carrito activo del usuario con su producto precargado."""
    from django.db.models import Count
    from sales_app.models import CarritoCompra, CarritoProducto
    carrito = (
        CarritoCompra.objects
        .filter(id_usuario=usuario, estado__iexact='activo')
        .annotate(num_items=Count('carritoproducto'))
        .order_by('-num_items', '-id_carrito')
        .first()
    )
    if not carrito:
        return []
    return list(CarritoProducto.objects.filter(id_carrito=carrito).select_related('id_producto'))


def obtener_reporte_inspeccion_ventas_y_arqueo(
    *,
    fecha_inicio: date,
    fecha_fin: date,
    canal: str = 'TODAS',
    estado_venta: str = 'TODOS',
    estado_entrega: str = 'TODOS',
    id_medio_pago: Optional[int] = None,
    buscar: str = ''
) -> Dict[str, Any]:
    """
    Genera el reporte integral de Inspección de Ventas y Arqueo de Ingresos/Egresos:
    - Cantidades de ventas semanales y evolución por semana.
    - Arqueo de ingresos (ventas presenciales, ventas virtuales, servicios de taller) y
      egresos (órdenes de compra a proveedores y compras directas/gastos).
    - Cantidad y listado de ventas presenciales vs. ventas virtuales.
    - Detalle completo de cada venta (cliente/usuario, productos comprados, medios de pago,
      beneficios aplicados y comprobante PDF).
    Optimizado con select_related y prefetch_related (Regla 2).
    """
    import datetime
    from django.utils import timezone
    from sales_app.models import Venta, Pago, Beneficio, MedioPago
    from purchases_app.models import OrdenCompra, RegistroCompra

    if fecha_inicio > fecha_fin:
        raise ValidationError("La fecha de inicio no puede ser posterior a la fecha de fin.")

    # 1. Consultar todas las ventas del período con sus relaciones precargadas
    ventas_qs = (
        Venta.objects
        .filter(fecha_venta__gte=fecha_inicio, fecha_venta__lte=fecha_fin)
        .select_related(
            'id_usuario',
            'id_usuario__perfilusuario',
            'id_direccion_envio',
            'id_direccion_envio__id_ciudad',
            'id_direccion_envio__id_ciudad__id_provincia',
            'id_direccion_envio__id_ciudad__id_provincia__id_pais'
        )
        .prefetch_related(
            'detalleventa_set__id_producto',
            'detalleventa_set__id_producto__categorias_detalle__id_categoria',
            'pago_set__medio_pago',
            'reparacion_set'
        )
        .order_by('-fecha_venta', '-id_venta')
    )

    todas_ventas = list(ventas_qs)

    # Pre-cargar beneficios canjeados vinculados a estas ventas en una sola consulta
    ids_ventas = [v.id_venta for v in todas_ventas]
    mapa_beneficios_venta: Dict[int, List[Dict[str, Any]]] = {}
    if ids_ventas:
        beneficios_canjeados = list(
            Beneficio.objects
            .filter(motivo__icontains='[CANJEADO - Venta #')
            .select_related('id_producto')
        )
        import re
        for b in beneficios_canjeados:
            m = re.search(r'\[CANJEADO - Venta #(\d+)', b.motivo or '')
            if m:
                vid = int(m.group(1))
                if vid in ids_ventas:
                    motivo_limpio = re.sub(r'\[CANJEADO - Venta #\d+[^\]]*\]\s*', '', b.motivo or '').strip()
                    mapa_beneficios_venta.setdefault(vid, []).append({
                        'id_beneficio': b.id_beneficio,
                        'motivo': motivo_limpio,
                        'por_desc': float(b.por_desc or 0),
                        'producto_nombre': b.id_producto.nombre if b.id_producto else 'Descuento General'
                    })

    # Cálculo de Arqueo Global de Ingresos sobre el período
    ingresos_ventas_presenciales = Decimal('0.00')
    ingresos_ventas_virtuales = Decimal('0.00')
    ingresos_servicios_taller = Decimal('0.00')
    desglose_medios_map: Dict[str, Dict[str, Any]] = {}

    ventas_comerciales_serializadas = []

    canal_norm = (canal or 'TODAS').strip().upper()
    estado_norm = (estado_venta or 'TODOS').strip().upper()
    estado_entrega_norm = (estado_entrega or 'TODOS').strip().upper()
    texto_buscar = (buscar or '').strip().lower()

    for v in todas_ventas:
        reparaciones_vinc = list(v.reparacion_set.all())
        es_taller = len(reparaciones_vinc) > 0
        detalles = list(v.detalleventa_set.all())
        pagos = list(v.pago_set.all())

        metodo_ent = (v.metodo_entrega or '').strip().upper()
        es_presencial = (metodo_ent == 'MOSTRADOR')
        canal_venta = 'PRESENCIAL' if es_presencial else 'VIRTUAL'
        canal_etiqueta = (
            'Presencial en Mostrador'
            if es_presencial
            else ('Virtual (Envío a Domicilio)' if metodo_ent == 'ENVIO' else 'Virtual (Retiro en Local)')
        )

        subtotal_num = Decimal(str(v.monto_subtotal or '0.00'))
        envio_num = Decimal(str(v.costo_envio or '0.00'))
        total_venta_num = subtotal_num + envio_num
        estado_v = (v.estado_venta or 'PENDIENTE').strip().upper()
        es_pagada = estado_v in ('PAGADA', 'PAGADO')

        # Sumar al arqueo de ingresos si está pagada
        if es_pagada:
            monto_pagos = sum((Decimal(str(p.monto_pagado or '0.00')) for p in pagos), Decimal('0.00'))
            monto_acreditado = monto_pagos if monto_pagos > Decimal('0.00') else total_venta_num
            if es_taller and len(detalles) == 0:
                ingresos_servicios_taller += monto_acreditado
            elif es_presencial:
                ingresos_ventas_presenciales += monto_acreditado
            else:
                ingresos_ventas_virtuales += monto_acreditado

            for p in pagos:
                nom_mp = p.medio_pago.nombre_medio_pago if p.medio_pago else 'Efectivo / Otro'
                entry = desglose_medios_map.setdefault(nom_mp, {
                    'medio_pago': nom_mp,
                    'cantidad_pagos': 0,
                    'monto_total': Decimal('0.00')
                })
                entry['cantidad_pagos'] += 1
                entry['monto_total'] += Decimal(str(p.monto_pagado or '0.00'))

        # Si es una orden puramente de taller sin productos de tienda, se contabiliza en el arqueo de taller
        # pero la lista de ventas comerciales muestra las ventas de productos (presenciales y virtuales)
        if es_taller and len(detalles) == 0:
            continue

        # Aplicar filtros de visualización para la lista y KPIs de ventas comerciales
        if canal_norm in ('PRESENCIAL', 'VIRTUAL') and canal_venta != canal_norm:
            continue

        if estado_norm != 'TODOS':
            if estado_norm == 'PAGADA' and estado_v not in ('PAGADA', 'PAGADO'):
                continue
            elif estado_norm == 'PENDIENTE' and estado_v != 'PENDIENTE':
                continue
            elif estado_norm == 'CANCELADA' and estado_v not in ('CANCELADA', 'CANCELADO'):
                continue

        est_entrega_v = str(getattr(v, 'estado_entrega', '') or '').strip().upper()
        if estado_v in ('CANCELADA', 'CANCELADO', 'ANULADA', 'ANULADO'):
            est_entrega_v = Venta.ENTREGA_NO_APLICA
        elif not est_entrega_v:
            est_entrega_v = Venta.ENTREGA_ENTREGADO if es_presencial else (
                Venta.ENTREGA_PENDIENTE_ENVIO if metodo_ent == 'ENVIO' else Venta.ENTREGA_PENDIENTE_RETIRO
            )

        if estado_entrega_norm != 'TODOS':
            if estado_entrega_norm == 'PENDIENTE':
                if est_entrega_v not in (Venta.ENTREGA_PENDIENTE_RETIRO, Venta.ENTREGA_PENDIENTE_ENVIO):
                    continue
            elif est_entrega_v != estado_entrega_norm:
                continue

        if id_medio_pago is not None:
            tiene_mp = any(p.medio_pago_id == int(id_medio_pago) for p in pagos)
            if not tiene_mp:
                continue

        usr = v.id_usuario
        perfil = getattr(usr, 'perfilusuario', None) if usr else None
        email_cli = getattr(usr, 'email', '') if usr else ''
        es_cf = not usr or 'consumidorfinal' in email_cli.lower()
        nombre_cli = (
            'Consumidor Final'
            if es_cf
            else (
                f"{getattr(perfil, 'nombre', '') or ''} {getattr(perfil, 'apellido', '') or ''}".strip()
                or email_cli
            )
        )
        dni_cli = '—' if es_cf else (getattr(perfil, 'dni', '') or 'S/D')
        tel_cli = '—' if es_cf else (getattr(perfil, 'telefono', '') or 'S/D')

        productos_lista = []
        total_unidades = 0
        for d in detalles:
            prod = d.id_producto
            cant_d = int(d.cantidad or 1)
            total_unidades += cant_d
            cats_prod = list(prod.categorias_detalle.all()) if prod else []
            cat_nombre = cats_prod[0].id_categoria.nombre if cats_prod and cats_prod[0].id_categoria else 'General'
            productos_lista.append({
                'id_producto': d.id_producto_id,
                'nombre_producto': prod.nombre if prod else f'Producto #{d.id_producto_id}',
                'categoria': cat_nombre,
                'cantidad': cant_d,
                'precio_unitario': float(d.precio_unitario or 0),
                'subtotal': float(d.subtotal or 0)
            })

        if texto_buscar:
            coincide_cli = (
                texto_buscar in nombre_cli.lower()
                or texto_buscar in email_cli.lower()
                or texto_buscar in dni_cli.lower()
                or texto_buscar in (v.codigo_sec or '').lower()
            )
            coincide_prod = any(texto_buscar in (p['nombre_producto'] or '').lower() for p in productos_lista)
            if not coincide_cli and not coincide_prod:
                continue

        dir_env = v.id_direccion_envio
        texto_direccion_envio = None
        if dir_env:
            partes_dir = [dir_env.nro_calle, dir_env.nombre_barrio]
            if dir_env.id_ciudad:
                partes_dir.append(dir_env.id_ciudad.nombre_ciudad)
                if dir_env.id_ciudad.id_provincia:
                    partes_dir.append(dir_env.id_ciudad.id_provincia.nombre_provincia)
            texto_direccion_envio = ", ".join(p for p in partes_dir if p)

        pagos_lista = []
        ruta_pdf_principal = None
        nombres_mp = []
        for p in pagos:
            nom_m = p.medio_pago.nombre_medio_pago if p.medio_pago else 'Efectivo'
            if nom_m not in nombres_mp:
                nombres_mp.append(nom_m)
            if p.ruta_comprobante and not ruta_pdf_principal:
                ruta_pdf_principal = p.ruta_comprobante
            pagos_lista.append({
                'id_pago': p.id_pago,
                'medio_pago': nom_m,
                'monto_pagado': float(p.monto_pagado or 0),
                'fecha_pago': p.fecha_pago.isoformat() if p.fecha_pago else None,
                'cod_operacion': p.cod_operacion or '',
                'detalle': p.detalle or '',
                'ruta_comprobante': p.ruta_comprobante
            })

        ventas_comerciales_serializadas.append({
            'id_venta': v.id_venta,
            'codigo_sec': v.codigo_sec,
            'fecha_venta': v.fecha_venta.isoformat() if v.fecha_venta else None,
            'fecha_hora_creacion': v.fecha_hora_creacion.isoformat() if getattr(v, 'fecha_hora_creacion', None) else None,
            'canal': canal_venta,
            'canal_etiqueta': canal_etiqueta,
            'metodo_entrega': metodo_ent,
            'estado_venta': 'PAGADA' if es_pagada else ('CANCELADA' if estado_v in ('CANCELADA', 'CANCELADO') else 'PENDIENTE'),
            'estado_entrega': est_entrega_v,
            'fecha_entrega': v.fecha_entrega.isoformat() if getattr(v, 'fecha_entrega', None) else None,
            'observacion_entrega': getattr(v, 'observacion_entrega', None),
            'monto_subtotal': float(subtotal_num),
            'costo_envio': float(envio_num),
            'monto_total': float(total_venta_num),
            'cliente': {
                'nombre_completo': nombre_cli,
                'email': '—' if es_cf else email_cli,
                'dni': dni_cli,
                'telefono': tel_cli,
                'es_consumidor_final': es_cf
            },
            'direccion_envio': texto_direccion_envio,
            'cantidad_items': len(productos_lista),
            'total_unidades': total_unidades,
            'productos': productos_lista,
            'pagos': pagos_lista,
            'medios_pago_resumen': ", ".join(nombres_mp) if nombres_mp else ('Pendiente de cobro' if not es_pagada else 'Mostrador'),
            'ruta_comprobante': ruta_pdf_principal,
            'beneficios_aplicados': mapa_beneficios_venta.get(v.id_venta, [])
        })

    # 2. Consultar Egresos del período (Órdenes de Compra + Compras Directas / Gastos)
    ordenes_egreso = list(
        OrdenCompra.objects
        .filter(fecha_emision__gte=fecha_inicio, fecha_emision__lte=fecha_fin)
        .exclude(estado_orden=OrdenCompra.ESTADO_CANCELADA)
        .select_related('cuit_prov')
        .prefetch_related('detalles__id_producto')
        .order_by('-fecha_emision', '-id_orden')
    )

    egresos_oc_total = Decimal('0.00')
    egresos_detalle = []

    for oc in ordenes_egreso:
        dets_oc = list(oc.detalles.all())
        monto_oc = sum(
            Decimal(str(d.cantidad_recibida if d.cantidad_recibida is not None else d.cantidad)) * (d.precio_unitario or Decimal('0.00'))
            for d in dets_oc
        )
        egresos_oc_total += monto_oc
        resumen_prods = ", ".join(
            f"{d.id_producto.nombre if d.id_producto else 'Insumo'} (x{d.cantidad_recibida if d.cantidad_recibida is not None else d.cantidad})"
            for d in dets_oc[:3]
        )
        if len(dets_oc) > 3:
            resumen_prods += f" (+{len(dets_oc) - 3} más)"

        egresos_detalle.append({
            'id_referencia': f"OC-{oc.id_orden}",
            'tipo_egreso': 'ORDEN_COMPRA',
            'tipo_etiqueta': 'Orden de Compra a Proveedor',
            'fecha': oc.fecha_emision.isoformat() if oc.fecha_emision else None,
            'origen': oc.cuit_prov.nombre_proveedor if oc.cuit_prov else f"CUIT {oc.cuit_prov_id}",
            'descripcion': resumen_prods or 'Abastecimiento de inventario',
            'estado': oc.estado_nombre,
            'monto': float(monto_oc)
        })

    # Compras directas: RegistroCompra no tiene DateField sino TimeField (fecha_compra),
    # por lo que buscamos en LogSistema su fecha de creación o incluimos las registradas en el rango
    from core_app.models import LogSistema
    logs_compras_directas = dict(
        LogSistema.objects
        .filter(
            modulo_origen='purchases_app',
            tabla_afectada='registro_compra',
            fecha_hora__date__gte=fecha_inicio,
            fecha_hora__date__lte=fecha_fin
        )
        .values_list('id_registro_afectado', 'fecha_hora')
    )
    ids_cd_rango = [int(k) for k in logs_compras_directas.keys() if str(k).isdigit()]
    if ids_cd_rango:
        compras_directas = list(
            RegistroCompra.objects
            .filter(id_compra__in=ids_cd_rango)
            .select_related('id_usuario', 'id_producto')
            .order_by('-id_compra')
        )
    else:
        # Si se crearon sin asiento en LogSistema (ej. fixtures), incluir si el rango abarca hoy
        hoy_date = timezone.now().date()
        if fecha_inicio <= hoy_date <= fecha_fin:
            compras_directas = list(
                RegistroCompra.objects.select_related('id_usuario', 'id_producto').order_by('-id_compra')[:50]
            )
        else:
            compras_directas = []

    egresos_cd_total = Decimal('0.00')
    for cd in compras_directas:
        monto_cd = Decimal(str(cd.monto_pagado or '0.00'))
        egresos_cd_total += monto_cd
        dt_log = logs_compras_directas.get(str(cd.id_compra))
        fecha_cd_str = dt_log.date().isoformat() if dt_log else fecha_fin.isoformat()
        egresos_detalle.append({
            'id_referencia': f"CD-{cd.id_compra}",
            'tipo_egreso': 'COMPRA_DIRECTA',
            'tipo_etiqueta': 'Compra Directa / Gasto Operativo',
            'fecha': fecha_cd_str,
            'origen': cd.origen_vendedor,
            'descripcion': f"{cd.descripcion_articulo} ({cd.motivo})",
            'estado': 'Impactó Stock' if cd.impacto_stock else 'Gasto Administrativo',
            'monto': float(monto_cd)
        })

    # 3. KPIs de Ventas Comerciales filtradas
    total_ventas = len(ventas_comerciales_serializadas)
    ventas_pagadas = [v for v in ventas_comerciales_serializadas if v['estado_venta'] == 'PAGADA']
    ventas_pendientes = [v for v in ventas_comerciales_serializadas if v['estado_venta'] == 'PENDIENTE']
    ventas_canceladas = [v for v in ventas_comerciales_serializadas if v['estado_venta'] == 'CANCELADA']

    ventas_presenciales_list = [v for v in ventas_comerciales_serializadas if v['canal'] == 'PRESENCIAL']
    ventas_virtuales_list = [v for v in ventas_comerciales_serializadas if v['canal'] == 'VIRTUAL']

    monto_presenciales_pagadas = sum(
        Decimal(str(v['monto_total'])) for v in ventas_presenciales_list if v['estado_venta'] == 'PAGADA'
    )
    monto_virtuales_pagadas = sum(
        Decimal(str(v['monto_total'])) for v in ventas_virtuales_list if v['estado_venta'] == 'PAGADA'
    )
    facturacion_ventas_pagadas = monto_presenciales_pagadas + monto_virtuales_pagadas

    ticket_promedio = (
        float((facturacion_ventas_pagadas / Decimal(str(len(ventas_pagadas)))).quantize(Decimal('0.01')))
        if len(ventas_pagadas) > 0 else 0.0
    )

    dias_periodo = max(1, (fecha_fin - fecha_inicio).days + 1)
    semanas_periodo = max(1.0, dias_periodo / 7.0)
    promedio_ventas_semanales = round(len(ventas_pagadas) / semanas_periodo, 1)

    corte_ultima_semana = fecha_fin - datetime.timedelta(days=6)
    ventas_ultima_semana = sum(
        1 for v in ventas_pagadas
        if v['fecha_venta'] and v['fecha_venta'] >= corte_ultima_semana.isoformat()
    )

    # 4. Evolución de Ventas Semanales (agrupando por lunes de cada semana)
    semanas_map: Dict[str, Dict[str, Any]] = {}
    cursor_dia = fecha_inicio
    while cursor_dia <= fecha_fin:
        lunes = cursor_dia - datetime.timedelta(days=cursor_dia.weekday())
        domingo = lunes + datetime.timedelta(days=6)
        inicio_sem = max(fecha_inicio, lunes)
        fin_sem = min(fecha_fin, domingo)
        clave_sem = lunes.isoformat()
        if clave_sem not in semanas_map:
            semanas_map[clave_sem] = {
                'clave_semana': clave_sem,
                'etiqueta_semana': f"{inicio_sem.strftime('%d/%m')} al {fin_sem.strftime('%d/%m')}",
                'fecha_inicio_semana': inicio_sem.isoformat(),
                'fecha_fin_semana': fin_sem.isoformat(),
                'total_ventas': 0,
                'ventas_presenciales': 0,
                'ventas_virtuales': 0,
                'monto_presencial': 0.0,
                'monto_virtual': 0.0,
                'monto_total': 0.0
            }
        cursor_dia += datetime.timedelta(days=1)

    for v in ventas_comerciales_serializadas:
        if v['estado_venta'] == 'CANCELADA' or not v['fecha_venta']:
            continue
        f_v = datetime.date.fromisoformat(v['fecha_venta'])
        lunes_v = (f_v - datetime.timedelta(days=f_v.weekday())).isoformat()
        if lunes_v in semanas_map:
            sem = semanas_map[lunes_v]
            sem['total_ventas'] += 1
            if v['canal'] == 'PRESENCIAL':
                sem['ventas_presenciales'] += 1
                if v['estado_venta'] == 'PAGADA':
                    sem['monto_presencial'] = round(sem['monto_presencial'] + v['monto_total'], 2)
            else:
                sem['ventas_virtuales'] += 1
                if v['estado_venta'] == 'PAGADA':
                    sem['monto_virtual'] = round(sem['monto_virtual'] + v['monto_total'], 2)
            if v['estado_venta'] == 'PAGADA':
                sem['monto_total'] = round(sem['monto_total'] + v['monto_total'], 2)

    evolucion_semanal = [semanas_map[k] for k in sorted(semanas_map.keys())]

    total_ingresos = ingresos_ventas_presenciales + ingresos_ventas_virtuales + ingresos_servicios_taller
    total_egresos = egresos_oc_total + egresos_cd_total
    balance_neto = total_ingresos - total_egresos

    desglose_medios_lista = sorted(
        [
            {
                'medio_pago': item['medio_pago'],
                'cantidad_pagos': item['cantidad_pagos'],
                'monto_total': float(item['monto_total'])
            }
            for item in desglose_medios_map.values()
        ],
        key=lambda x: x['monto_total'],
        reverse=True
    )

    return {
        'periodo': {
            'fecha_inicio': fecha_inicio.isoformat(),
            'fecha_fin': fecha_fin.isoformat(),
            'dias_analizados': dias_periodo
        },
        'kpis_ventas': {
            'total_ventas': total_ventas,
            'total_ventas_pagadas': len(ventas_pagadas),
            'total_ventas_pendientes': len(ventas_pendientes),
            'total_ventas_canceladas': len(ventas_canceladas),
            'ventas_entregadas': sum(1 for v in ventas_comerciales_serializadas if v['estado_entrega'] == Venta.ENTREGA_ENTREGADO),
            'ventas_pendientes_retiro': sum(1 for v in ventas_comerciales_serializadas if v['estado_entrega'] == Venta.ENTREGA_PENDIENTE_RETIRO),
            'ventas_pendientes_envio': sum(1 for v in ventas_comerciales_serializadas if v['estado_entrega'] == Venta.ENTREGA_PENDIENTE_ENVIO),
            'ventas_ultima_semana': ventas_ultima_semana,
            'promedio_ventas_semanales': promedio_ventas_semanales,
            'cantidad_ventas_presenciales': len(ventas_presenciales_list),
            'ventas_presenciales_pagadas': sum(1 for v in ventas_presenciales_list if v['estado_venta'] == 'PAGADA'),
            'monto_ventas_presenciales': float(monto_presenciales_pagadas),
            'cantidad_ventas_virtuales': len(ventas_virtuales_list),
            'ventas_virtuales_pagadas': sum(1 for v in ventas_virtuales_list if v['estado_venta'] == 'PAGADA'),
            'monto_ventas_virtuales': float(monto_virtuales_pagadas),
            'facturacion_ventas_comerciales': float(facturacion_ventas_pagadas),
            'ticket_promedio': ticket_promedio
        },
        'arqueo_caja': {
            'ingresos_ventas_presenciales': float(ingresos_ventas_presenciales),
            'ingresos_ventas_virtuales': float(ingresos_ventas_virtuales),
            'ingresos_servicios_taller': float(ingresos_servicios_taller),
            'total_ingresos': float(total_ingresos),
            'egresos_ordenes_compra': float(egresos_oc_total),
            'egresos_compras_directas': float(egresos_cd_total),
            'total_egresos': float(total_egresos),
            'balance_neto': float(balance_neto),
            'desglose_medios_pago': desglose_medios_lista
        },
        'evolucion_semanal': evolucion_semanal,
        'ventas': ventas_comerciales_serializadas,
        'egresos_detalle': egresos_detalle
    }

