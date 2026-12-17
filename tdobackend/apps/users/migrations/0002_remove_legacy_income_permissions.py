from django.db import migrations


def remove_legacy_permissions(apps, schema_editor):
    Group = apps.get_model("auth", "Group")
    links = Group.permissions.through.objects.using(schema_editor.connection.alias)
    for role, actions in (("Cliente", ("view",)), ("Staff", ("add", "change", "view"))):
        links.filter(
            group__name=role,
            permission__content_type__app_label="ingresos",
            permission__content_type__model="ingreso",
            permission__codename__in=[f"{action}_ingreso" for action in actions],
        ).delete()


class Migration(migrations.Migration):
    dependencies = [("users", "0001_initial")]
    operations = [migrations.RunPython(remove_legacy_permissions, migrations.RunPython.noop)]
