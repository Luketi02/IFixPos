from rest_framework import serializers
from catalog_app.models import Producto


class ProductoStockOutputSerializer(serializers.ModelSerializer):
    """
    Serializador de salida para el inventario de productos y su stock disponible (CU-35).
    """
    imagenes = serializers.SerializerMethodField()
    id_categoria = serializers.SerializerMethodField()
    categoria = serializers.SerializerMethodField()
    id_marca = serializers.SerializerMethodField()
    marca = serializers.SerializerMethodField()
    id_modelo = serializers.SerializerMethodField()
    modelo = serializers.SerializerMethodField()
    id_tipo_dispositivo = serializers.SerializerMethodField()
    tipo_dispositivo = serializers.SerializerMethodField()
    id_stock = serializers.IntegerField(read_only=True, default=None)
    stock_minimo = serializers.IntegerField(read_only=True, default=0)
    cantidad_actual = serializers.IntegerField(read_only=True, default=0)
    nivel_stock = serializers.SerializerMethodField()
    categorias = serializers.SerializerMethodField()
    ids_categorias = serializers.SerializerMethodField()
    tipo_compatibilidad = serializers.CharField(read_only=True)
    modelos_compatibles = serializers.SerializerMethodField()
    marcas_compatibles = serializers.SerializerMethodField()
    tipos_dispositivo_compatibles = serializers.SerializerMethodField()
    ids_tipos_dispositivo_compatibles = serializers.SerializerMethodField()

    class Meta:
        model = Producto
        fields = [
            'id_producto',
            'nombre',
            'descripcion',
            'precio_venta',
            'estado',
            'apto_venta',
            'apto_reparacion',
            'apto_consumible',
            'modulo_automatico',
            'imagenes',
            'id_categoria',
            'categoria',
            'categorias',
            'ids_categorias',
            'id_marca',
            'marca',
            'id_modelo',
            'modelo',
            'id_tipo_dispositivo',
            'tipo_dispositivo',
            'tipo_compatibilidad',
            'modelos_compatibles',
            'marcas_compatibles',
            'tipos_dispositivo_compatibles',
            'ids_tipos_dispositivo_compatibles',
            'id_stock',
            'stock_minimo',
            'cantidad_actual',
            'nivel_stock',
        ]

    def _primer_modelo(self, obj):
        if hasattr(obj, 'modelos_compatibles_detalle'):
            detalles = list(obj.modelos_compatibles_detalle.all())
            if detalles:
                return detalles[0].id_modelo
        return None

    def get_imagenes(self, obj):
        if hasattr(obj, 'imagenes'):
            return [img.url_imagen for img in obj.imagenes.all()]
        return []

    def get_imagen_principal(self, obj):
        imgs = self.get_imagenes(obj)
        return imgs[0] if imgs else None

    def get_categorias(self, obj):
        if hasattr(obj, 'categorias_detalle'):
            detalles = list(obj.categorias_detalle.all())
            if detalles:
                return [{'id_categoria': d.id_categoria_id, 'nombre': d.id_categoria.nombre} for d in detalles]
        return []

    def get_ids_categorias(self, obj):
        return [c['id_categoria'] for c in self.get_categorias(obj)]

    def get_id_categoria(self, obj):
        cats = self.get_categorias(obj)
        return cats[0]['id_categoria'] if cats else None

    def get_categoria(self, obj):
        cats = self.get_categorias(obj)
        return cats[0]['nombre'] if cats else ''

    def get_id_modelo(self, obj):
        mod = self._primer_modelo(obj)
        return mod.id_modelo if mod else None

    def get_modelo(self, obj):
        mod = self._primer_modelo(obj)
        return mod.nombre if mod else ''

    def get_id_marca(self, obj):
        mod = self._primer_modelo(obj)
        if mod and mod.id_marca_id:
            return mod.id_marca_id
        marcas = self.get_marcas_compatibles(obj)
        return marcas[0]['id_marca'] if marcas else None

    def get_marca(self, obj):
        mod = self._primer_modelo(obj)
        if mod and mod.id_marca:
            return mod.id_marca.nombre
        marcas = self.get_marcas_compatibles(obj)
        return marcas[0]['nombre'] if marcas else ''

    def get_id_tipo_dispositivo(self, obj):
        tipos = self.get_tipos_dispositivo_compatibles(obj)
        if tipos:
            return tipos[0]['id_tipo_dispositivo']
        mod = self._primer_modelo(obj)
        return mod.id_tipo_dispositivo_id if mod else None

    def get_tipo_dispositivo(self, obj):
        tipos = self.get_tipos_dispositivo_compatibles(obj)
        if tipos:
            return tipos[0]['nombre']
        mod = self._primer_modelo(obj)
        return mod.id_tipo_dispositivo.nombre if (mod and mod.id_tipo_dispositivo) else ''

    def get_nivel_stock(self, obj) -> str:
        cant = getattr(obj, 'cantidad_actual', 0) or 0
        minimo = getattr(obj, 'stock_minimo', 0) or 0
        if cant <= 0:
            return 'Crítico / Agotado'
        elif cant <= minimo:
            return 'Alerta de Mínimo'
        return 'Normal'

    def get_modelos_compatibles(self, obj):
        if hasattr(obj, 'modelos_compatibles_detalle'):
            detalles = list(obj.modelos_compatibles_detalle.all())
            if detalles:
                return [{'id_modelo': d.id_modelo_id, 'nombre': d.id_modelo.nombre} for d in detalles]
        return []

    def get_marcas_compatibles(self, obj):
        if hasattr(obj, 'marcas_compatibles_detalle'):
            detalles = list(obj.marcas_compatibles_detalle.all())
            if detalles:
                return [{'id_marca': d.id_marca_id, 'nombre': d.id_marca.nombre} for d in detalles]
        mod = self._primer_modelo(obj)
        if mod and mod.id_marca:
            return [{'id_marca': mod.id_marca.id_marca, 'nombre': mod.id_marca.nombre}]
        return []

    def get_tipos_dispositivo_compatibles(self, obj):
        if hasattr(obj, 'tipos_dispositivo_compatibles_detalle'):
            detalles = list(obj.tipos_dispositivo_compatibles_detalle.all())
            if detalles:
                return [
                    {'id_tipo_dispositivo': d.id_tipo_dispositivo_id, 'nombre': d.id_tipo_dispositivo.nombre}
                    for d in detalles
                ]
        return []

    def get_ids_tipos_dispositivo_compatibles(self, obj):
        return [t['id_tipo_dispositivo'] for t in self.get_tipos_dispositivo_compatibles(obj)]


