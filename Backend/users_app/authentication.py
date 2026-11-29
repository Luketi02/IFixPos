import jwt
from django.conf import settings
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework import exceptions
from users_app.models import Usuario, TokenRevocado


class JWTAuthentication(BaseAuthentication):
    """
    Autenticación personalizada para tokens JWT emitidos por IFixPos.
    Lee el header 'Authorization: Bearer <token>', valida la firma HS256,
    verifica el tipo de token ('access'), la versión de sesión del usuario
    y comprueba que el jti no figure en la lista negra persistente (TokenRevocado).
    """
    def authenticate(self, request):
        auth_header = get_authorization_header(request).decode('utf-8')

        if not auth_header:
            return None

        parts = auth_header.split()
        if len(parts) != 2 or parts[0].lower() != 'bearer':
            return None

        token = parts[1]

        try:
            payload = jwt.decode(token, settings.SECRET_KEY, algorithms=['HS256'])
        except jwt.ExpiredSignatureError:
            raise exceptions.AuthenticationFailed('El token de autenticación ha expirado.')
        except jwt.InvalidTokenError:
            raise exceptions.AuthenticationFailed('Token de autenticación inválido.')

        # Impedir que un Refresh Token sea usado como Access Token
        token_type = payload.get('token_type')
        if token_type and token_type != 'access':
            raise exceptions.AuthenticationFailed('Tipo de token inválido para autenticación de acceso.')

        # Validar lista negra en servidor (logout / revocación)
        jti = payload.get('jti')
        if jti and TokenRevocado.objects.filter(jti=jti).exists():
            raise exceptions.AuthenticationFailed('La sesión fue cerrada o el token ha sido revocado.')

        id_usuario = payload.get('id_usuario')
        if not id_usuario:
            raise exceptions.AuthenticationFailed('El token no contiene un identificador de usuario válido.')

        try:
            usuario = Usuario.objects.select_related('id_rol').get(id_usuario=id_usuario, is_active=True)
        except Usuario.DoesNotExist:
            raise exceptions.AuthenticationFailed('Usuario no encontrado o cuenta inactiva.')

        # Validar versión de sesión (invalida tokens previos tras cambio/restablecimiento de contraseña)
        token_version = payload.get('token_version')
        if token_version is not None and int(token_version) != int(usuario.token_version):
            raise exceptions.AuthenticationFailed('La sesión ha sido invalidada por un cambio de credenciales.')

        return (usuario, token)
