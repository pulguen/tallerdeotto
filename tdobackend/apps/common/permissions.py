from rest_framework import permissions


class IsAdminGroup(permissions.BasePermission):
    groups = ("Admin",)

    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and (
            user.is_superuser or user.groups.filter(name__in=self.groups).exists()
        ))


class IsStaffOrAdmin(IsAdminGroup):
    groups = ("Staff", "Admin")


class PublicReadAdminWrite(IsAdminGroup):
    def has_permission(self, request, view):
        return request.method in permissions.SAFE_METHODS or super().has_permission(request, view)


class RestrictedQuerysetMixin:
    """Apply the same role check to direct queryset access and DRF actions."""
    permission_classes = [IsAdminGroup]

    def get_queryset(self):
        queryset = super().get_queryset()
        if not all(p().has_permission(self.request, self) for p in self.permission_classes):
            return queryset.none()
        return queryset
