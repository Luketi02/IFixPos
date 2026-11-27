from typing import Any, Optional, Union
from .models import Marca, ModeloDispositivo, TipoDispositivo, Producto

def obtener_marca_por_nombre(nombre: str) -> Optional[Marca]:
    """Obtiene una marca por nombre ignorando mayúsculas/minúsculas."""
    return Marca.objects.filter(nombre__iexact=nombre).first()

def obtener_marca_por_id(id_marca: int) -> Optional[Marca]:
    """Obtiene una marca por su ID."""
    return Marca.objects.filter(id_marca=id_marca).first()

def obtener_marca(id_marca: int) -> Marca:
    """
    Retorna la instancia exacta de Marca por su ID.
    Levanta Marca.DoesNotExist (ObjectDoesNotExist) si no existe.
    """
    return Marca.objects.get(id_marca=id_marca)

def obtener_todas_marcas(
    solo_activas: bool = False,
    texto_busqueda: Optional[str] = None,
    estado_activo: Optional[Union[str, bool]] = None
):
    """
    Retorna la lista de marcas.
    Si solo_activas es True, filtra por estado_activo=True.
    Si estado_activo es provisto, filtra por ese valor booleano.
    Si se provee texto_busqueda, filtra por nombre (insensible a mayúsculas).
    """
    qs = Marca.objects.all()
    if solo_activas:
        qs = qs.filter(estado_activo=True)
    elif estado_activo is not None:
        if isinstance(estado_activo, bool):
            qs = qs.filter(estado_activo=estado_activo)
        else:
            estado_str = str(estado_activo).strip().lower()
            if estado_str in ['true', '1', 'si']:
                qs = qs.filter(estado_activo=True)
            elif estado_str in ['false', '0', 'no']:
                qs = qs.filter(estado_activo=False)

    if texto_busqueda:
        termino = str(texto_busqueda).strip()
        if termino:
            qs = qs.filter(nombre__icontains=termino)
    return qs.order_by('nombre')

def obtener_tipo_dispositivo_por_id(id_tipo_dispositivo: int) -> Optional[TipoDispositivo]:
    """Obtiene un tipo de dispositivo por su ID."""
    return TipoDispositivo.objects.filter(id_tipo_dispositivo=id_tipo_dispositivo).first()

def obtener_tipo_dispositivo(id_tipo: int) -> TipoDispositivo:
    """
    Retorna una instancia de TipoDispositivo por su ID.
    Levanta TipoDispositivo.DoesNotExist (ObjectDoesNotExist) si no existe.
    """
    return TipoDispositivo.objects.get(id_tipo_dispositivo=id_tipo)

def obtener_todos_tipos_dispositivos(
    solo_activos: bool = False,
    estado_activo: Optional[Union[str, bool]] = None
):
    """
    Retorna el listado de tipos de dispositivos.
    Si solo_activos es True, filtra por estado_activo=True.
    Si estado_activo es provisto, filtra por ese valor booleano.
    """
    qs = TipoDispositivo.objects.all()
    if solo_activos:
        qs = qs.filter(estado_activo=True)
    elif estado_activo is not None:
        if isinstance(estado_activo, bool):
            qs = qs.filter(estado_activo=estado_activo)
        else:
            estado_str = str(estado_activo).strip().lower()
            if estado_str in ['true', '1', 'si']:
                qs = qs.filter(estado_activo=True)
            elif estado_str in ['false', '0', 'no']:
                qs = qs.filter(estado_activo=False)
    return qs.order_by('nombre')

def obtener_modelo_por_nombre_y_marca(nombre: str, id_marca: int) -> Optional[ModeloDispositivo]:
    """Obtiene un modelo por su nombre ignorando mayúsculas/minúsculas y su marca asociada."""
    return ModeloDispositivo.objects.filter(nombre__iexact=nombre, id_marca_id=id_marca).first()

def obtener_modelo(id_modelo: int) -> ModeloDispositivo:
    """
    Retorna la instancia exacta de ModeloDispositivo por su ID.
    Levanta ModeloDispositivo.DoesNotExist (ObjectDoesNotExist) si no existe.
    Optimizado con select_related para id_marca e id_tipo_dispositivo.
    """
    return ModeloDispositivo.objects.select_related('id_marca', 'id_tipo_dispositivo').get(id_modelo=id_modelo)

