from typing import Any
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from core_app.models import LogSistema
from .models import Marca, ModeloDispositivo, TipoDispositivo, Producto, CategoriaProducto
from .selectors import (
    obtener_marca_por_nombre,
    obtener_marca_por_id,
    obtener_marca,
    obtener_todas_marcas,
    obtener_tipo_dispositivo_por_id,
    obtener_tipo_dispositivo,
    obtener_categoria_producto,
    obtener_modelo_por_nombre_y_marca,
    obtener_modelo,
    filtrar_modelos
)

@transaction.atomic
def crear_o_reactivar_marca(
    *,
    usuario_admin: Any = None,
    nombre: str
) -> tuple[Marca, bool]:
    """
    CU-77: Registrar Marca.
    Crea una nueva marca o reactiva una existente si estaba inactiva.
    Invoca LogSistema para auditar la acción (Alta nueva o Reactivación).
    Retorna una tupla (instancia_marca, fue_creada).
    """
    nombre_limpio = str(nombre or '').strip()
    if not nombre_limpio:
        raise ValidationError("El nombre de la marca no puede estar vacío.")

    marca_existente = obtener_marca_por_nombre(nombre_limpio)
    email_admin = getattr(usuario_admin, 'email', str(usuario_admin)) if usuario_admin else 'Sistema'

    if marca_existente:
        if marca_existente.estado_activo:
            raise ValidationError("La marca ya se encuentra registrada y activa")
        else:
            marca_existente.estado_activo = True
            marca_existente.save(update_fields=['estado_activo'])

            LogSistema.objects.create(
                fecha_hora=timezone.now(),
                accion="Reactivación de Marca (CU-77)",
                detalle=f"Reactivación de marca '{marca_existente.nombre}' (ID: {marca_existente.id_marca}) por {email_admin}.",
                tipo="AUDITORIA_CATALOGO",
                modulo_origen="catalog_app",
                tabla_afectada="marca",
                id_registro_afectado=str(marca_existente.id_marca),
                id_usuario=usuario_admin if hasattr(usuario_admin, 'pk') else None
            )
            return marca_existente, False

    # Si no existe, la creamos como alta nueva
    nueva_marca = Marca.objects.create(
        nombre=nombre_limpio,
        estado_activo=True
    )

    LogSistema.objects.create(
        fecha_hora=timezone.now(),
        accion="Alta nueva de Marca (CU-77)",
        detalle=f"Alta nueva de marca '{nueva_marca.nombre}' (ID: {nueva_marca.id_marca}) por {email_admin}.",
        tipo="AUDITORIA_CATALOGO",
        modulo_origen="catalog_app",
        tabla_afectada="marca",
        id_registro_afectado=str(nueva_marca.id_marca),
        id_usuario=usuario_admin if hasattr(usuario_admin, 'pk') else None
    )

    return nueva_marca, True


@transaction.atomic
def cambiar_estado_marca(
    *,
    usuario_admin: Any,
    id_marca: int
) -> Marca:
    """
    CU-78: Cambiar Estado de Marca.
    Utiliza obtener_marca para recuperar la instancia.
    Invierte el valor del atributo estado_activo (de True a False, o de False a True).
    Guarda en la base de datos y genera el LogSistema documentando el cambio de estado.
    Retorna la marca modificada.
    """
    marca = obtener_marca(id_marca)
    marca.estado_activo = not marca.estado_activo
    marca.save(update_fields=['estado_activo'])

    operacion = "Habilitación (Activo)" if marca.estado_activo else "Inhabilitación (Soft Delete / Inactivo)"
    email_admin = getattr(usuario_admin, 'email', str(usuario_admin)) if usuario_admin else 'Sistema'

    LogSistema.objects.create(
        fecha_hora=timezone.now(),
        accion="Cambio de Estado de Marca (CU-78)",
        detalle=f"Cambio de estado de la marca '{marca.nombre}' (ID: {marca.id_marca}) a {operacion} por {email_admin}.",
        tipo="AUDITORIA_CATALOGO",
        modulo_origen="catalog_app",
        tabla_afectada="marca",
        id_registro_afectado=str(marca.id_marca),
        id_usuario=usuario_admin if hasattr(usuario_admin, 'pk') else None
    )

    return marca


