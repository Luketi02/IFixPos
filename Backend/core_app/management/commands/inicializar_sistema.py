from django.core.management.base import BaseCommand

from core_app.bootstrap import inicializar_datos_base_sistema


class Command(BaseCommand):
    help = (
        "Inicializa de forma idempotente todos los datos maestros necesarios "
        "para operar IFixPos (roles, cuentas base, medios de pago, configuraciones, "
        "geografía y taxonomías operativas)."
    )

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE("Verificando e inicializando datos maestros de IFixPos..."))
        resumen = inicializar_datos_base_sistema(registrar_log=True)

        self.stdout.write(
            self.style.SUCCESS(
                "Inicialización completada correctamente:\n"
                f"  - Roles creados: {resumen['roles_creados']}\n"
                f"  - Cuentas base creadas: {resumen['usuarios_creados']}\n"
                f"  - Medios de pago creados: {resumen['medios_pago_creados']} "
                f"({', '.join(resumen['medios_pago_nombres']) or 'ya existían'})\n"
                f"  - Configuraciones del sistema creadas: {resumen['configuraciones_creadas']}\n"
                f"  - Registros geográficos creados: {resumen['geografia_creada']}\n"
                f"  - Taxonomías operativas creadas: {resumen['taxonomias_creadas']}\n"
                f"  - Total de registros nuevos: {resumen['total_creados']}"
            )
        )
