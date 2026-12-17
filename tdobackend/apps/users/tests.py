from django.apps import apps
from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.db.migrations.state import ProjectState
from django.test import TestCase


class DefaultGroupTests(TestCase):
    def initialize(self, registry=apps):
        config = apps.get_app_config("users")
        config.create_default_groups(sender=config, using="default", apps=registry)

    def assert_matrix(self):
        expected = {
            "Admin": {
                (label, f"{action}_{model}")
                for label, model in [("users", "customuser"), ("ingresos", "ingreso")]
                for action in ("add", "change", "delete", "view")
            },
            "Staff": set(),
            "Cliente": set(),
        }
        for name, permissions in expected.items():
            group = Group.objects.get(name=name)
            self.assertCountEqual(
                group.permissions.values_list("content_type__app_label", "codename"),
                permissions,
            )

    def test_missing_content_types_and_repeated_initialization(self):
        Group.objects.filter(name__in=["Admin", "Staff", "Cliente"]).delete()
        ContentType.objects.filter(app_label__in=["users", "ingresos"]).delete()
        ContentType.objects.clear_cache()
        self.addCleanup(ContentType.objects.clear_cache)
        self.initialize()
        self.assert_matrix()
        counts = (Permission.objects.count(), ContentType.objects.count())
        self.initialize()
        self.assert_matrix()
        self.assertEqual(counts, (Permission.objects.count(), ContentType.objects.count()))

    def test_repairs_missing_assignment_without_removing_custom_permissions(self):
        group = Group.objects.get(name="Cliente")
        admin = Group.objects.get(name="Admin")
        admin.permissions.clear()
        group.permissions.clear()
        extra = Permission.objects.get(content_type__app_label="auth", codename="view_group")
        group.permissions.add(extra)
        self.initialize()
        self.assertEqual(admin.permissions.count(), 8)
        self.assertCountEqual(
            group.permissions.values_list("codename", flat=True), ["view_group"]
        )

    def test_partial_migration_does_not_use_unavailable_models(self):
        state = ProjectState.from_apps(apps)
        state.remove_model("ingresos", "ingreso")
        with self.assertNumQueries(0):
            self.initialize(state.apps)
