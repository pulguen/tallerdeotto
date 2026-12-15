from pathlib import Path
from tempfile import NamedTemporaryFile

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "Verifica que MEDIA_ROOT exista y tenga permisos reales de escritura."

    def handle(self, *args, **options):
        if not settings.MEDIA_ROOT:
            raise CommandError("MEDIA_ROOT no está configurado.")

        try:
            media_root = Path(settings.MEDIA_ROOT)
            media_root.mkdir(parents=True, exist_ok=True)
            with NamedTemporaryFile(dir=media_root, prefix=".media_write_test_") as probe:
                probe.write(b"ok")
                probe.seek(0)
                if probe.read() != b"ok":
                    raise CommandError("El contenido leído no coincide con el escrito.")
        except (OSError, ValueError, TypeError):
            raise CommandError(
                "Falló la creación, escritura, lectura o limpieza del archivo temporal en MEDIA_ROOT."
            ) from None

        self.stdout.write(self.style.SUCCESS("MEDIA_ROOT verificado correctamente."))