@transaction.atomic
def crear_o_reactivar_modelo(
    *,
    usuario_ejecutor: Any = None,
    nombre: str,
    id_marca: int,
    id_tipo_dispositivo: int
) -> tuple[ModeloDispositivo, bool]:
    """
    CU-79: Registrar Modelo.
    Crea un nuevo modelo de dispositivo o reactiva uno existente si estaba inactivo.
    Audita en LogSistema identificando al usuario ejecutor.
    Retorna una tupla (instancia_modelo, fue_creado).
    """
    nombre_limpio = str(nombre or '').strip()
    if not nombre_limpio:
        raise ValidationError("El nombre del modelo no puede estar vacío.")

    marca = obtener_marca(id_marca)
    if not marca.estado_activo:
        raise ValidationError("La marca especificada no se encuentra activa.")

    tipo_dispositivo = obtener_tipo_dispositivo(id_tipo_dispositivo)
    if not tipo_dispositivo.estado_activo:
        raise ValidationError("El tipo de dispositivo especificado no se encuentra activo.")

    modelo_existente = obtener_modelo_por_nombre_y_marca(nombre_limpio, id_marca)
    email_ejecutor = getattr(usuario_ejecutor, 'email', str(usuario_ejecutor)) if usuario_ejecutor else 'Sistema'

    if modelo_existente:
        if modelo_existente.estado_activo:
            raise ValidationError("El modelo ya se encuentra registrado y activo para esta marca")
        else:
            modelo_existente.estado_activo = True
            modelo_existente.id_tipo_dispositivo = tipo_dispositivo
            modelo_existente.save(update_fields=['estado_activo', 'id_tipo_dispositivo'])

            LogSistema.objects.create(
                fecha_hora=timezone.now(),
                accion="Reactivación de Modelo (CU-79)",
                detalle=f"Reactivación de modelo '{modelo_existente.nombre}' (ID: {modelo_existente.id_modelo}) para marca '{marca.nombre}' por {email_ejecutor}.",
                tipo="AUDITORIA_CATALOGO",
                modulo_origen="catalog_app",
                tabla_afectada="modelo",
                id_registro_afectado=str(modelo_existente.id_modelo),
                id_usuario=usuario_ejecutor if hasattr(usuario_ejecutor, 'pk') else None
            )
            return modelo_existente, False

    # Si no existe, se crea como alta nueva
    nuevo_modelo = ModeloDispositivo.objects.create(
        nombre=nombre_limpio,
        id_marca=marca,
        id_tipo_dispositivo=tipo_dispositivo,
        estado_activo=True
    )

    LogSistema.objects.create(
        fecha_hora=timezone.now(),
        accion="Alta nueva de Modelo (CU-79)",
        detalle=f"Alta nueva de modelo '{nuevo_modelo.nombre}' (ID: {nuevo_modelo.id_modelo}) para marca '{marca.nombre}' por {email_ejecutor}.",
        tipo="AUDITORIA_CATALOGO",
        modulo_origen="catalog_app",
        tabla_afectada="modelo",
        id_registro_afectado=str(nuevo_modelo.id_modelo),
        id_usuario=usuario_ejecutor if hasattr(usuario_ejecutor, 'pk') else None
    )

    return nuevo_modelo, True


@transaction.atomic
def cambiar_estado_modelo(
    *,
    usuario_admin: Any,
    id_modelo: int
) -> ModeloDispositivo:
    """
    CU-80: Cambiar Estado de Modelo.
    Usa obtener_modelo para recuperar la instancia.
    Invierte el valor de estado_activo.
    Genera un LogSistema detallando el Soft Delete o Restauración.
    Retorna el modelo modificado.
    """
    modelo = obtener_modelo(id_modelo)
    modelo.estado_activo = not modelo.estado_activo
    modelo.save(update_fields=['estado_activo'])

    operacion = "Restauración (Activo)" if modelo.estado_activo else "Soft Delete (Inactivo)"
    email_admin = getattr(usuario_admin, 'email', str(usuario_admin)) if usuario_admin else 'Sistema'

    LogSistema.objects.create(
        fecha_hora=timezone.now(),
        accion="Cambio de Estado de Modelo (CU-80)",
        detalle=f"Cambio de estado del modelo '{modelo.nombre}' (ID: {modelo.id_modelo}) a {operacion} por {email_admin}.",
        tipo="AUDITORIA_CATALOGO",
        modulo_origen="catalog_app",
        tabla_afectada="modelo",
        id_registro_afectado=str(modelo.id_modelo),
        id_usuario=usuario_admin if hasattr(usuario_admin, 'pk') else None
    )

    return modelo


