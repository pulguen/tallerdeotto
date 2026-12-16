from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from PIL import Image
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from rest_framework.test import APITransactionTestCase

from .models import Tag, Trabajo, TrabajoImagen


def upload():
    data = BytesIO()
    Image.new("RGB", (3, 3)).save(data, "PNG")
    return SimpleUploadedFile("imagen.png", data.getvalue(), "image/png")


class GalleryTests(APITransactionTestCase):
    url = "/api/trabajos/"

    def setUp(self):
        media = TemporaryDirectory()
        self.addCleanup(media.cleanup)
        self.enterContext(override_settings(MEDIA_ROOT=media.name))
        self.root = Path(media.name)
        admin = get_user_model().objects.create(username="editor")
        admin.groups.add(Group.objects.get_or_create(name="Admin")[0])
        self.client.force_authenticate(admin)
        self.fields = dict(title="Taller", description="Galería", fecha_realizacion="2026-01-01")
        response = self.client.post(self.url, dict(self.fields, images=[upload(), upload()],
                                                  principal_new_index=1), format="multipart")
        self.assertEqual(response.status_code, 201, response.data)
        self.work = Trabajo.objects.get()
        self.detail = f"{self.url}{self.work.pk}/"
        self.a, self.b = self.work.imagenes.all()
        self.assertPrincipal(self.b)

    def assertPrincipal(self, image):
        self.assertEqual(self.work.imagenes.get(es_principal=True), image)

    def test_edit_and_remove(self):
        response = self.client.put(self.detail, dict(self.fields, principal_image_id=self.a.pk,
                                                   images=[upload()]), format="multipart")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertPrincipal(self.a)
        self.assertEqual(self.work.imagenes.count(), 3)
        response = self.client.patch(self.detail, {"remove_image_ids": [self.a.pk]}, format="multipart")
        self.assertEqual(response.status_code, 200)
        self.assertPrincipal(self.b)
        self.assertFalse(Path(self.a.image.path).exists())
        ids = list(self.work.imagenes.values_list("id", flat=True))
        self.client.patch(self.detail, {"remove_image_ids": ids}, format="json")
        self.assertFalse(self.work.imagenes.exists())
        self.assertFalse(list(self.root.rglob("*.png")))

    def test_invalid_or_foreign_selection_rolls_back(self):
        other = Trabajo.objects.create(**self.fields)
        foreign = other.imagenes.create(image=upload())
        for changes in ({"remove_image_ids": [foreign.pk]}, {"principal_image_id": foreign.pk},
                        {"principal_new_index": 2}, {"principal_image_id": self.b.pk,
                        "remove_image_ids": [self.b.pk]}, {"images": [SimpleUploadedFile("bad.png", b"x")]}):
            response = self.client.patch(self.detail, dict(changes, title="Cambio"), format="multipart")
            self.assertEqual(response.status_code, 400, response.data)
        self.work.refresh_from_db()
        self.assertEqual(self.work.title, "Taller")
        self.assertPrincipal(self.b)
        self.assertTrue(Path(foreign.image.path).exists())

    def test_failed_upload_preserves_old_files(self):
        before = set(self.root.rglob("*.png"))
        with patch.object(TrabajoImagen, "save", side_effect=OSError("fallo")):
            response = self.client.patch(self.detail, {"remove_image_ids": [self.b.pk],
                                         "images": [upload()], "image": upload()}, format="multipart")
        self.assertEqual(response.status_code, 500)
        self.assertPrincipal(self.b)
        self.assertEqual(set(self.root.rglob("*.png")), before)

    def test_shared_file_and_actions(self):
        other = Trabajo.objects.create(**self.fields)
        other.imagenes.create(image=self.a.image.name)
        result = self.client.post(self.detail + "set_principal_image/", {"image_id": self.a.pk})
        self.assertEqual(result.status_code, 200)
        self.assertPrincipal(self.a)
        self.client.delete(self.detail + f"images/{self.a.pk}/")
        self.assertPrincipal(self.b)
        self.assertTrue(Path(self.a.image.path).exists())

    def test_permissions(self):
        staff = get_user_model().objects.create(username="staff", is_staff=True)
        staff.groups.add(Group.objects.get_or_create(name="Staff")[0])
        for user in (None, staff):
            self.client.force_authenticate(user)
            self.assertEqual(self.client.get(self.detail).status_code, 200)
            for response in (self.client.post(self.url, self.fields), self.client.patch(self.detail, {}),
                             self.client.post(self.detail + "set_principal_image/", {"image_id": self.a.pk}),
                             self.client.delete(self.detail + f"images/{self.a.pk}/"),
                             self.client.delete(self.detail)):
                self.assertIn(response.status_code, (401, 403))
        self.assertPrincipal(self.b)

    def test_repair_and_replace(self):
        self.work.imagenes.update(es_principal=True, orden=0)
        result = self.client.patch(self.detail, {"title": "Otra"}, format="json")
        self.assertEqual(result.status_code, 200)
        self.assertPrincipal(self.b)
        self.work.imagenes.update(es_principal=False)
        self.client.patch(self.detail, {"title": "Cambio"}, format="json")
        self.assertPrincipal(self.b)
        result = self.client.patch(self.detail, {
            "remove_image_ids": [self.a.pk, self.b.pk],
            "images": [upload(), upload()], "principal_new_index": 1,
        }, format="multipart")
        self.assertEqual(result.status_code, 200)
        self.assertPrincipal(self.work.imagenes.get(orden=1))

    def test_cleanup_failure_does_not_undo_commit(self):
        with self.assertLogs("apps.trabajos.views", level="WARNING"):
            with patch.object(self.b.image.storage, "delete", side_effect=OSError):
                response = self.client.delete(self.detail + f"images/{self.b.pk}/")
        self.assertEqual(response.status_code, 200)
        self.assertPrincipal(self.a)
        self.assertEqual(self.work.imagenes.count(), 1)
        self.assertTrue(Path(self.a.image.path).exists())


