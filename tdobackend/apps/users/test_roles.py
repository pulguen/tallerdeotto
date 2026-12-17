from types import SimpleNamespace

from django.apps import apps
from django.contrib import admin
from django.contrib.auth.models import AnonymousUser, Group, Permission
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.test import TransactionTestCase
from rest_framework.test import APITestCase

from apps.contacto.models import ConfiguracionContacto, Contacto
from apps.contacto.views import ConfiguracionContactoViewSet, ContactoViewSet
from apps.gastos.models import CategoriaGasto
from apps.gastos.views import CategoriaGastoViewSet, GastoViewSet, SubcategoriaGastoViewSet
from apps.ingresos.views import IngresoViewSet
from apps.users.models import CustomUser


class RoleTests(APITestCase):
    def roles(self):
        for role in (None, "Cliente", "Staff", "Admin", "Super", "SinGrupo", "Flag"):
            user = None
            if role:
                user = CustomUser.objects.create(
                    username=role, is_staff=role in ("Super", "Flag"),
                    is_superuser=role == "Super",
                )
                if role in ("Cliente", "Staff", "Admin"):
                    user.groups.add(Group.objects.get(name=role))
                if role == "Flag":
                    user.user_permissions.add(Permission.objects.get(codename="view_ingreso"))
            self.client.force_authenticate(user)
            yield user, role in ("Admin", "Super"), role in ("Staff", "Admin", "Super")

    def check_access(self, response, allowed, success=200):
        self.assertIn(response.status_code, [success] if allowed else [401, 403],
                      response.wsgi_request.path)

    def test_financial_and_configuration_access(self):
        for user, allowed, _ in self.roles():
            suffix = str(user)
            data = {"monto": "15.00", "fecha": "2026-01-01", "descripcion": "Test"}
            category = CategoriaGasto.objects.create(nombre=suffix)
            for path, payload in (
                ("ingresos", data),
                ("gastos/gastos", dict(data, categoria=category.pk)),
                ("gastos/categorias-gasto", {"nombre": "Nueva" + suffix}),
                ("gastos/subcategorias-gasto", {"nombre": suffix, "categoria": category.pk}),
                ("contacto/configuracion", {"email_destino": "test@example.com"}),
            ):
                url = "/api/" + path + "/"
                config = path == "contacto/configuracion"
                exists = config and ConfiguracionContacto.objects.exists()
                response = self.client.post(url, payload, format="json")
                self.check_access(response, allowed, 200 if exists else 201)
                self.check_access(self.client.get(url), allowed)
                detail = url + str(response.data["id"] if allowed else 1) + "/"
                self.check_access(self.client.get(detail), allowed)
                self.check_access(self.client.patch(detail, payload, format="json"), allowed)
                if "monto" in payload:
                    for action in ("total/", "resumen_mensual/"):
                        self.check_access(self.client.get(url + action), allowed)
                self.check_access(self.client.delete(detail), allowed, 204)

    def test_contact(self):
        url = "/api/contacto/mensajes/"
        for user, _, manager in self.roles():
            response = self.client.post(url, {"nombre": "A", "mensaje": "B", "leido": True,
                                              "notas_internas": "privado"}, format="json")
            self.assertEqual(response.status_code, 201)
            message = Contacto.objects.get(pk=response.data["id"])
            self.assertFalse(message.leido)
            self.assertFalse(message.notas_internas)
            self.check_access(self.client.get(url), manager)
            detail = f"{url}{message.pk}/"
            self.check_access(self.client.patch(detail, {"leido": True}, format="json"), manager)
            message.refresh_from_db()
            self.assertEqual(message.leido, manager)
            self.check_access(self.client.delete(detail), manager, 204)

    def test_querysets_and_technical_admin(self):
        for user, allowed, manager in self.roles():
            request = SimpleNamespace(user=user or AnonymousUser())
            self.assertEqual(admin.site.has_permission(request), bool(user and user.is_superuser))
            for view in (IngresoViewSet, GastoViewSet, CategoriaGastoViewSet,
                         SubcategoriaGastoViewSet, ConfiguracionContactoViewSet, ContactoViewSet):
                access = manager if view == ContactoViewSet else allowed
                if not access:
                    with self.assertNumQueries(0 if not user else 1):
                        self.assertEqual(list(view(request=request).get_queryset()), [])

    def test_public_gallery(self):
        for user, allowed, _ in self.roles():
            for path in ("/api/trabajos/", "/api/trabajos/tags/"):
                self.check_access(self.client.get(path), True)
                if not allowed:
                    self.check_access(self.client.post(path, {}), False)
            for method, path in ((self.client.post, "set_principal_image/"),
                                 (self.client.delete, "images/1/")):
                self.check_access(method("/api/trabajos/999/" + path, {"image_id": 1}, format="json"), allowed, 404)

    def test_registration_and_profile(self):
        other = CustomUser.objects.create(username="other")
        malicious = {"groups": ["Admin"], "is_staff": True, "is_superuser": True,
                     "user_permissions": [Permission.objects.first().pk], "id": other.pk}
        password = "Test-3745!secure"
        response = self.client.post("/api/users/register/", dict(
            malicious, username="new", password=password), format="json")
        self.assertEqual(response.status_code, 201)
        self.assertNotIn("password", response.data)
        new = CustomUser.objects.get(username="new")
        self.assertTrue(new.check_password(password))
        self.assertEqual(list(new.groups.values_list("name", flat=True)), ["Cliente"])
        self.assertFalse(new.is_staff or new.is_superuser or new.user_permissions.exists())
        for user, _, _ in self.roles():
            url = "/api/users/me/"
            response = self.client.get(url)
            self.check_access(response, bool(user))
            if not user:
                self.check_access(self.client.patch(url, malicious, format="json"), False)
                continue
            self.assertEqual(response.data["id"], user.pk)

            def privileges():
                return (user.is_staff, user.is_superuser, set(user.groups.all()),
                        set(user.user_permissions.all()), user.password)

            before = privileges()
            response = self.client.patch(url, dict(malicious, first_name="Yo", password=password),
                                         format="json")
            self.assertEqual(response.status_code, 200)
            user.refresh_from_db()
            self.assertEqual(user.first_name, "Yo")
            self.assertEqual(privileges(), before)
        other.refresh_from_db()
        self.assertEqual(other.first_name, "")


class LegacyMatrixTests(TransactionTestCase):
    def test_upgrade_twice(self):
        target = ("users", "0002_remove_legacy_income_permissions")
        for attempt in range(2):
            MigrationExecutor(connection).migrate([("users", "0001_initial")])
            if attempt == 0:
                extra = Permission.objects.get(codename="view_group")
                for name, actions in (("Staff", ("view", "change", "add")), ("Cliente", ("view",))):
                    group = Group.objects.get(name=name)
                    group.permissions.add(extra, *Permission.objects.filter(
                        codename__in=[f"{action}_ingreso" for action in actions]))
                    self.assertEqual(group.permissions.count(), len(actions) + 1)
            MigrationExecutor(connection).migrate([target])
            config = apps.get_app_config("users")
            config.create_default_groups(sender=config, using="default")
            for name in ("Staff", "Cliente"):
                self.assertEqual(list(Group.objects.get(name=name).permissions.all()), [extra])
            self.assertEqual(Group.objects.get(name="Admin").permissions.count(), 8)