@transaction.atomic
def registrar_producto(
    *,
    usuario_admin: Any,
    datos_validados: dict
) -> Producto:
    """
    CU-12: Registrar Producto.
    Da de alta manualmente un nuevo producto en el catálogo e inicializa su stock en el inventario.
    Operación envuelta en @transaction.atomic.
    """
    from django.db import transaction
    from django.utils import timezone
    from catalog_app.models import Producto
    from inventory_app.models import Stock, MovimientoStock
    from core_app.models import LogSistema

    with transaction.atomic():
        # 1. Separar datos propios de Producto de los del Stock inicial
        nombre = datos_validados['nombre']
        categoria = datos_validados.get('categoria')
        if not categoria and datos_validados.get('id_categoria'):
            from catalog_app.models import CategoriaProducto
            categoria = CategoriaProducto.objects.get(id_categoria=datos_validados['id_categoria'])
        categorias_a_vincular = list(datos_validados.get('categorias') or [])
        if not categorias_a_vincular and categoria:
            categorias_a_vincular = [categoria]
        if not categoria and categorias_a_vincular:
            categoria = categorias_a_vincular[0]

        descripcion = datos_validados.get('descripcion') or ''
        precio_venta = datos_validados['precio_venta']
        apto_venta = datos_validados.get('apto_venta', False)
        apto_reparacion = datos_validados.get('apto_reparacion', False)
        apto_consumible = datos_validados.get('apto_consumible', False)
        modulo_automatico = datos_validados.get('modulo_automatico', False)

        stock_inicial = int(datos_validados.get('stock_inicial', 0) or 0)
        stock_minimo = int(datos_validados.get('stock_minimo', 0) or 0)

        marca = datos_validados.get('marca')
        modelo = datos_validados.get('modelo')
        if not marca and datos_validados.get('id_marca'):
            from catalog_app.models import Marca
            marca = Marca.objects.filter(id_marca=datos_validados['id_marca']).first()
        if not modelo and datos_validados.get('id_modelo'):
            from catalog_app.models import ModeloDispositivo
            modelo = ModeloDispositivo.objects.filter(id_modelo=datos_validados['id_modelo']).first()

        tipo_disp = datos_validados.get('tipo_dispositivo')
        if not tipo_disp and datos_validados.get('id_tipo_dispositivo'):
            from catalog_app.models import TipoDispositivo
            tipo_disp = TipoDispositivo.objects.filter(id_tipo_dispositivo=datos_validados['id_tipo_dispositivo']).first()

        imagen_principal = str(datos_validados.get('imagen_principal') or '').strip()
        imagenes = datos_validados.get('imagenes') or []

        # Manejo de compatibilidades normalizadas (N a M)
        tipo_compatibilidad = datos_validados.get('tipo_compatibilidad')
        es_universal = bool(datos_validados.get('es_universal', False))
        ids_modelos = list(datos_validados.get('ids_modelos_compatibles') or [])
        ids_marcas = list(datos_validados.get('ids_marcas_compatibles') or [])
        ids_tipos_disp = list(datos_validados.get('ids_tipos_dispositivo_compatibles') or [])

        if modelo and modelo.id_modelo not in ids_modelos:
            ids_modelos.insert(0, modelo.id_modelo)
        if marca and marca.id_marca not in ids_marcas:
            ids_marcas.insert(0, marca.id_marca)
        if tipo_disp and tipo_disp.id_tipo_dispositivo not in ids_tipos_disp:
            ids_tipos_disp.insert(0, tipo_disp.id_tipo_dispositivo)

        if not tipo_compatibilidad:
            if es_universal:
                tipo_compatibilidad = 'UNIVERSAL'
            elif len(ids_modelos) > 1:
                tipo_compatibilidad = 'MULTI_MODELO'
            elif ids_modelos:
                tipo_compatibilidad = 'MONO_MODELO'
            elif ids_marcas:
                tipo_compatibilidad = 'MARCAS'
            elif ids_tipos_disp:
                tipo_compatibilidad = 'TIPO_DISPOSITIVO'
            else:
                tipo_compatibilidad = 'UNIVERSAL'

        # 2. Crear y guardar el Producto (esquema normalizado)
        producto = Producto.objects.create(
            nombre=nombre,
            descripcion=descripcion,
            precio_venta=precio_venta,
            estado=True,
            apto_venta=apto_venta,
            apto_reparacion=apto_reparacion,
            apto_consumible=apto_consumible,
            modulo_automatico=modulo_automatico,
            tipo_compatibilidad=tipo_compatibilidad,
        )

        # 2.a Guardar compatibilidades en tablas intermedias según ámbito
        from catalog_app.models import (
            DetalleCompatibilidadProductoModelo,
            DetalleCompatibilidadProductoMarca,
            DetalleCompatibilidadProductoTipoDispositivo,
            ModeloDispositivo,
            Marca,
            TipoDispositivo,
        )
        if tipo_compatibilidad in ('MONO_MODELO', 'MULTI_MODELO') and ids_modelos:
            for mod_obj in ModeloDispositivo.objects.filter(id_modelo__in=ids_modelos):
                DetalleCompatibilidadProductoModelo.objects.get_or_create(
                    id_producto=producto,
                    id_modelo=mod_obj
                )
        elif tipo_compatibilidad == 'MARCAS' and ids_marcas:
            for mar_obj in Marca.objects.filter(id_marca__in=ids_marcas):
                DetalleCompatibilidadProductoMarca.objects.get_or_create(
                    id_producto=producto,
                    id_marca=mar_obj
                )
        elif tipo_compatibilidad == 'TIPO_DISPOSITIVO' and ids_tipos_disp:
            for tipo_obj in TipoDispositivo.objects.filter(id_tipo_dispositivo__in=ids_tipos_disp):
                DetalleCompatibilidadProductoTipoDispositivo.objects.get_or_create(
                    id_producto=producto,
                    id_tipo_dispositivo=tipo_obj
                )

        # 2.b Guardar relaciones en DetalleCategoriaProducto (N a M)
        from catalog_app.models import DetalleCategoriaProducto
        for cat_obj in categorias_a_vincular:
            DetalleCategoriaProducto.objects.get_or_create(
                id_producto=producto,
                id_categoria=cat_obj
            )

        # 2.c Guardar galería de imágenes (orden = 0 es la imagen principal)
        from catalog_app.models import ImagenProducto
        urls_galeria = []
        if imagen_principal:
            urls_galeria.append(imagen_principal)
        for u in imagenes:
            url_limpia = str(u or '').strip()
            if url_limpia and url_limpia not in urls_galeria:
                urls_galeria.append(url_limpia)

        for idx, url_img in enumerate(urls_galeria):
            ImagenProducto.objects.create(
                id_producto=producto,
                url_imagen=url_img,
                orden=idx
            )

        # 3. Crear entidad Stock asociada
        stock = Stock.objects.create(
            id_producto=producto,
            stock_minimo=stock_minimo
        )

        # 4. Asignar saldo inicial mediante MovimientoStock si stock_inicial > 0
        if stock_inicial > 0:
            MovimientoStock.objects.create(
                id_stock=stock,
                tipo_movimiento='ingreso',
                cantidad=stock_inicial,
                fecha=timezone.now().date(),
                motivo='Alta inicial de producto en inventario',
                uso_taller=False
            )

        # 5. Generar auditoría inmutable en LogSistema
        email_admin = getattr(usuario_admin, 'email', str(usuario_admin))
        cat_nombre_str = categoria.nombre if categoria else 'Sin categoría'
        LogSistema.objects.create(
            fecha_hora=timezone.now(),
            accion="Registrar Producto (CU-12)",
            detalle=(
                f"Alta del producto '{producto.nombre}' (ID: {producto.id_producto}) por {email_admin}. "
                f"Categoría: {cat_nombre_str}, Precio: ${precio_venta}, Stock Inicial: {stock_inicial}, "
                f"Stock Mínimo: {stock_minimo}."
            )[:1000],
            tipo="AUDITORIA_CATALOGO",
            modulo_origen="catalog_app",
            tabla_afectada="producto",
            id_registro_afectado=str(producto.id_producto),
            id_usuario=usuario_admin
        )

        # Propiedades auxiliares para formateo de salida
        producto.categoria_nombre = cat_nombre_str
        producto.stock_inicial = stock_inicial
        producto.stock_minimo = stock_minimo

        return producto