def filtrar_modelos(
    *,
    texto_busqueda: Optional[str] = None,
    id_marca: Optional[int] = None,
    id_tipo_dispositivo: Optional[int] = None,
    estado_activo: Optional[Union[str, bool]] = None
):
    """
    CU-81: Filtrar Modelos.
    Retorna un QuerySet de ModeloDispositivo optimizado con select_related('id_marca', 'id_tipo_dispositivo').
    Aplica filtros por búsqueda parcial de nombre, id_marca, id_tipo_dispositivo y estado_activo.
    """
    qs = ModeloDispositivo.objects.select_related('id_marca', 'id_tipo_dispositivo').all()

    if texto_busqueda:
        termino = str(texto_busqueda).strip()
        if termino:
            qs = qs.filter(nombre__icontains=termino)

    if id_marca is not None:
        qs = qs.filter(id_marca_id=id_marca)

    if id_tipo_dispositivo is not None:
        qs = qs.filter(id_tipo_dispositivo_id=id_tipo_dispositivo)

    if estado_activo is not None:
        if isinstance(estado_activo, bool):
            qs = qs.filter(estado_activo=estado_activo)
        else:
            estado_str = str(estado_activo).strip().lower()
            if estado_str in ['true', '1', 'si']:
                qs = qs.filter(estado_activo=True)
            elif estado_str in ['false', '0', 'no']:
                qs = qs.filter(estado_activo=False)

    return qs.order_by('nombre')


def obtener_categorias_activas():
    """Retorna todas las categorías de productos habilitadas."""
    from .models import CategoriaProducto
    return CategoriaProducto.objects.filter(estado=True).order_by('nombre')


def filtrar_categorias_producto(
    *,
    texto_busqueda: Optional[str] = None,
    estado_activo: Optional[Union[str, bool]] = None
):
    """
    CU-39: Filtrar Categorías de Producto.
    Retorna un QuerySet de CategoriaProducto.
    Aplica filtros por búsqueda parcial de nombre y estado_activo.
    """
    from .models import CategoriaProducto

    qs = CategoriaProducto.objects.all()
    if estado_activo is not None:
        if isinstance(estado_activo, bool):
            qs = qs.filter(estado=estado_activo)
        else:
            estado_str = str(estado_activo).strip().lower()
            if estado_str in ['true', '1', 'si']:
                qs = qs.filter(estado=True)
            elif estado_str in ['false', '0', 'no']:
                qs = qs.filter(estado=False)

    if texto_busqueda:
        termino = str(texto_busqueda).strip()
        if termino:
            qs = qs.filter(nombre__icontains=termino)

    return qs.order_by('nombre')


def obtener_categoria_producto(id_categoria: int):
    """
    Retorna la instancia exacta de CategoriaProducto por su ID.
    Levanta CategoriaProducto.DoesNotExist (ObjectDoesNotExist) si no existe.
    """
    from .models import CategoriaProducto

    return CategoriaProducto.objects.get(id_categoria=id_categoria)