class ActualizarStockInputSerializer(serializers.Serializer):
    """
    La Aduana para el ajuste manual de inventario (CU-13).
    """
    id_producto = serializers.IntegerField(
        required=True,
        error_messages={'required': 'El ID del producto es obligatorio.'}
    )
    tipo_operacion = serializers.ChoiceField(
        choices=['INGRESO', 'EGRESO', 'ingreso', 'egreso'],
        required=True,
        error_messages={
            'required': 'El tipo de operación es obligatorio (INGRESO o EGRESO).',
            'invalid_choice': 'Operación inválida. Debe ser INGRESO o EGRESO.'
        }
    )
    cantidad = serializers.IntegerField(
        required=True,
        min_value=1,
        error_messages={
            'required': 'La cantidad es obligatoria.',
            'min_value': 'La cantidad debe ser estrictamente mayor a cero.'
        }
    )
    motivo = serializers.CharField(
        max_length=500,
        required=True,
        allow_blank=False,
        error_messages={
            'required': 'El motivo de la actualización es obligatorio.',
            'blank': 'El motivo no puede estar vacío.'
        }
    )
    usado_taller = serializers.BooleanField(
        required=False,
        default=False
    )

    def validate_motivo(self, value):
        val = str(value or '').strip()
        if not val:
            raise serializers.ValidationError('El motivo de la actualización no puede estar vacío.')
        return val

    def validate(self, attrs):
        from catalog_app.models import Producto

        # Normalizar tipo de operación a mayúsculas
        operacion = str(attrs.get('tipo_operacion') or '').strip().upper()
        attrs['tipo_operacion'] = operacion

        # Validar existencia de Producto
        id_prod = attrs.get('id_producto')
        try:
            prod = Producto.objects.get(id_producto=id_prod)
            attrs['producto'] = prod
        except Producto.DoesNotExist:
            raise serializers.ValidationError({'id_producto': 'El producto especificado no existe.'})

        return attrs


class ActualizarStockOutputSerializer(serializers.Serializer):
    """Serializador de salida tras el ajuste manual de stock."""
    id_stock = serializers.IntegerField()
    id_producto = serializers.IntegerField(source='id_producto_id')
    producto_nombre = serializers.CharField()
    tipo_operacion = serializers.CharField()
    cantidad = serializers.IntegerField()
    stock_anterior = serializers.IntegerField()
    stock_nuevo = serializers.IntegerField()
    motivo = serializers.CharField()
    usado_taller = serializers.BooleanField()
    fecha = serializers.DateField()


class FiltrarStockInputSerializer(serializers.Serializer):
    """CU-35: Valida los parámetros de consulta del filtrado de stock (reemplaza el acceso crudo a query_params)."""
    buscar = serializers.CharField(required=False, allow_blank=True, max_length=100)
    texto_busqueda = serializers.CharField(required=False, allow_blank=True, max_length=100)
    nivel_stock = serializers.CharField(required=False, allow_blank=True, max_length=30)
    nivel = serializers.CharField(required=False, allow_blank=True, max_length=30)
    id_categoria = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    id_proveedor = serializers.CharField(required=False, allow_blank=True, max_length=30)
    cuit_prov = serializers.CharField(required=False, allow_blank=True, max_length=30)
    proposito = serializers.CharField(required=False, allow_blank=True, max_length=30)
    tipo_compatibilidad = serializers.CharField(required=False, allow_blank=True, max_length=30)

    def validate(self, attrs):
        # Unifica alias para que la vista consuma claves canónicas
        return {
            'texto_busqueda': attrs.get('buscar') or attrs.get('texto_busqueda') or None,
            'nivel_stock': attrs.get('nivel_stock') or attrs.get('nivel') or None,
            'id_categoria': attrs.get('id_categoria'),
            'id_proveedor': attrs.get('id_proveedor') or attrs.get('cuit_prov') or None,
            'proposito': attrs.get('proposito') or None,
            'tipo_compatibilidad': attrs.get('tipo_compatibilidad') or None,
        }