@transaction.atomic
def modificar_producto(
    *,
    usuario_admin: Any,
    id_producto: int,
    datos_validados: dict
) -> Producto:
    """
    CU-68: Modificar Producto.
    Permite al actor (Administrador) actualizar los atributos descriptivos, comerciales,
    marcas/modelos, imágenes y banderas de comportamiento operativo de un producto existente,
    así como el umbral de stock mínimo en el registro de stock asociado.
    Registra el evento de auditoría en LogSistema.
    """
    from django.core.exceptions import PermissionDenied, ObjectDoesNotExist
    from core_app.models import LogSistema
    from inventory_app.models import Stock
    from catalog_app.models import Producto, ImagenProducto

    # 1. Verificación de Seguridad Horizontal / Rol
    rol = getattr(usuario_admin, 'id_rol', None) or getattr(usuario_admin, 'rol', None)
    codigo_rol = (getattr(rol, 'codigo', '') or '').upper()
    if codigo_rol != 'ADMIN':
        raise PermissionDenied("Se requiere rol de Administrador para modificar productos.")

    # 2. Localizar producto existente
    try:
        producto = Producto.objects.select_for_update().get(id_producto=id_producto)
    except Producto.DoesNotExist:
        raise ObjectDoesNotExist(f"No existe el producto con ID {id_producto}.")

    # 3. Asignación de atributos principales
    categoria = datos_validados.get('categoria')
    marca = datos_validados.get('marca')
    modelo = datos_validados.get('modelo')
    tipo_disp = datos_validados.get('tipo_dispositivo')

    producto.nombre = datos_validados['nombre'].strip()
    producto.descripcion = (datos_validados.get('descripcion') or '').strip()
    producto.precio_venta = datos_validados['precio_venta']
    if 'estado' in datos_validados:
        producto.estado = bool(datos_validados['estado'])
    producto.apto_venta = bool(datos_validados.get('apto_venta', False))
    producto.apto_reparacion = bool(datos_validados.get('apto_reparacion', False))
    producto.apto_consumible = bool(datos_validados.get('apto_consumible', False))
    producto.modulo_automatico = bool(datos_validados.get('modulo_automatico', False))

    # Compatibilidad normalizada (N a M)
    tipo_comp = datos_validados.get('tipo_compatibilidad')
    es_universal = bool(datos_validados.get('es_universal', False))
    ids_modelos = list(datos_validados.get('ids_modelos_compatibles') or [])
    ids_marcas = list(datos_validados.get('ids_marcas_compatibles') or [])
    ids_tipos_disp = list(datos_validados.get('ids_tipos_dispositivo_compatibles') or [])

    if modelo and modelo.id_modelo not in ids_modelos:
        ids_modelos.insert(0, modelo.id_modelo)
    if marca and marca.id_marca not in ids_marcas:
        ids_marcas.insert(0, marca.id_marca)
    if tipo_disp and tipo_disp.id_tipo_dispositivo not in ids_tipos_disp:
        ids_tipos_disp.insert(0, tipo_disp.id_tipo_dispositivo)

    if not tipo_comp:
        if es_universal:
            tipo_comp = 'UNIVERSAL'
        elif len(ids_modelos) > 1:
            tipo_comp = 'MULTI_MODELO'
        elif ids_modelos:
            tipo_comp = 'MONO_MODELO'
        elif ids_marcas:
            tipo_comp = 'MARCAS'
        elif ids_tipos_disp:
            tipo_comp = 'TIPO_DISPOSITIVO'
        else:
            tipo_comp = 'UNIVERSAL'

    producto.tipo_compatibilidad = tipo_comp
    producto.save()

    # Sincronizar tablas intermedias de compatibilidad según el ámbito vigente
    from catalog_app.models import (
        DetalleCompatibilidadProductoModelo,
        DetalleCompatibilidadProductoMarca,
        DetalleCompatibilidadProductoTipoDispositivo,
        ModeloDispositivo,
        Marca,
        TipoDispositivo,
    )
    if tipo_comp in ('MONO_MODELO', 'MULTI_MODELO'):
        DetalleCompatibilidadProductoModelo.objects.filter(id_producto=producto).exclude(
            id_modelo__id_modelo__in=ids_modelos
        ).delete()
        for mod_obj in ModeloDispositivo.objects.filter(id_modelo__in=ids_modelos):
            DetalleCompatibilidadProductoModelo.objects.get_or_create(id_producto=producto, id_modelo=mod_obj)
        DetalleCompatibilidadProductoMarca.objects.filter(id_producto=producto).delete()
        DetalleCompatibilidadProductoTipoDispositivo.objects.filter(id_producto=producto).delete()
    elif tipo_comp == 'MARCAS':
        DetalleCompatibilidadProductoMarca.objects.filter(id_producto=producto).exclude(
            id_marca__id_marca__in=ids_marcas
        ).delete()
        for mar_obj in Marca.objects.filter(id_marca__in=ids_marcas):
            DetalleCompatibilidadProductoMarca.objects.get_or_create(id_producto=producto, id_marca=mar_obj)
        DetalleCompatibilidadProductoModelo.objects.filter(id_producto=producto).delete()
        DetalleCompatibilidadProductoTipoDispositivo.objects.filter(id_producto=producto).delete()
    elif tipo_comp == 'TIPO_DISPOSITIVO':
        DetalleCompatibilidadProductoTipoDispositivo.objects.filter(id_producto=producto).exclude(
            id_tipo_dispositivo__id_tipo_dispositivo__in=ids_tipos_disp
        ).delete()
        for tipo_obj in TipoDispositivo.objects.filter(id_tipo_dispositivo__in=ids_tipos_disp):
            DetalleCompatibilidadProductoTipoDispositivo.objects.get_or_create(
                id_producto=producto,
                id_tipo_dispositivo=tipo_obj
            )
        DetalleCompatibilidadProductoModelo.objects.filter(id_producto=producto).delete()
        DetalleCompatibilidadProductoMarca.objects.filter(id_producto=producto).delete()
    else:
        # UNIVERSAL: limpiar compatibilidades específicas
        DetalleCompatibilidadProductoModelo.objects.filter(id_producto=producto).delete()
        DetalleCompatibilidadProductoMarca.objects.filter(id_producto=producto).delete()
        DetalleCompatibilidadProductoTipoDispositivo.objects.filter(id_producto=producto).delete()

    # 3.b Sincronizar categorías en DetalleCategoriaProducto (N a M)
    categorias_a_vincular = datos_validados.get('categorias')
    if not categorias_a_vincular and categoria:
        categorias_a_vincular = [categoria]

    if categorias_a_vincular is not None:
        from catalog_app.models import DetalleCategoriaProducto
        DetalleCategoriaProducto.objects.filter(id_producto=producto).exclude(id_categoria__in=categorias_a_vincular).delete()
        for cat_obj in categorias_a_vincular:
            DetalleCategoriaProducto.objects.get_or_create(
                id_producto=producto,
                id_categoria=cat_obj
            )

    # 4. Actualizar galería en ImagenProducto (orden = 0 es la imagen principal)
    imagen_principal = (datos_validados.get('imagen_principal') or '').strip()
    imagenes = datos_validados.get('imagenes') or []
    if 'imagenes' in datos_validados or 'imagen_principal' in datos_validados:
        urls_galeria = []
        if imagen_principal:
            urls_galeria.append(imagen_principal)
        for u in imagenes:
            url_limpia = str(u or '').strip()
            if url_limpia and url_limpia not in urls_galeria:
                urls_galeria.append(url_limpia)

        ImagenProducto.objects.filter(id_producto=producto).delete()
        for idx, url_img in enumerate(urls_galeria):
            ImagenProducto.objects.create(
                id_producto=producto,
                url_imagen=url_img,
                orden=idx
            )

    # 5. Actualizar stock mínimo si se provee
    stock_minimo = datos_validados.get('stock_minimo')
    if stock_minimo is not None:
        stock = Stock.objects.filter(id_producto=producto).first()
        if stock:
            stock.stock_minimo = int(stock_minimo)
            stock.save(update_fields=['stock_minimo'])
        else:
            Stock.objects.create(
                id_producto=producto,
                stock_minimo=int(stock_minimo)
            )

    # 6. Auditoría inmutable en LogSistema
    email_admin = getattr(usuario_admin, 'email', str(usuario_admin))
    if categoria:
        cat_nombre_log = categoria.nombre
    else:
        primer_det_cat = producto.categorias_detalle.select_related('id_categoria').first()
        cat_nombre_log = primer_det_cat.id_categoria.nombre if primer_det_cat else 'Sin categoría'

    LogSistema.objects.create(
        fecha_hora=timezone.now(),
        accion="Modificar Producto (CU-68)",
        detalle=(
            f"Modificación del producto '{producto.nombre}' (ID: {producto.id_producto}) por {email_admin}. "
            f"Categoría: {cat_nombre_log}, "
            f"Precio: ${producto.precio_venta}, Stock Mínimo: {stock_minimo}."
        )[:1000],
        tipo="AUDITORIA_CATALOGO",
        modulo_origen="catalog_app",
        tabla_afectada="producto",
        id_registro_afectado=str(producto.id_producto),
        id_usuario=usuario_admin
    )

    # Propiedades auxiliares para formateo de salida
    producto.stock_minimo_calculado = stock_minimo

    return producto


