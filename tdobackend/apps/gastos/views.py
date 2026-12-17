from rest_framework import viewsets
from apps.common.permissions import RestrictedQuerysetMixin
from .models import CategoriaGasto, SubcategoriaGasto, Gasto
from .serializers import CategoriaGastoSerializer, SubcategoriaGastoSerializer, GastoSerializer

from rest_framework.decorators import action
from rest_framework.response import Response
from django.db.models import Sum
from django.db.models.functions import TruncMonth

class CategoriaGastoViewSet(RestrictedQuerysetMixin, viewsets.ModelViewSet):
    queryset = CategoriaGasto.objects.all().order_by('nombre')
    serializer_class = CategoriaGastoSerializer

class SubcategoriaGastoViewSet(RestrictedQuerysetMixin, viewsets.ModelViewSet):
    queryset = SubcategoriaGasto.objects.all().order_by('nombre')
    serializer_class = SubcategoriaGastoSerializer

class GastoViewSet(RestrictedQuerysetMixin, viewsets.ModelViewSet):
    queryset = Gasto.objects.all().order_by('-fecha')
    serializer_class = GastoSerializer

    @action(detail=False, methods=["get"])
    def total(self, request):
        total = self.get_queryset().aggregate(total=Sum("monto"))["total"] or 0
        return Response({"total": total})

    @action(detail=False, methods=["get"])
    def resumen_mensual(self, request):
        qs = (self.get_queryset()
              .annotate(mes=TruncMonth("fecha"))
              .values("mes")
              .annotate(total=Sum("monto"))
              .order_by("mes"))
        # Formatear "mes" como YYYY-MM
        data = [{"mes": x["mes"].strftime("%Y-%m"), "total": x["total"]} for x in qs]
        return Response(data)