def obtener_productos_tienda(
    *,
    search: Optional[str] = None,
    id_categoria: Optional[int] = None,
    usuario: Optional[Any] = None
):
    """
    Retorna los productos activos y aptos para venta para el portal de clientes,
    calculando en tiempo real la disponibilidad de stock, e incluyendo marca, modelo,
    tipo de dispositivo, imagen representativa, galería de imágenes y descuentos aplicables.
    """
    from decimal import Decimal
    from django.db.models import Q
    from .models import Producto, TipoCompatibilidadProducto
    from inventory_app.selectors import obtener_stock_actual_producto
    from sales_app.selectors import obtener_beneficios_activos_usuario

    qs = Producto.objects.filter(estado=True, apto_venta=True).prefetch_related(
        'categorias_detalle__id_categoria',
        'imagenes',
        'modelos_compatibles__id_marca',
        'modelos_compatibles__id_tipo_dispositivo',
        'marcas_compatibles',
        'tipos_dispositivo_compatibles',
    )

    if id_categoria:
        qs = qs.filter(categorias_detalle__id_categoria_id=id_categoria).distinct()

    if search:
        termino = search.strip()
        if termino:
            qs = qs.filter(
                Q(nombre__icontains=termino) |
                Q(descripcion__icontains=termino) |
                Q(modelos_compatibles__nombre__icontains=termino) |
                Q(modelos_compatibles__id_marca__nombre__icontains=termino) |
                Q(modelos_compatibles__id_tipo_dispositivo__nombre__icontains=termino) |
                Q(marcas_compatibles__nombre__icontains=termino) |
                Q(tipos_dispositivo_compatibles__nombre__icontains=termino)
            ).distinct()

    qs = qs.order_by('nombre')

    # Consultar beneficios/descuentos del cliente si está autenticado
    id_usuario = getattr(usuario, 'id_usuario', None) if usuario else None
    beneficios_usuario = obtener_beneficios_activos_usuario(id_usuario) if id_usuario else {}

    resultados = []
    for prod in qs:
        cant_stock = obtener_stock_actual_producto(prod.id_producto)

        categorias_objs = [d.id_categoria for d in prod.categorias_detalle.all()]
        cat_principal = categorias_objs[0] if categorias_objs else None

        modelos_objs = list(prod.modelos_compatibles.all())
        primer_modelo = modelos_objs[0] if modelos_objs else None

        marcas_objs = list(prod.marcas_compatibles.all())
        tipos_objs = list(prod.tipos_dispositivo_compatibles.all())

        # Resolver marca principal sin queries extra
        marca_principal = None
        if primer_modelo and primer_modelo.id_marca_id:
            marca_principal = primer_modelo.id_marca
        elif marcas_objs:
            marca_principal = marcas_objs[0]

        # Resolver tipo de dispositivo principal sin queries extra
        tipo_disp_nombre = ''
        id_tipo_disp = None
        if tipos_objs:
            tipo_disp_nombre = tipos_objs[0].nombre
            id_tipo_disp = tipos_objs[0].id_tipo_dispositivo
        elif primer_modelo and primer_modelo.id_tipo_dispositivo_id:
            tipo_disp_nombre = primer_modelo.id_tipo_dispositivo.nombre
            id_tipo_disp = primer_modelo.id_tipo_dispositivo_id

        # Nombres de compatibilidades
        nombres_modelos = [m.nombre for m in modelos_objs]
        nombres_marcas = [m.nombre for m in marcas_objs]
        nombres_tipos = [t.nombre for t in tipos_objs]

        es_univ = prod.tipo_compatibilidad == TipoCompatibilidadProducto.UNIVERSAL

        # Modelo nombre visual
        if es_univ:
            modelo_display = 'Universal / Genérico'
        elif prod.tipo_compatibilidad == TipoCompatibilidadProducto.MULTI_MODELO:
            modelo_display = f"Multi-modelo ({len(nombres_modelos)})" if nombres_modelos else 'Múltiples Modelos'
        elif primer_modelo:
            modelo_display = primer_modelo.nombre
        elif prod.tipo_compatibilidad == TipoCompatibilidadProducto.TIPO_DISPOSITIVO and nombres_tipos:
            modelo_display = ', '.join(nombres_tipos)
        else:
            modelo_display = 'General'

        # Resolver imágenes (orden = 0 es la imagen principal)
        imagenes_list = [img.url_imagen for img in prod.imagenes.all()]

        # Resolver descuento si existe beneficio para el usuario
        tiene_descuento = False
        porcentaje_desc = Decimal('0.00')
        precio_base = prod.precio_venta
        precio_final = precio_base
        motivo_desc = ''

        if prod.id_producto in beneficios_usuario:
            info_b = beneficios_usuario[prod.id_producto]
            pct = Decimal(str(info_b['porcentaje_descuento']))
            if pct > 0:
                tiene_descuento = True
                porcentaje_desc = pct
                descuento_monto = (precio_base * pct) / Decimal('100.00')
                precio_final = round(precio_base - descuento_monto, 2)
                motivo_desc = info_b.get('motivo', '')

        resultados.append({
            'id_producto': prod.id_producto,
            'nombre': prod.nombre,
            'descripcion': prod.descripcion or '',
            'precio_venta': precio_base,
            'id_categoria': cat_principal.id_categoria if cat_principal else None,
            'categoria_nombre': cat_principal.nombre if cat_principal else '',
            'categorias': [{'id_categoria': c.id_categoria, 'nombre': c.nombre} for c in categorias_objs],
            'id_marca': marca_principal.id_marca if marca_principal else None,
            'marca_nombre': marca_principal.nombre if marca_principal else '',
            'id_modelo': primer_modelo.id_modelo if primer_modelo else None,
            'modelo_nombre': modelo_display,
            'id_tipo_dispositivo': id_tipo_disp,
            'tipo_dispositivo_nombre': tipo_disp_nombre,
            'tipo_compatibilidad': prod.tipo_compatibilidad,
            'modelos_compatibles': nombres_modelos,
            'marcas_compatibles': nombres_marcas,
            'tipos_dispositivo_compatibles': nombres_tipos,
            'imagenes': imagenes_list,
            'stock_disponible': max(0, cant_stock),
            'en_stock': cant_stock > 0,
            'tiene_descuento': tiene_descuento,
            'porcentaje_descuento': porcentaje_desc,
            'precio_final': precio_final,
            'motivo_descuento': motivo_desc
        })

    return resultados