@transaction.atomic
def crear_tipo_dispositivo(*, usuario_admin: Any, nombre: str) -> TipoDispositivo:
    """
    CU-65: Crear Tipo de Dispositivo.
    Instancia un nuevo TipoDispositivo con el nombre provisto, fuerza estado_activo=True,
    guarda en BD y crea un LogSistema de auditoría.
    """
    nombre_limpio = str(nombre or '').strip()

    tipo_dispositivo = TipoDispositivo.objects.create(
        nombre=nombre_limpio,
        estado_activo=True
    )

    email_admin = getattr(usuario_admin, 'email', str(usuario_admin))
    LogSistema.objects.create(
        fecha_hora=timezone.now(),
        accion="Alta de Tipo de Dispositivo",
        detalle=f"Alta del tipo de dispositivo '{tipo_dispositivo.nombre}' (ID: {tipo_dispositivo.id_tipo_dispositivo}) por {email_admin}.",
        tipo="AUDITORIA_CATALOGO",
        modulo_origen="catalog_app",
        tabla_afectada="tipo_dispositivo",
        id_registro_afectado=str(tipo_dispositivo.id_tipo_dispositivo),
        id_usuario=usuario_admin
    )

    return tipo_dispositivo


@transaction.atomic
def cambiar_estado_tipo_dispositivo(*, usuario_admin: Any, id_tipo: int) -> TipoDispositivo:
    """
    CU-66: Cambiar Estado de Tipo de Dispositivo.
    Recupera el tipo de dispositivo por su ID, invierte el valor de estado_activo,
    guarda en BD y crea un LogSistema documentando el cambio de estado (Soft Delete o Restauración).
    """
    tipo_dispositivo = obtener_tipo_dispositivo(id_tipo)

    # Invertir el valor booleano
    tipo_dispositivo.estado_activo = not tipo_dispositivo.estado_activo
    tipo_dispositivo.save(update_fields=['estado_activo'])

    operacion = "Restauración (Activo)" if tipo_dispositivo.estado_activo else "Soft Delete (Inactivo)"
    email_admin = getattr(usuario_admin, 'email', str(usuario_admin))
    LogSistema.objects.create(
        fecha_hora=timezone.now(),
        accion="Cambio de Estado de Tipo de Dispositivo",
        detalle=f"Cambio de estado del tipo de dispositivo '{tipo_dispositivo.nombre}' (ID: {tipo_dispositivo.id_tipo_dispositivo}) a {operacion} por {email_admin}.",
        tipo="AUDITORIA_CATALOGO",
        modulo_origen="catalog_app",
        tabla_afectada="tipo_dispositivo",
        id_registro_afectado=str(tipo_dispositivo.id_tipo_dispositivo),
        id_usuario=usuario_admin
    )

    return tipo_dispositivo


