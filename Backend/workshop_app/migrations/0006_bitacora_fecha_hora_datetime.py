from datetime import date, datetime, time
from django.db import migrations, models
from django.utils import timezone


def migrar_fecha_hora_a_datetime(apps, schema_editor):
    """
    Combina la fecha de la Reparacion (fecha_entrega en eventos de cierre/entrega,
    o fecha_inicio en el resto) con la hora exacta previamente almacenada en
    BitacoraReparacion.fecha_hora (TimeField), preservando el 100% de las bitácoras.
    """
    BitacoraReparacion = apps.get_model('workshop_app', 'BitacoraReparacion')
    tz_actual = timezone.get_current_timezone()

    for bitacora in BitacoraReparacion.objects.select_related('id_reparacion').all():
        rep = bitacora.id_reparacion
        hora_orig = bitacora.fecha_hora

        if isinstance(hora_orig, datetime):
            dt_final = hora_orig
            if timezone.is_naive(dt_final):
                dt_final = timezone.make_aware(dt_final, tz_actual)
        else:
            if not isinstance(hora_orig, time):
                hora_orig = time(0, 0, 0)

            fecha_base = None
            if rep is not None:
                # Si corresponde a entrega física y existe fecha_entrega, priorizarla
                if bitacora.estado_alcanzado == 7 and getattr(rep, 'fecha_entrega', None):
                    fecha_base = rep.fecha_entrega
                elif getattr(rep, 'fecha_inicio', None):
                    fecha_base = rep.fecha_inicio
            if not fecha_base:
                fecha_base = date.today()

            dt_naive = datetime.combine(fecha_base, hora_orig)
            dt_final = timezone.make_aware(dt_naive, tz_actual)

        bitacora.fecha_hora_dt = dt_final
        bitacora.save(update_fields=['fecha_hora_dt'])


def revertir_datetime_a_time(apps, schema_editor):
    BitacoraReparacion = apps.get_model('workshop_app', 'BitacoraReparacion')
    for bitacora in BitacoraReparacion.objects.all():
        if bitacora.fecha_hora_dt:
            dt_local = (
                timezone.localtime(bitacora.fecha_hora_dt)
                if timezone.is_aware(bitacora.fecha_hora_dt)
                else bitacora.fecha_hora_dt
            )
            bitacora.fecha_hora = dt_local.time()
            bitacora.save(update_fields=['fecha_hora'])


class Migration(migrations.Migration):

    dependencies = [
        ('workshop_app', '0005_reparacion_idx_reparacion_etapa_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='bitacorareparacion',
            name='fecha_hora_dt',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.RunPython(migrar_fecha_hora_a_datetime, revertir_datetime_a_time),
        migrations.RemoveField(
            model_name='bitacorareparacion',
            name='fecha_hora',
        ),
        migrations.RenameField(
            model_name='bitacorareparacion',
            old_name='fecha_hora_dt',
            new_name='fecha_hora',
        ),
        migrations.AlterField(
            model_name='bitacorareparacion',
            name='fecha_hora',
            field=models.DateTimeField(
                default=timezone.now,
                help_text='Fecha y hora exacta del cambio registrado.'
            ),
        ),
    ]