def obtener_productos_compatibles_con_equipo(
    *,
    id_modelo: Optional[int] = None,
    id_marca: Optional[int] = None,
    id_tipo_dispositivo: Optional[int] = None,
    categorias_ids: Optional[list] = None,
    solo_con_stock: bool = True,
    limite: int = 10
) -> list:
    """
    Retorna productos compatibles con un equipo siguiendo una rigurosa jerarquía:
    1. Prioridad 1: Coincidencia EXACTA con el modelo (modelos_compatibles).
    2. Prioridad 2: Coincidencia por MARCA completa (marcas_compatibles o marca de modelos_compatibles).
    3. Prioridad 3: Coincidencia por TIPO DE DISPOSITIVO / FORMATO (tipos_dispositivo_compatibles o modelos).
    4. Prioridad 4: Accesorios UNIVERSALES / GENÉRICOS (tipo_compatibilidad='UNIVERSAL').
    Optimizado con límite de evaluación para evitar consultas N+1 masivas de stock.
    """
    from django.db.models import Q
    from .models import Producto, TipoCompatibilidadProducto
    from inventory_app.selectors import obtener_stock_actual_producto

    base_qs = Producto.objects.filter(estado=True, apto_venta=True).prefetch_related(
        'categorias_detalle__id_categoria',
        'modelos_compatibles',
        'marcas_compatibles',
        'tipos_dispositivo_compatibles',
    )

    if categorias_ids:
        base_qs = base_qs.filter(categorias_detalle__id_categoria_id__in=categorias_ids).distinct()

    # 1. Búsqueda de Prioridad 1: Específicos del modelo
    productos_modelo = []
    if id_modelo:
        qs_modelo = base_qs.filter(modelos_compatibles__id_modelo=id_modelo).distinct()
        for p in qs_modelo:
            if not solo_con_stock or obtener_stock_actual_producto(p.id_producto) > 0:
                productos_modelo.append(p)
                if len(productos_modelo) >= limite:
                    break

    if productos_modelo:
        return productos_modelo

    # 2. Búsqueda de Prioridad 2: Compatibles con la marca
    productos_marca = []
    if id_marca:
        qs_marca = base_qs.filter(
            Q(marcas_compatibles__id_marca=id_marca) | Q(modelos_compatibles__id_marca_id=id_marca)
        ).distinct()
        for p in qs_marca:
            if not solo_con_stock or obtener_stock_actual_producto(p.id_producto) > 0:
                productos_marca.append(p)
                if len(productos_marca) >= limite:
                    break

    if productos_marca:
        return productos_marca

    # 3. Búsqueda de Prioridad 3: Por tipo de dispositivo
    productos_tipo = []
    if id_tipo_dispositivo:
        qs_tipo = base_qs.filter(
            Q(tipos_dispositivo_compatibles__id_tipo_dispositivo=id_tipo_dispositivo) |
            Q(modelos_compatibles__id_tipo_dispositivo_id=id_tipo_dispositivo)
        ).distinct()
        for p in qs_tipo:
            if not solo_con_stock or obtener_stock_actual_producto(p.id_producto) > 0:
                productos_tipo.append(p)
                if len(productos_tipo) >= limite:
                    break

    if productos_tipo:
        return productos_tipo

    # 4. Búsqueda de Prioridad 4: Universales
    productos_universales = []
    qs_univ = base_qs.filter(tipo_compatibilidad=TipoCompatibilidadProducto.UNIVERSAL).distinct()
    for p in qs_univ:
        if not solo_con_stock or obtener_stock_actual_producto(p.id_producto) > 0:
            productos_universales.append(p)
            if len(productos_universales) >= limite:
                break

    return productos_universales


def obtener_producto(id_producto: int) -> Producto:
    """
    CU-68: Recupera un producto específico para edición y consulta detallada.
    Optimizado con prefetch_related sobre las tablas normalizadas.
    Levanta Producto.DoesNotExist si no existe.
    """
    return Producto.objects.prefetch_related(
        'categorias_detalle__id_categoria',
        'imagenes',
        'modelos_compatibles_detalle__id_modelo__id_marca',
        'modelos_compatibles_detalle__id_modelo__id_tipo_dispositivo',
        'modelos_compatibles__id_marca',
        'modelos_compatibles__id_tipo_dispositivo',
        'marcas_compatibles_detalle__id_marca',
        'marcas_compatibles',
        'tipos_dispositivo_compatibles_detalle__id_tipo_dispositivo',
        'tipos_dispositivo_compatibles',
    ).get(id_producto=id_producto)

