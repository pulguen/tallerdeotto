# apps/users/apps.py
from django.apps import AppConfig, apps as global_apps
from django.contrib.auth.management import create_permissions
from django.db import router, transaction
from django.db.models.signals import post_migrate


class UsersConfig(AppConfig):
    name = 'apps.users'
    verbose_name = 'Users'

    def ready(self):
        post_migrate.connect(self.create_default_groups, sender=self)

    @staticmethod
    def create_default_groups(sender, using, apps=global_apps, **kwargs):
        # Una migración parcial puede no incluir todavía todos los modelos.
        required = {"auth.group", "auth.permission", "contenttypes.contenttype",
                    "users.customuser", "ingresos.ingreso"}
        if not required.issubset(model._meta.label_lower for model in apps.get_models()):
            return

        Group = apps.get_model("auth", "Group")
        Permission = apps.get_model("auth", "Permission")
        ContentType = apps.get_model("contenttypes", "ContentType")
        if not all(router.allow_migrate_model(using, model)
                   for model in (Group, Permission, ContentType)):
            return

        group_defs = {
            'Admin': {
                'models': [('users', 'customuser'), ('ingresos', 'ingreso')],
                'perms': ['add', 'change', 'delete', 'view'],
            },
            'Staff': {
                'models': [('ingresos', 'ingreso')],
                'perms': ['add', 'change', 'view'],
            },
            'Cliente': {
                'models': [('ingresos', 'ingreso')],
                'perms': ['view'],
            },
        }

        with transaction.atomic(using=using):
            # post_migrate se emite por aplicación. No asumimos que auth ya corrió.
            for label in ("users", "ingresos"):
                create_permissions(
                    global_apps.get_app_config(label), using=using, apps=apps, verbosity=0
                )

            for name, config in group_defs.items():
                group, _ = Group.objects.using(using).get_or_create(name=name)
                permissions = [
                    Permission.objects.using(using).get(
                        content_type__app_label=label,
                        content_type__model=model,
                        codename=f"{action}_{model}",
                    )
                    for label, model in config["models"]
                    for action in config["perms"]
                ]
                group.permissions.add(*permissions)