@transaction.atomic
def crear_categoria_producto(
    *,
    usuario_admin: Any,
    nombre: str,
    descripcion: str = ""
) -> CategoriaProducto:
    """
    CU-29: Agregar Categoría de Producto.
    Instancia y guarda una nueva CategoriaProducto asignando estado_activo = True por defecto,
    generando una traza de auditoría en LogSistema.
    """
    nombre_limpio = str(nombre or '').strip()
    descripcion_limpia = str(descripcion or '').strip()

    categoria = CategoriaProducto.objects.create(
        nombre=nombre_limpio,
        descripcion=descripcion_limpia,
        estado=True
    )

    email_admin = getattr(usuario_admin, 'email', str(usuario_admin))
    LogSistema.objects.create(
        fecha_hora=timezone.now(),
        accion="Alta de Categoría de Producto (CU-29)",
        detalle=f"Alta de categoría '{categoria.nombre}' (ID: {categoria.id_categoria}) por {email_admin}.",
        tipo="AUDITORIA_CATALOGO",
        modulo_origen="catalog_app",
        tabla_afectada="categoria_producto",
        id_registro_afectado=str(categoria.id_categoria),
        id_usuario=usuario_admin
    )

    return categoria


@transaction.atomic
def cambiar_estado_categoria_producto(
    *,
    usuario_admin: Any,
    id_categoria: int
) -> CategoriaProducto:
    """
    CU-30: Cambiar Estado de Categoría de Producto.
    Recupera la categoría por su ID, invierte el valor de estado_activo (True a False, o viceversa),
    guarda en base de datos y genera el LogSistema documentando la habilitación o inhabilitación lógica.
    """
    categoria = obtener_categoria_producto(id_categoria)

    # Invertir el valor de estado
    categoria.estado = not categoria.estado
    categoria.save(update_fields=['estado'])

    operacion = "Habilitación (Activo)" if categoria.estado else "Inhabilitación lógica (Soft Delete)"
    email_admin = getattr(usuario_admin, 'email', str(usuario_admin))

    LogSistema.objects.create(
        fecha_hora=timezone.now(),
        accion="Cambio de Estado de Categoría de Producto (CU-30)",
        detalle=f"Cambio de estado de categoría '{categoria.nombre}' (ID: {categoria.id_categoria}) a {operacion} por {email_admin}.",
        tipo="AUDITORIA_CATALOGO",
        modulo_origen="catalog_app",
        tabla_afectada="categoria_producto",
        id_registro_afectado=str(categoria.id_categoria),
        id_usuario=usuario_admin
    )

    return categoria


