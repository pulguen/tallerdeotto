from django.contrib.admin.apps import AdminConfig
from django.contrib.admin.sites import AdminSite


class TechnicalAdminSite(AdminSite):
    def has_permission(self, request):
        return super().has_permission(request) and request.user.is_superuser


class TechnicalAdminConfig(AdminConfig):
    default_site = "apps.common.admin_config.TechnicalAdminSite"
