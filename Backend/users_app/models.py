from django.db import models
from django.utils import timezone


class RolUsuario(models.Model):
    """
    Tabla de roles de usuario y sus descripciones.
    """
    id_rol = models.AutoField(
        primary_key=True, 
        help_text='Identificador único del rol.'
    )
    codigo = models.CharField(
        max_length=50,
        unique=True,
        db_index=True,
        help_text='Código semántico inmutable del rol (ej. ADMIN, TECNICO, CLIENTE).'
    )
    nombre_rol = models.CharField(
        max_length=100, 
        help_text='Nombre legible del rol asignado a usuarios.'
    )
    descripcion = models.CharField(
        max_length=1000, 
        null=True, 
        blank=True, 
        help_text='Detalle de funciones y permisos asociados al rol.'
    )

    class Meta:
        db_table = 'rol_usuario'


class Usuario(models.Model):
    """
    Tabla de usuarios del sistema.
    """
    id_usuario = models.AutoField(
        primary_key=True, 
        help_text='Identificador único del usuario.'
    )
    email = models.CharField(
        max_length=255, 
        unique=True, 
        help_text='Correo electrónico utilizado como contacto y autenticación.'
    )
    contrasena = models.CharField(
        max_length=255, 
        help_text='Clave encriptada para autenticarse.'
    )
    fecha_registro = models.DateField(
        help_text='Fecha en que el usuario se registró en el sistema.'
    )
    id_rol = models.ForeignKey(
        RolUsuario, 
        on_delete=models.RESTRICT, 
        db_column='id_rol', 
        help_text='Identificador único del rol.'
    )
    is_active = models.BooleanField(
        default=True, 
        help_text='Indica si la cuenta del usuario está activa y verificada.'
    )
    token_version = models.PositiveIntegerField(
        default=1,
        help_text='Versión de sesión JWT; se incrementa al cambiar contraseña para revocar tokens previos.'
    )

    @property
    def is_authenticated(self):
        """Requerido por Django REST Framework para verificaciones IsAuthenticated."""
        return True

    @property
    def is_anonymous(self):
        """Requerido por Django REST Framework para compatibilidad con auth."""
        return False

    class Meta:
        db_table = 'usuario'


class PerfilUsuario(models.Model):
    """
    Perfil detallado asociado a un usuario.
    """
    id_usuario = models.OneToOneField(
        Usuario, 
        on_delete=models.CASCADE, 
        primary_key=True, 
        db_column='id_usuario',
        help_text='Identificador único del usuario.'
    )
    dni = models.CharField(
        max_length=50, 
        null=True, 
        blank=True, 
        help_text='Documento para facturación tomado en la primera compra.'
    )
    telefono = models.CharField(
        max_length=50, 
        null=True, 
        blank=True, 
        help_text='Número telefónico principal del usuario.'
    )
    telefono_alt = models.CharField(
        max_length=50, 
        null=True, 
        blank=True, 
        help_text='Número telefónico alternativo del usuario.'
    )
    foto_perfil = models.CharField(
        max_length=500, 
        null=True, 
        blank=True, 
        help_text='URL a la imagen de perfil del usuario.'
    )
    nombre = models.CharField(
        max_length=100, 
        null=True, 
        blank=True, 
        help_text='Nombre real del usuario.'
    )
    apellido = models.CharField(
        max_length=100, 
        null=True, 
        blank=True, 
        help_text='Apellido real del usuario.'
    )

    class Meta:
        db_table = 'perfil_usuario'


class PreferenciasUsuario(models.Model):
    """
    Preferencias personales y de notificación del usuario.
    """
    id_usuario = models.OneToOneField(
        Usuario, 
        on_delete=models.CASCADE, 
        primary_key=True, 
        db_column='id_usuario',
        help_text='Identificador único del usuario.'
    )
    noti_c = models.BooleanField(
        help_text='Preferencia para recibir notificaciones por correo electrónico.'
    )
    noti_w = models.BooleanField(
        help_text='Preferencia para recibir notificaciones por WhatsApp.'
    )
    modo_oscuro = models.BooleanField(
        help_text='Preferencia visual de tema oscuro.'
    )

    class Meta:
        db_table = 'preferencias_usuario'


class TokenSeguridad(models.Model):
    """
    Tokens y códigos de seguridad para validaciones (activación de cuenta, recuperación, etc.).
    """
    TIPO_CHOICES = (
        ('ACTIVACION', 'Activación de cuenta'),
        ('RECUPERACION', 'Recuperación de contraseña'),
    )

    id_token = models.AutoField(
        primary_key=True,
        help_text='Identificador único del token.'
    )
    codigo = models.CharField(
        max_length=50,
        help_text='Código generado para validación.'
    )
    tipo = models.CharField(
        max_length=20,
        choices=TIPO_CHOICES,
        default='RECUPERACION',
        help_text='Propósito o contexto del token de seguridad.'
    )
    fecha_expiracion = models.DateTimeField(
        help_text='Fecha y hora exacta de expiración del token.'
    )
    utilizado = models.BooleanField(
        default=False,
        help_text='Indica si el token ya fue canjeado.'
    )
    creado_en = models.DateTimeField(
        default=timezone.now,
        help_text='Fecha y hora de generación del token.'
    )
    fecha_desbloq = models.DateTimeField(
        null=True,
        blank=True,
        help_text='Fecha y hora de desbloqueo por intentos.'
    )
    intentos_fallidos = models.PositiveSmallIntegerField(
        default=0,
        help_text='Cantidad de intentos fallidos acumulados al validar el código OTP.'
    )
    id_usuario = models.ForeignKey(
        Usuario,
        on_delete=models.CASCADE,
        db_column='id_usuario',
        related_name='tokens_seguridad',
        help_text='Identificador único del usuario.'
    )

    class Meta:
        db_table = 'token_seguridad'
        ordering = ['-creado_en']


class TokenRevocado(models.Model):
    """
    Lista negra persistente de JWT revocados en el servidor (logout y rotación de refresh tokens).
    """
    id_token_revocado = models.AutoField(
        primary_key=True,
        help_text='Identificador único del registro de token revocado.'
    )
    jti = models.CharField(
        max_length=64,
        unique=True,
        db_index=True,
        help_text='Identificador único (jti) del token JWT invalidado.'
    )
    tipo_token = models.CharField(
        max_length=20,
        default='refresh',
        help_text='Tipo de token JWT revocado (access o refresh).'
    )
    expira_en = models.DateTimeField(
        help_text='Fecha y hora de expiración original del token revocado.'
    )
    revocado_en = models.DateTimeField(
        default=timezone.now,
        help_text='Fecha y hora exacta de la revocación del token.'
    )
    id_usuario = models.ForeignKey(
        Usuario,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        db_column='id_usuario',
        related_name='tokens_revocados',
        help_text='Usuario titular del token revocado.'
    )

    class Meta:
        db_table = 'token_revocado'
        indexes = [
            models.Index(fields=['expira_en'], name='idx_token_rev_expira'),
        ]