@transaction.atomic
def crear_producto_desde_compra_directa(
    *,
    usuario_admin: Any,
    nombre: str,
    descripcion: str = '',
    precio_costo: Any = None,
    cantidad: int = 1
) -> Producto:
    """
    CU-31 (Extensión a CU-12/13): Alta de Producto en Inventario desde Compra Directa.
    Crea el producto en el catálogo e inicializa su stock con un MovimientoStock de tipo 'compra'.
    """
    from decimal import Decimal
    from catalog_app.models import Producto, CategoriaProducto, DetalleCategoriaProducto
    from inventory_app.models import Stock, MovimientoStock
    from core_app.models import LogSistema

    # Obtener o crear categoría general para compras directas
    categoria, _ = CategoriaProducto.objects.get_or_create(
        nombre='Compras Directas',
        defaults={
            'descripcion': 'Categoría para artículos e insumos ingresados por compras directas',
            'estado': True
        }
    )

    # Determinar precio de venta estimado
    precio_base = Decimal(str(precio_costo)) if precio_costo and Decimal(str(precio_costo)) > 0 else Decimal('1.00')
    precio_venta = (precio_base * Decimal('1.30')).quantize(Decimal('0.01'))

    producto = Producto.objects.create(
        nombre=str(nombre or 'Artículo Compra Directa')[:255],
        descripcion=str(descripcion or '')[:1000],
        precio_venta=precio_venta,
        estado=True,
        apto_venta=True,
        apto_reparacion=True,
        apto_consumible=True,
        modulo_automatico=False
    )

    DetalleCategoriaProducto.objects.get_or_create(
        id_producto=producto,
        id_categoria=categoria
    )

    stock = Stock.objects.create(
        id_producto=producto,
        stock_minimo=0
    )

    cant = int(cantidad or 0)
    if cant > 0:
        MovimientoStock.objects.create(
            id_stock=stock,
            tipo_movimiento='compra',
            cantidad=cant,
            fecha=timezone.now().date(),
            motivo=f"Ingreso inicial por Compra Directa #{producto.id_producto} - {producto.nombre[:50]}",
            uso_taller=False
        )

    email_admin = getattr(usuario_admin, 'email', str(usuario_admin))
    LogSistema.objects.create(
        fecha_hora=timezone.now(),
        accion="Alta de Producto por Compra Directa (CU-31)",
        detalle=(
            f"Se generó el producto '{producto.nombre}' (ID: {producto.id_producto}) "
            f"con {cant} unidades por compra directa registrada por {email_admin}."
        )[:1000],
        tipo="ADMINISTRACION",
        modulo_origen="catalog_app",
        tabla_afectada="producto",
        id_registro_afectado=str(producto.id_producto),
        id_usuario=usuario_admin if hasattr(usuario_admin, 'pk') else None
    )

    return producto

