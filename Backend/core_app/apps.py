from django.apps import AppConfig
from django.db.models.signals import post_migrate


def _ejecutar_bootstrap_post_migrate(sender, **kwargs):
    """
    Hook oficial de Django disparado tras finalizar `python manage.py migrate`.
    Asegura que en la primera inicialización del sistema todos los datos maestros
    (roles, usuarios base, medios de pago, configuraciones, geografía y taxonomías)
    queden cargados automáticamente en la base de datos.
    """
    from core_app.bootstrap import (
        es_entorno_pruebas,
        _tablas_requeridas_disponibles,
        inicializar_datos_base_sistema,
    )

    if es_entorno_pruebas():
        return
    if not _tablas_requeridas_disponibles():
        return

    inicializar_datos_base_sistema(registrar_log=True)


class CoreAppConfig(AppConfig):
    name = 'core_app'

    def ready(self):
        post_migrate.connect(_ejecutar_bootstrap_post_migrate, sender=self)