class TagTests(APITransactionTestCase):
    url = "/api/trabajos/tags/"

    def setUp(self):
        self.first = Tag.objects.create(nombre="Uno", slug="uno")
        self.second = Tag.objects.create(nombre="Dos", slug="dos")
        self.work = Trabajo.objects.create(title="Original", description="Prueba")
        self.detail = f"/api/trabajos/{self.work.pk}/"
        self.authenticate("Admin")

    def authenticate(self, role):
        user = None
        if role:
            user, _ = get_user_model().objects.get_or_create(
                username=role, defaults={"is_staff": role in ("Staff", "Super"),
                                         "is_superuser": role == "Super"}
            )
            if role != "Super":
                user.groups.add(Group.objects.get_or_create(name=role)[0])
        self.client.force_authenticate(user)

    def test_public_read_and_admin_write(self):
        for role in (None, "Cliente", "Staff", "Admin", "Super"):
            with self.subTest(role=role):
                self.authenticate(role)
                allowed = role in ("Admin", "Super")
                tag = Tag.objects.create(nombre=f"Tag{role}", slug=f"tag-{role}")
                detail = f"{self.url}{tag.pk}/"
                payload = {"nombre": f"Nueva{role}", "slug": f"nueva-{role}"}
                self.assertEqual(self.client.get(self.url).status_code, 200)
                self.assertEqual(self.client.get(detail).status_code, 200)
                for response, code in (
                    (self.client.post(self.url, payload), 201),
                    (self.client.put(detail, {"nombre": f"Editada{role}", "slug": tag.slug}), 200),
                    (self.client.patch(detail, {"color": "#123456"}), 200),
                    (self.client.delete(detail), 204),
                ):
                    self.assertIn(response.status_code, (code,) if allowed else (401, 403))
                self.assertEqual(Tag.objects.filter(pk=tag.pk).exists(), not allowed)

    def test_omit_replace_and_clear(self):
        for fmt in ("json", "multipart"):
            for method in (self.client.put, self.client.patch):
                with self.subTest(fmt=fmt, method=method.__name__):
                    self.work.tags.set([self.first])
                    base = {"title": "Título", "description": "Prueba"}
                    for changes, expected in (
                        ({}, [self.first]),
                        ({"tag_ids": [self.first.pk, self.second.pk]}, [self.first, self.second]),
                        ({"tag_ids": [self.second.pk]}, [self.second]),
                        ({"tag_ids": [] if fmt == "json" else "[]"}, []),
                    ):
                        response = method(self.detail, {**base, **changes}, format=fmt)
                        self.assertEqual(response.status_code, 200, response.data)
                        self.assertCountEqual(self.work.tags.all(), expected)

    def test_bad_ids_and_gallery_failure_preserve_associations(self):
        self.work.tags.add(self.first)
        for fmt in ("json", "multipart"):
            for changes in ({"tag_ids": [self.second.pk, 999999]},
                            {"tag_ids": [2**63]},
                            {"tag_ids": [self.second.pk], "principal_new_index": 1}):
                with self.subTest(fmt=fmt, changes=changes):
                    response = self.client.patch(self.detail, {"title": "Cambio", **changes}, format=fmt)
                    self.assertEqual(response.status_code, 400)
                    if "principal_new_index" not in changes:
                        self.assertIn("tag_ids", response.data)
                    self.work.refresh_from_db()
                    self.assertEqual(self.work.title, "Original")
                    self.assertEqual(list(self.work.tags.all()), [self.first])
