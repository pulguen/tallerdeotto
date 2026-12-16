# apps/trabajos/views.py
import logging
from copy import copy

from rest_framework import viewsets, permissions, serializers, status
from rest_framework.exceptions import APIException
from apps.common.permissions import IsAdminGroup
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from django.db import transaction
from django.shortcuts import get_object_or_404
from .models import Trabajo, TrabajoImagen, Tag
from .serializers import TrabajoSerializer


logger = logging.getLogger(__name__)


class PublicReadAdminWrite(IsAdminGroup):
    def has_permission(self, request, view):
        return (request.method in permissions.SAFE_METHODS or request.user.is_superuser
                or super().has_permission(request, view))


class GalleryInput(serializers.Serializer):
    images = serializers.ListField(child=serializers.ImageField(), required=False)
    remove_image_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), required=False
    )
    principal_image_id = serializers.IntegerField(min_value=1, required=False)
    principal_new_index = serializers.IntegerField(min_value=0, required=False)


def delete_unused(image):
    # Los archivos pueden estar compartidos con otra galería o el campo legacy.
    if not image:
        return
    try:
        if not (TrabajoImagen.objects.filter(image=image.name).exists()
                or Trabajo.objects.filter(image=image.name).exists()):
            image.storage.delete(image.name)
    except Exception:
        logger.warning("No se pudo limpiar una imagen de trabajos. Revisar almacenamiento.")


def apply_gallery(work, changes, uploads):
    current = list(work.imagenes.order_by('orden', '-id'))
    remove = set(changes.get('remove_image_ids', []))
    principal = changes.get('principal_image_id')
    index = changes.get('principal_new_index')
    files = changes.get('images', [])
    ids = {item.pk for item in current}
    if not remove <= ids or (principal is not None and principal not in ids - remove):
        raise serializers.ValidationError({"detail": "La imagen no pertenece a la galería actual."})
    if index is not None and (principal is not None or index >= len(files)):
        raise serializers.ValidationError({"detail": "Selección de imagen principal inválida."})

    remaining = [item for item in current if item.pk not in remove]
    if remove:
        work.imagenes.filter(pk__in=remove).delete()
        for item in current:
            if item.pk in remove:
                transaction.on_commit(lambda image=item.image: delete_unused(image))

    start = max((item.orden for item in remaining), default=-1) + 1
    for offset, file in enumerate(files):
        item = TrabajoImagen(trabajo=work, orden=start + offset)
        item.image.save(file.name, file, save=False)
        uploads.append(item.image)
        item.save()
        remaining.append(item)
        if offset == index:
            principal = item.pk

    if remaining:
        if principal is None:
            principal = next((i.pk for i in remaining if i.es_principal), remaining[0].pk)
        work.imagenes.filter(es_principal=True).exclude(pk=principal).update(es_principal=False)
        work.imagenes.filter(pk=principal, es_principal=False).update(es_principal=True)


class TrabajoViewSet(viewsets.ModelViewSet):
    """
    ViewSet para operaciones CRUD sobre Trabajo.
    
    - GET (list/retrieve): Público
    - POST/PUT/PATCH/DELETE: Solo administradores
    """
    queryset = Trabajo.objects.all()
    serializer_class = TrabajoSerializer
    permission_classes = [PublicReadAdminWrite]
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    
    def get_queryset(self):
        """
        Opcionalmente filtrar por destacados o categoría.
        """
        queryset = Trabajo.objects.all()
        
        # Filtro por destacados
        destacado = self.request.query_params.get('destacado', None)
        if destacado is not None:
            if destacado.lower() in ['true', '1', 'yes']:
                queryset = queryset.filter(destacado=True)
        
        # Filtro por categoría (Legacy)
        categoria = self.request.query_params.get('categoria', None)
        if categoria:
            queryset = queryset.filter(categoria=categoria)
            
        # Filtro por tag (Slug)
        tag_slug = self.request.query_params.get('tag', None)
        if tag_slug:
            queryset = queryset.filter(tags__slug=tag_slug)
        
        return queryset.distinct()

    def create(self, request, *args, **kwargs):
        return self.save_work(create=True)

    def update(self, request, *args, **kwargs):
        return self.save_work(partial=kwargs.get('partial', False))

    def save_work(self, *, create=False, partial=False, gallery_only=None):
        data = self.request.data
        gallery = GalleryInput(data=data if gallery_only is None else gallery_only)
        gallery.is_valid(raise_exception=True)
        uploads = []
        try:
            with transaction.atomic():
                work = None
                if not create:
                    work = get_object_or_404(Trabajo.objects.select_for_update(), pk=self.get_object().pk)
                if gallery_only is None:
                    # Multipart no representa listas vacías con claves repetidas.
                    clear_tags = hasattr(data, 'getlist') and data.getlist('tag_ids') == ['[]']
                    if clear_tags:
                        data = copy(data)
                        del data['tag_ids']
                    serializer = self.get_serializer(work, data=data, partial=partial)
                    serializer.is_valid(raise_exception=True)
                    tags = serializer.validated_data.pop('tag_ids', [] if clear_tags else None)
                    if tags:
                        requested = set(tags)
                        valid_ids = {pk for pk in requested if 0 < pk < 2**63}
                        found = set(Tag.objects.select_for_update().filter(
                            pk__in=valid_ids
                        ).values_list('pk', flat=True))
                        if requested != found:
                            raise serializers.ValidationError({
                                'tag_ids': ['Una o más etiquetas no existen.']
                            })
                    # Registrar también las subidas del campo anterior para compensar un rollback.
                    legacy = serializer.validated_data.get('image')
                    if legacy:
                        holder = Trabajo(image=legacy)
                        holder.image.save(legacy.name, legacy, save=False)
                        uploads.append(holder.image)
                        serializer.validated_data['image'] = holder.image.name
                    work = serializer.save()
                    if tags is not None:
                        work.tags.set(tags)
                apply_gallery(work, gallery.validated_data, uploads)
                result = self.get_serializer(work).data
        except Exception as exc:
            # El rollback de la base no revierte las escrituras en disco.
            for image in uploads:
                delete_unused(image)
            if isinstance(exc, OSError):
                raise APIException("No se pudieron guardar las imágenes.") from None
            raise

        if create:
            return Response(result, status=status.HTTP_201_CREATED,
                            headers=self.get_success_headers(result))
        return Response(result)

    @action(detail=True, methods=['post'])
    def set_principal_image(self, request, pk=None):
        return self.save_work(gallery_only={'principal_image_id': request.data.get('image_id')})

    @action(detail=True, methods=['delete'], url_path=r'images/(?P<image_id>[^/.]+)')
    def delete_image(self, request, pk=None, image_id=None):
        return self.save_work(gallery_only={'remove_image_ids': [image_id]})

    def perform_destroy(self, instance):
        with transaction.atomic():
            work = get_object_or_404(Trabajo.objects.select_for_update(), pk=instance.pk)
            images = [item.image for item in work.imagenes.all()]
            work.delete()
            for image in images:
                transaction.on_commit(lambda image=image: delete_unused(image))


class TagViewSet(viewsets.ModelViewSet):
    """
    ViewSet para tags.
    """
    queryset = Tag.objects.all()
    from .serializers import TagSerializer
    serializer_class = TagSerializer
    permission_classes = [PublicReadAdminWrite]
